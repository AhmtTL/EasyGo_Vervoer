# EasyGo Vervoer

Baarn ve Utrecht merkezli, önceden rezervasyonla çalışan taksi işletmesi için web sitesi, rezervasyon ve yönetim uygulaması. Arayüz dilleri Hollandaca (varsayılan), İngilizce ve Türkçe.

**Durum:** S00 (yerel ortam ve bütün veri modeli), S01 (tema, üç dil, ortak bileşenler), S02 (giriş, kullanıcılar, araç, şoför ve müşteri kayıtları), S03 (fiyat motoru, tarife, iptal ve bölge ayarları), S04 (genel site, adres ve rota), S05 (misafir rezervasyonu ve teklif), S06 (talep kararları, takvim ve müsaitlik), S07 (ödeme, fatura ve ritbewijs), S08 (iptal, iade ve mutabakat) ve S09 (müşteri paneli ve telefona kurulan uygulama) tamamlandı. Genel site <http://localhost:47300>, rezervasyon formu <http://localhost:47300/reserveren> adresindedir. Müşteri girişi <http://localhost:47300/inloggen> adresindedir. Yönetim paneli <http://localhost:47300/admin> adresindedir. Talepler panelden onaylanır, reddedilir veya başka saat önerilir; telefonla alınan yolculuk elle girilir. Aracın başlangıç noktası yer tutucudur (Station Baarn); gerçek nokta **Voertuigen** ekranından girilmelidir. Bileşenler <http://localhost:47300/design-system> adresinde görülür.

Yerel kurulum dış servise bağlanmaz, gerçek mesaj göndermez ve ödeme almaz.

## Gereksinimler

- Node.js 24 (24.11 veya üstü) ve npm 11
- Docker Desktop veya Docker Engine + Compose

## Kurulum

```bash
npm ci                  # paketler ve Prisma istemcisi
npm run setup:env       # .env üretir, yerel sırları rastgele doldurur (varsa dokunmaz)
npm run services:up     # PostgreSQL ve Mailpit
npm run db:deploy       # tek başlangıç migration'ı
npm run db:seed         # başlangıç tarifesi, politika, araç, şoför ve ayarlar
```

Ardından iki ayrı terminalde:

```bash
npm run dev             # web     http://localhost:47300
npm run worker          # worker  http://localhost:47301/health
```

Deneme: `npm run mail:check` kuyruğa bir ileti bırakır, worker teslim eder, sonuç <http://localhost:47825> adresinde görünür.

Hepsini konteynerde çalıştırmak için dört kurulum adımı yerine `npm run setup:env` ve `npm run app:up` yeterlidir. Migration ve seed bu yolda tek seferlik `migrate` servisiyle uygulanır. Yerel `dev`/`worker` ile aynı anda çalıştırmayın, portlar aynıdır.

## İlk giriş

Sabit parolalı yönetici yoktur. İlk işletme sahibi (Owner) e-posta davetiyle açılır:

```bash
npm run owner:invite -- ad@voorbeeld.nl
```

1. Worker çalışırken davet <http://localhost:47825> adresine düşer.
2. Bağlantıyı açıp adı yazın; panel açılır.
3. İsterseniz **Instellingen → Beveiliging** ekranından iki adımlı girişi açın. Zorunlu değildir. Açarsanız kurtarma kodlarını saklayın; yalnız bir kez görünürler.

Komut, etkin bir Owner varken çalışmaz. Sonraki kişileri Owner, **Instellingen → Gebruikers en rechten** ekranından davet eder. Aynı adrese yeniden çalıştırılırsa eski davet geçersiz olur ve yenisi gider.

## Portlar

Hepsi yalnız `127.0.0.1` üzerinde açılır. Aralık, bilgisayardaki diğer projelerle çakışmaması için seçildi.

| Port | Servis |
|---|---|
| 47300 | Web. Durum: `/api/health/live`, `/api/health/ready` |
| 47301 | Worker durum ucu: `/health` |
| 47302 | Yalnız tarayıcı testleri sırasında açılan web |
| 47432 | PostgreSQL |
| 47433 | Test PostgreSQL'i (bellekte, kalıcı değil) |
| 47025 / 47825 | Mailpit SMTP / arayüz |

Compose proje adı `easygo-vervoer`'dir. `npm run services:down` yalnız bu projenin konteynerlerini durdurur ve veriyi korur. Bu bilgisayarda başka Docker projeleri varsa `docker system prune` gibi genel temizlik komutları kullanmayın.

## Test

