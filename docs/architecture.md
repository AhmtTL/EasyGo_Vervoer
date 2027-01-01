# EasyGo Vervoer · Sistem mimarisi

[Belge dizini](../easyGo.md) · [ERD](erd.md) · [Servis sözleşmeleri](api-integration.md) · [Bağımlılıklar](dependencies.md)

## Çalışma biçimi

Tek depo ve tek uygulama imajından web ve arka plan süreci çalışır. Rezervasyon, takvim ve para kuralları aynı sunucu modüllerindedir. Ağ çağrıları açık veritabanı işlemi içinde bekletilmez.

```mermaid
flowchart LR
  Client["Web ve PWA"] --> Proxy["Caddy HTTPS"]
  Proxy --> Web["Next.js ve API"]
  Web --> Domain["Teklif / takvim / tahsilat"]
  Domain --> DB[("PostgreSQL")]
  Domain --> Address["Adres adaptörü"]
  Address --> PDOK["PDOK"]
  Domain --> OSRM["OSRM iç ağı"]
  Domain --> Pay["Mollie Checkout"]
  Pay -->|webhook| Proxy
  Worker["Node.js worker"] --> DB
  Worker --> Pay
  Worker --> Files["Özel PDF deposu"]
  Worker --> Mail["Resend / Web Push"]
  Web --> Files
```

Yerelde Caddy ve gerçek sağlayıcılar isteğe bağlıdır. Varsayılan profil yalnız örnek adresler, sabit yol verileri, sahte ödeme, Mailpit ve yerel dosya deposu kullanır. Bağlantı yokken yeni rezervasyon veya ödeme çevrimdışı başarıya çevrilmez. PWA yalnız sürümlü statik dosyaları saklar.

## Modüller

```text
src/app/                public, account, admin, api/v1
src/domain/             pricing, schedules, booking, cancellation, ledger
src/server/             auth, authorization, transactions, repositories
src/integrations/       address, routing, checkout, email, push, pdf, fakes
src/worker/             outbox, expirations, reconciliation, delivery
src/messages/           nl, en, tr
prisma/                 schema, migrations, seeds
tests/                  unit, integration, e2e, fixtures
infra/                  compose, caddy, backup, restore
```

## Rezervasyondan tahsilata

```mermaid
sequenceDiagram
  participant C as Müşteri
  participant A as API
  participant D as PostgreSQL
  participant W as Worker
  participant M as Mollie
  C->>A: Noktalar, yolcular ve saatler
  A->>D: Süreli teklif ve rit başına koşullar
  A-->>C: Mesafe, süre, fiyat, ücretsiz son an
  C->>A: Teklif id ve açık kabul
  A->>D: Teklif tüketimi, PENDING, outbox
  Note over A,D: Admin kararı veya alternatif kabulü
  A->>D: Tüm kaynakları kilitle, blokları ve onayı kaydet
  W->>D: Görülmemiş onay olayı
  W-->>C: Onay ve uygunsa özel ödeme bağlantısı
  alt Online
    C->>A: Ödeme başlat
    A->>M: Tekil işlem ve doğru tutar
    M-->>A: Checkout adresi
    A-->>C: 303 yönlendirme
    M->>A: Ödeme kimliği
    A->>M: Ödemeyi tekrar oku
    A->>D: Doğrula, tahsilatı dağıt, belge işi
  else Araçta
    Note over A,D: Personel gerçekleşen nakit veya POS ödemesini bildirir
    A->>D: Tahsilat ve belge işi
  end
  W-->>C: Özel fatura
```

## Kritik işlem sınırları

1. **Fiyat** — Adres ve rota çağrılarından sonra etkin tarifeyi, sabit fiyat kararını, iptal sürümünü ve kalemleri teklif satırına yaz. İstemci yalnız sunucunun teklif kimliğini geri yollar. Geçersizleşen girdi yeni teklif üretir.
2. **Kapasite** — Araç ve şoför kaynaklarını sabit kimlik sırasıyla kilitle. Süresi bitmiş blokları bırak. Komşu işleri ve yol sürelerini yeniden doğrula. Ön hesap sırasında takvim sürümü değiştiyse yeniden hesapla. Bir tek ritte çakışma tüm onayı geri alır. PostgreSQL aralık kısıtı son güvencedir.
3. **Ödeme** — Önce tekil denemeyi kaydet, sonra sağlayıcıyı çağır. Doğrulanmış ödemede benzersiz kaynak, tahsilat, dağıtım ve outbox aynı işlemdedir. Bildirim sırası değişse bile doğrulanmış durum gerilemez.
4. **İptal** — Sunucunun aldığı zamanı kaydet, etkin blokları kaldır ve gereğinde REVIEW durumunda mali inceleme aç. Onaylı kesintide tahsilat payını kilitle. Bekleyen iadeler düşüldükten sonra tek iade emri ayır. Worker sağlayıcı sonucu kesinleşince düzeltme belgesini ve e-postayı sıraya alır.
5. **Teslimat** — Worker iş satırını kısa süreli kilitle alır. İş anahtarı olay, hedef ve kanal bazında tekildir. Göndermeden güncel durumu oku. Geçici hatada artan aralıkla dene. Kalıcı veya sonucu belirsiz işlemleri görünür bir inceleme listesine taşı.

## Erişim ve mahremiyet