```bash
npm run typecheck
npm run lint
npm run test:unit
npm run test:services      # test PostgreSQL'i ve Mailpit
npm run test:integration   # gerçek PostgreSQL
npm run build
npx playwright install chromium   # yalnız ilk kurulumda
npm run test:e2e           # üretim derlemesini 47302'de açar, önce build ve test:services gerekir
```

Entegrasyon testleri geliştirme veritabanına dokunmaz. Her dosya 47433 üzerindeki sunucuda kendi veritabanını açar ve siler. Kurgu rezervasyon yalnız `APP_ENV=test` ile çalışan seed'de ve testlerde yüklenir.

Tarayıcı testleri kendi boş veritabanını (`e2e_easygo`) kurar, ilk Owner davetini Mailpit'ten açar ve panel ekranlarını dener. Panel ve bileşen kataloğu üç dil ve iki temada açılır; erişilebilirlik, klavye, odak, dokunma alanı ve 320–1920 px taşmalarını denetler.

Aynı komut `visual-report/index.html` raporunu üretir. Rapor, uygulamadaki örnekleri `docs/figma` altındaki onaylı PNG'lerle eşiksiz karşılaştırır. Tek piksel fark da "fark var" yazılır ve testi düşürmez; kararı raporu okuyan verir. PNG'ler yoksa durum "referans bekliyor" olur. Kutu koordinatları [references.ts](tests/e2e/references.ts) içindedir.

## Arayüz

- **Tema:** Renkler [globals.css](src/styles/globals.css) içindeki değişkenlerdir. Sistem, açık ve koyu seçenekleri `easygo_theme` çereziyle sunucuda uygulanır.
- **Dil:** Seçim `easygo_locale` çerezindedir, adres değişmez. Sözlükler `src/messages` altındadır; üçünde de aynı anahtar bulunmak zorundadır.
- **Zaman ve para:** Saatler tarayıcının yerinden bağımsız olarak Amsterdam saatidir. Yaz/kış geçişini [local-time.ts](src/domain/local-time.ts), yazımı [format.ts](src/i18n/format.ts) belirler. Tutarlar tam senttir.
- **Katalog:** `/design-system` kurgusal veri kullanır ve `APP_ENV=production` iken 404 döner.

## Kimlik ve yetki

- **Giriş:** E-posta bağlantısı (15 dakika, tek kullanım). İki adımlı giriş (TOTP) her ortamda varsayılan kapalıdır; kullanıcı kendi hesabında açar, kod veya kurtarma koduyla kapatır. Açıksa bağlantıdan sonra kod da istenir. Better Auth bu adımı bağlantıyla girişte kendiliğinden uygulamaz; [auth.ts](src/server/auth/auth.ts) içinde bağlanmıştır ve testlidir.
- **Bağlantılar:** E-posta kuyruğunda şifreli bekler, gönderilince silinir. Anahtar adresin `#` bölümündedir ve yalnız düğmeyle tüketilir.
- **Roller:** Owner her şeyi, Admin müşteri, araç, şoför, tarife taslağı ve bölgeleri yönetir; tarife ve iptal kurallarını yalnız Owner yayımlar. Şoför kaydı giriş hesabı açmaz. Yetki her API isteğinde veritabanından okunur.
- **API:** `/api/v1`. Yazmalar kendi kaynağımızdan gelmeli ve `Idempotency-Key` taşımalıdır; güncellemeler `If-Match` ile sürüm bildirir. Ortak katman [api.ts](src/server/api.ts) içindedir.
- **Kapatma kuralı:** Bağlı işi olan araç veya şoför kapatılamaz; işler listelenir, hiçbiri kendiliğinden iptal edilmez.

## Tarife ve iptal kuralları

- **Hesap:** [pricing.ts](src/domain/pricing.ts), [cancellation.ts](src/domain/cancellation.ts) ve [costs.ts](src/domain/costs.ts) saf fonksiyonlardır. Tutarlar sent ve KDV dahildir; fiyat yalnız sunucuda hesaplanır.
- **Sürümler:** Değişiklik taslakta kalır, yayınla geçerli olur. Yayımlanmış sürüm değişmez. Tarife alış tarihine göre seçilir ve ileri tarihli yayımlanabilir; iptal kuralları yayın anında başlar.
- **Sabit rotalar:** Nokta, adıyla değil BAG yerleşim koduyla bölgeye bağlanır. Boş fiyat normal tarife demektir.
- **Maliyet:** Kilometre veya saat maliyeti boşsa sonuç "bilinmiyor" görünür, sıfır sayılmaz.
- **Popüler yerler:** Konumu girilmeyen yer müşteriye açılamaz.

## Genel site, adres ve rota

- `/reserveren` QR kartının açtığı adrestir ve her dilde aynıdır. Girilen yolculuk yalnız tarayıcı sekmesinde saklanır, adrese yazılmaz.
- `ROUTING_MODE=fixture` örnek sokaklar ve kurgu mesafeler kullanır. "Parkstraat, Den Burg" bilerek rotasızdır; teklif yolunu gösterir.
- `ROUTING_MODE=osrm` adresleri PDOK'tan, yolu kendi OSRM sunucunuzdan alır. `PDOK_BASE_URL=https://api.pdok.nl/bzk/locatieserver/search/v3_1/` ve `OSRM_BASE_URL` gerekir. Rota bulunamazsa fiyat üretilmez.
- İletişim ve şikâyet mesajları kaydedilir ve `MAIL_REPLY_TO` adresine gider. Yerelde Mailpit'te görünür.
- Sitedeki tutar ve süreler yürürlükteki tarife ve iptal kurallarından okunur. Köşeli parantezli metinler işletmenin vereceği bilgileri bekler.

## Ödeme ve belgeler

- **Akış:** Onay iletisi, çevrim içi ödemeyi seçen müşteriye kişisel bağlantı ve kare kod taşır. Takside ödemede bağlantı yoktur. Tarayıcının dönmesi kanıt sayılmaz; sonuç sağlayıcıdan okunur, bildirim gelmezse worker kendisi sorar.
- **`PAYMENT_MODE=fake`:** Sağlayıcı yerine `/betalen/test/…` sayfası açılır ve istenen sonuç seçilir. Kayıtları `DOCUMENT_ROOT/fake-payments` altındadır; web ve worker aynı klasörü görmelidir. Canlıda bu sayfa 404 döner.
- **`PAYMENT_MODE=test`:** Mollie test anahtarı, profil kimliği ve dışarıdan erişilen `WEBHOOK_BASE_URL` ister. Bildirim ucu `/api/v1/webhooks/mollie`. Bu mod gerçek Mollie hesabıyla henüz denenmedi.
- **Takside:** Nakit veya kart **Betalingen** ekranından kaydedilir. Kartta fiş numarası gerekir; kart bilgisi girilmez. Gün sonu, kapanmamış bütün araç içi tahsilatı birlikte kapatır.
- **Kontrol:** Yanlış tutar, geç veya ikinci ödeme ritlere işlenmez ve fatura üretmez; yöneticinin incelemesine düşer.
- **Belgeler:** Her tahsilatın bir faturası (`2027-0001`), her biten yolculuğun bir ritbewijs'i (`RB-1001`) vardır. PDF'i worker bir kez üretir. Şirket bilgileri gelene kadar belgede `[volgt]` yazar; bu hâliyle gerçek müşteriye fatura gönderilmemelidir.

## İptal ve iade

- **Müşteri:** Kişisel bağlantısından yolculukları ayrı ayrı iptal eder. Ücretsiz süre ve üst sınır teklifte donar; bildirimin sunucuya ulaştığı saniye geçerlidir.
- **Geç iptal:** **Betalingen → Annuleringen beoordelen** ekranına düşer. Kesinti, müşterinin gördüğü sınırı ve belgelenen net zararı geçemez; kanıt yoksa kesinti yoktur. Müşteri karara bir kez itiraz edebilir.
- **İade:** Worker sağlayıcıya önce sorar, kaydı yoksa tek istek gönderir. Yanıt kaybolursa ikinci iade açılmaz. Düzeltme belgesi (`C2027-0001`) para geri verildikten sonra oluşur.
- **Takside ödenen iade:** Banka havalesiyle elle yapılır ve kanıt notuyla kaydedilir.
- **Mutabakat:** Worker her gün önceki günün çevrim içi tahsilatını sağlayıcıyla karşılaştırır. Fark ve ters ibraz yöneticinin incelemesine düşer.
- **Deneme:** `fake` modunda iade hemen başarılı olur.

## Müşteri hesabı ve telefon uygulaması