| Aktör | Sınır |
|---|---|
| Ziyaretçi | Teklif ve başvuru, kişisel veri içermeyen müsaitlik |
| Misafir bağlantısı | Süreli, amaç ve kayıtla sınırlı okuma veya POST eylemi |
| Müşteri | Kendi takvimi, rezervasyonları ve belgeleri |
| Admin | Operasyon, tarifeler, iptal politikası ve mali kararlar |
| Owner | Admin kapsamı ve hesap, yetki, sistem ayarları |
| Gelecek şoför | Yalnız aktif atamalar ve izinli tahsilat |

- Form uçlarında hız sınırı, sunucu doğrulaması, oturumlu işlemlerde CSRF koruması ve güvenli çerez kullanın. Özel URL'leri ve müşteri verilerini erişim kaydından çıkarın. Özel sayfalarda `no-store`, `no-referrer` ve üçüncü taraf izleme olmaması temel ayardır. GET istekleri onay, ret veya ödeme yapamaz.

Kullanıcı oturumu, doğrulanmış personel rolü ve nesne sahipliği her API işleminde kontrol edilir. Özel PDF yalnız yetki kontrolünden sonra sunulur. Web Push kilit ekranına tam adres veya ödeme anahtarı taşımaz.

## Geçiş ve operasyon

| Aşama | Çıktı | Geçiş ölçütü |
|---|---|---|
| Bugün | Bu plan ve [yerel demo](demo.html) | İşletme teklif, alternatif ve ödeme akışını değerlendirebilir. |
| 1 · Yerel temel | Docker Compose, web, PostgreSQL, worker, Mailpit, örnek rota ve tarife | Anahtar olmadan fiyat alınır, başvuru kaydedilir ve yerel posta görülür. |
| 2 · Yönetim | Yönetici girişi, takvim, kararlar, sahte ödeme, belge ve bildirimler | Çakışma, alternatif, iade, tekrar ve hata testleri geçer. |
| 3 · Test hesapları | Ayrı test verisi, PDOK ve kendi OSRM denemesi, [Mollie test modu](https://docs.mollie.com/reference/testing), izinli test alıcıları | Dış webhook için yalnız test uçlarını açan geçici HTTPS tüneli veya test sunucusu kullanılır. Localhost dışarıdan erişilemez. |
| 4 · Canlı | Linux VM, DNS, HTTPS, canlı servis hesapları, izleme | Yedekten geri yükleme, deneme yolculuğu, muhasebe ve bildirim kontrolleri geçtiğinde yayına alınır. |

- Web, işletim sistemi ve rota verisinin disk, bellek ve çalışma yükünü ayrı ölç. Yük artarsa önce OSRM işlemini bağımsız sunucuya taşı. DNS ve HTTPS yalnız canlıya geçiş aşamasında ayarlanır. Dışarıya web için 80/443 açılır. SSH erişimini sınırla. PostgreSQL, OSRM ve test servisleri dışarıya kapalı kalır.
- Üretim ortamı eksik ayar veya sahte sağlayıcı ile başlatılmamalı. Anahtarlar repoya girmemeli. Veritabanı ve PDF'ler kalıcı diskte tutulmalı. Günlük şifreli dış yedek, düzenli geri yükleme testi ve mümkünse sürekli veritabanı arşivlemesi planlayın. Tek VM arızası hizmeti durdurur. Telefonla alternatif rezervasyon yolunu tanımlayın.
- İzlenecek değerler, hata oranı, teklif gecikmesi, bekleyen kararlar, süresi aşılmış bloklar, outbox yaşı, disk, son yedek, başarısız teslimat ve iade farklarıdır. Arıza durumunda telefonla talebi al, kapasite doğrulanmadan onay verme.

## Yayın öncesi işletme kontrolü

- [ILT taksi tarifeleri](https://www.ilent.nl/onderwerpen/taxi/taxichauffeurs/taxitarieven) önceden siparişte fiyat, ekler ve ödeme biçiminin önceden kararlaştırılmasını ve yolculuk sonunda ritbewijs sunulmasını açıklar. [Taksimetre ve yazıcı kurallarını](https://www.ilent.nl/onderwerpen/taxi/taxivoertuigen/taxameter) ayrıca doğrulayın. PDF faturanın araçtaki zorunlulukları karşıladığını varsaymayın.
- [İşletme ruhsatı](https://business.gov.nl/regulations/permit-operate-taxi-service/), yerel koşullar, sürücü ve araç gereklilikleri, [tarife ve şikâyet bilgileri](https://business.gov.nl/regulations/taxi-information-card-complaints-procedure/) işletme tarafından doğrulanmalı. Rezervasyon yazılımı resmî araç kayıt sisteminin yerini tutmaz.
- Belastingdienst normal taksi taşımacılığını [%9 KDV grubunda](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/tarieven_en_vrijstellingen/diensten_9_btw/personenvervoer) gösterir. Hizmet türünü, sınır ötesi işleri, [fatura alanlarını](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/administratie_bijhouden/facturen_maken/factuureisen/) ve [genel 7 yıllık fatura saklama süresini](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/administratie_bijhouden/facturen_maken/uw_facturen_bewaren) muhasebeciyle teyit edin. Bu süreyi tüm yolcu ve rota verilerine uygulamayın.
- [AVG/GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/) kapsamında amaç, hukuki dayanak, saklama ve silme süresi, erişim talepleri, hizmet sağlayıcı sözleşmeleri ve uluslararası aktarımları belgeleyin. Süresi biten teklifleri ve gereksiz iletişim verisini temizleyin. Pazarlama rızasını rezervasyondan ayırın. İlk sürümde reklam ve davranış izleme araçları gerekmiyor.