- Hesap zorunlu değildir. `/account` ad ve e-posta ister; hesap, adrese giden tek kullanımlık bağlantı açılınca oluşur. Giriş `/inloggen` üzerinden e-posta bağlantısıyladır.
- `/mijn` yalnız hesabın kendi yolculuklarını, belgelerini, takvimini ve bildirimlerini gösterir. Sahiplik her istekte sunucuda denetlenir. Yönetici hesabı bu paneli açamaz.
- Aynı adresle hesapsız verilmiş talepler kendiliğinden bağlanmaz; müşteri panelde kendisi ekler.
- Hesap silinince giriş bilgisi hemen silinir, rezervasyon ve faturalar kalır. Açılan veri ve silme istekleri Owner için **Klanten → Privacyverzoeken** ekranındadır ve 30 gün içinde sonuçlandırılmalıdır.
- Site telefona kurulabilir. Çevrimdışıyken kişisel sayfalar gösterilmez; önbelleğe yalnız derleme dosyaları ve logo girer. Kurulum için HTTPS veya `localhost` gerekir.
- Push bildirimi `PUSH_ENABLED=false` iken kapalıdır ve ekranda öyle yazar. Gönderim S10'da gelir; e-posta her durumda çalışır.

## Yedek ve geri yükleme

```bash
npm run db:backup
npm run db:restore -- backups/<klasör> easygo_restore
```

Yedek, veritabanı dökümünü, özel belgeleri ve dosya özetlerini `BACKUP_TARGET` klasörüne yazar. Geri yükleme özetleri doğrular, sonra **yeni** bir veritabanı ve `storage/restored-<ad>` klasörü oluşturur; var olanın üzerine yazmaz. Geri yüklenen kopyaya geçmek için `.env` içindeki `DATABASE_URL` ve `DOCUMENT_ROOT` değiştirilir. Yedekte ayrıca kaynak kodun ve yerel `docs/` klasörünün arşivi bulunur; `.env` girmez. Yerel yedekler şifreli değildir.

### Push öncesi

`npm run push:prepare` yeni yedek alır, sonra bu projeye ait kullanılmayan Docker imajlarını ve derleme önbelleğini siler. Eski yedekler silinmez. Diğer Docker projelerine dokunmaz. Ardından `dev` dalına push yapılır. Testler push sırasında değil, sprint sonunda bir kez koşulur.

## Veritabanı

- Model [prisma/schema.prisma](prisma/schema.prisma), fiziksel şema tek [başlangıç migration'ındadır](prisma/migrations/20270101000000_init/migration.sql). CHECK, çakışma kısıtı, üretilen sütun ve tetikleyiciler bu SQL'in sonundaki elle yazılmış bölümdedir; şema yeniden üretilirse korunmalıdır.
- Uygulama açılışta şema değiştirmez. Korunacak veri içeren bir ortamda uygulanmış migration düzenlenmez; gerekçeli yeni migration eklenir.
- Para tam sent, oran baz puan (10000 = %100), zaman `timestamptz` olarak saklanır.
- Seed adımları `seed_runs` tablosunda izlenir ve bir kez uygulanır; admin değişikliklerini ezmez.
- Tarife, iptal tavanları ve çalışma saatleri veritabanındadır, ortam değişkeni değildir. Araç (4 koltuk), şoför ve 07.00–23.00 çalışma saatleri örnek değerdir.

## Ortam ayarları

Değişkenlerin tamamı [.env.example](.env.example) içindedir. `APP_ENV=production`; sahte ödeme, örnek rota, Mailpit, HTTP adres veya eksik sır varsa başlamaz. Canlı ödeme modu da production dışında açılmaz.

## Dizinler

| Dizin | İçerik |
|---|---|
| `src/app` | Sayfalar ve API girişleri |
| `src/components/ui` | Temel bileşenler: düğme, form, tablo, diyalog, bildirim |
| `src/components/admin` | Yönetim paneli ekranlarının parçaları |
| `src/components/patterns` | Adres, tarih, takvim, yolculuk ve navigasyon desenleri |
| `src/i18n`, `src/messages`, `src/styles` | Dil, biçimler, sözlükler ve tema |
| `src/domain` | Saf iş kuralları: fiyat, iptal, maliyet, tatiller ve Amsterdam saati |
| `src/server` | Ortam, veritabanı, kimlik, kuyruk ve kullanım senaryoları |
| `src/integrations` | E-posta ve özel belge deposu adaptörleri |
| `src/worker` | Arka plan süreci |
| `prisma` | Model, migration, seed |
| `scripts`, `infra` | Kurulum, yedek, geri yükleme, konteyner imajı |
| `tests` | Birim, entegrasyon ve tarayıcı testleri |

Geliştirme `dev` dalında yapılır. Proje belgeleri `docs/` altında yerel tutulur ve depoya eklenmez.
