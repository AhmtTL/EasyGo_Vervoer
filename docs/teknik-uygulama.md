# Teknik uygulama · Tek migration ve bileşenler

[Proje dizini](../easyGo.md) · [Sprint planı](sprint-plani.md) · [Mimari](architecture.md) · [ERD](erd.md) · [Kullanıcılar](kullanicilar.md)

## 1. Tek başlangıç migration'ı

**Hedef** — S00'da tüm ilk sürümü ve bilinen şoför ilişkilerini kapsayan tek Prisma migration'ı planlanır. Önerilen konum `prisma/migrations/<zaman>_init/migration.sql`. Bu belge tasarım sözleşmesidir. Henüz SQL veya uygulama oluşturulmadı.

Şemanın kaynağı Prisma modelleri ve Prisma ile ifade edilemeyen PostgreSQL kısıtlarının incelenmiş SQL tanımıdır. Model birden çok mantıksal bölüm içerebilir. Kurulumda tamamı aynı başlangıç migration'ına girer. Better Auth ve eklentilerinin gerektirdiği tablolar da ilk üretimden önce modelle eşleştirilir. Çalışma anında tablo oluşturan kod, ikinci bir ORM geçmişi ve sprint başına SQL dosyası kullanılmaz.

### S00 şema kontrol listesi

| Alan | Birlikte doğrulanacak yapı |
|---|---|
| Kimlik | Kullanıcı, oturum, sağlayıcı hesabı, doğrulama, TOTP, personel daveti, rol ve durum, tema ve dil, isteğe bağlı müşteri ve şoför bağlantıları. İlk Owner kurulumu için sabit parola yok. |
| Kaynaklar | Üs, hizmet bölgesi, popüler konum, araç kapasitesi ve bakım, şoför, vardiya, gün istisnası, kapanış, kaynak blokları, atama ve maliyet ayarları. |
| Fiyat ve politika | Sürümler, sabit rotalar, tatiller, açılış, süre, ekler, çarpanlar, politika ve dört bağımsız kademe. Yayınlayan, geçerlilik aralığı ve revizyon alanları. |
| Yolculuk | Teklif ve satırları, sıralı duraklar, başvuru, rit, öneri, geçici blok, özel fiyat gerekçesi, kabul kaydı, süreli işlem anahtarı ve atama geçmişi. |
| Tahsilat | Ödeme denemesi, tahsilat, rit payı, nakit/POS bilgisi, gün sonu, iptal ve kanıt, iade, mutabakat, beklenmeyen ödeme ve inceleme. |
| Belgeler | Tekil belge numarası, tahsilat/rit/iade kaynağı, özel dosya referansı, düzeltme belgesi bağı. Mali kayıtlar zincirleme silinmez. |
| İletişim ve işletme | İletişim talepleri, şablon sürümleri ve dil, teslimat, push, outbox, tekrarlı istek anahtarı, denetim izi ve sürümlü ayarlar. |

### Kurulum ve kanıt

1. [ERD](erd.md) ile [API](api-integration.md) ve [hesap ekini](kullanicilar.md) yan yana doğrula. Alan sahiplerini, silme davranışını, boş değerleri, indeksleri ve işlem sınırlarını belirle. Her sonradan kullanılacak alan için ihtiyaç ve test belirle.
2. Temiz, geçici bir geliştirme veritabanında ilk SQL'i üret ve incele. Aynı dosyaya gerekli PostgreSQL tanımlarını ekle. `btree_gist` önce oluşturulur. Aktif kaynak başına boş olmayan, yarı açık `tstzrange` çakışma kısıtı ERD'deki gibi kurulur. Süresi biten HOLD kayıtlarını işlem ve worker bırakır.
3. Tekil teklif tüketimi, aktif öneri, ödeme sağlayıcı kimliği, tahsilat dağıtımı, belge kaynağı, davet ve bildirim anahtarlarını sınırla. Parayı tam sent, oranı baz puan, anları `timestamptz` ile sakla. Yayın ve ödeme toplamları gibi tablolar arası kuralları aynı veritabanı işlemi içinde denetle.
4. Sürüm kontrollü seed, migration'dan ayrı çalışır. Standart tarife, €10 Baarn içi, dokuz fiyatı boş rota, 120 dakika, %15 ve €15/20/30/50 tavanları, tek araç ve şoför başlangıç verisini kurar. Tekrarında admin değişikliklerini ezmez. Kurgu rezervasyonlar yalnız test profilindedir.
5. CI iki bağımsız boş PostgreSQL üzerinde aynı tek migration'ı uygular. İkinci deploy işlem yapmamalı. Bekleyen migration ve beklenmeyen şema farkı olmamalı. PostgreSQL'e özel kısıtları katalog ve gerçek çakışma denemesiyle ayrıca doğrula. Seed'i iki kez çalıştır. Web ve worker aynı şemayı kullanmalı.
6. Üretim benzeri temiz kurulum, yedek alma ve ayrı veritabanına geri yükleme kanıtını sakla. Uygulama başlangıcında otomatik şema değişikliği çalıştırma. Dağıtım adımı migration'ı bir kez yönetir.

### Şema değişikliği gerektiğinde

| Durum | Uygulama |
|---|---|
| Taslak yalnız yeniden kurulabilir, kişisel veri içermeyen yerel/test ortamında | İhtiyacı modelde çöz. Başlangıç SQL'ini birlikte yeniden üret, özel SQL kısıtlarını denetle ve yeni boş test veritabanında tüm kanıtları tekrarla. Kalıcı veriyi sıfırlama. |
| Paylaşılan veya korunacak veri içeren ortamda uygulanmış başlangıç | Geçmiş SQL'i veya checksum'ı değiştirme. Önce ihtiyacın veri, ayar veya domain kuralıyla çözülebilip çözülemeyeceğini incele. Gerçek şema farkında gerekçeli en küçük ileri migration'ı ayrı kaydet. |
| Canlı öncesi zorunlu istisna veya yayın sonrası değişiklik | Neden, etkilenen veri, uyumluluk, doldurma adımı, yedek, geri dönüş ve test kanıtını kaydet. Boş kurulum ve önceki sürümden yükseltme birlikte geçer. |

Tarife, tatil, kademe tutarı, çalışma saati, metin, yeni şoför veya araç ekleme normal veri işlemidir. Bunlar için migration oluşturma. Eksik gerçek ilişkiyi gizlemek amacıyla genel JSON alanı, geçici tablo, uygulama açılışında DDL veya elle düzeltilen üretim verisi kullanma.

## 2. Bileşen ve modül sınırları

Tek depoda modüler uygulama, ortak iş kuralları ve ayrı web/worker süreçleri kullanılır. [Bağımlılıklar](dependencies.md) temel alınır.

| Dizin | Sorumluluk |
|---|---|
| `src/app/` | Sayfalar, yerleşim, API girişleri ve istek doğrulaması. İşlemi ilgili kullanım senaryosuna aktarır. |
| `src/components/ui/` | LogoSlot, Button, Field, Select, Dialog, Drawer, Table, Badge, Toast. Alan kuralı veya sağlayıcı bağlantısı içermez. |
| `src/components/patterns/` | AddressAutocomplete, StopList, DateTimePicker, CalendarShell, MoneyField, PriceSummary, RideCard, StatusGroup. Erişilebilir ve kontrollü bileşenler. |
| `src/features/<alan>/` | booking, account, operations, staff, availability, pricing, finance ekranları ve forma özgü durum. Figma varyantları tek bileşenin özellikleriyle kurulur. |
| `src/domain/` | pricing, schedules, booking, cancellation, ledger. Saf kurallar, para ve süre tipleri, durum geçişleri. React, Prisma veya sağlayıcı bağımlılığı yok. |
| `src/server/` | Kullanım senaryoları, yetkilendirme, işlem sınırları, repository ve adaptör bağlama. Aynı operasyona web ve worker buradan ulaşır. |
| `src/integrations/` | Adres, rota, ödeme, e-posta, PDF, push ve yerel karşılıkları. Her biri aynı arayüzü kullanan test adaptörüne sahip. |
| `src/worker/` | Outbox, süre sonu, teslimat ve mali mutabakat. Tekrarda yeni tahsilat veya belge üretmez. |
| `src/messages/`, `src/styles/` | NL/EN/TR kaynakları, biçimlendirme ve F12 semantik tema değişkenleri. |
| `tests/`, `infra/`, `prisma/` | Test verileri ve otomasyon, Compose ve dağıtım, şema ve seed. |

**Örnek paylaşım** — Halka açık form ve manuel rezervasyon aynı durak düzenleyiciyi, teklif hesaplamasını ve kapasite kontrolünü kullanır. Admin ekranı özel fiyat, gerekçe ve atama alanlarını ekler. Müşteri, admin ve gelecekteki şoför takvimi aynı görünüm bileşenini alır. Sorgu ve izinler sunucuda role göre sınırlandırılır. Müşteri tarayıcısına tüm takvimi gönderip satır gizleme.

## 3. Değişiklik ve test disiplini

- Her iş kuralının tek sahibi ve ona bağlı birim testi vardır. Fiyatı tarayıcı, e-posta veya PDF'de yeniden hesaplama. Kabul edilmiş teklifin saklanan tutarlarını kullan. Tema değişimi gece tarifesini etkilemez.
- Randevu, ödeme, iade ve belge durumlarını ayrı tiplerle yönet. Tip güvenli hata kodlarını kullanıcı diline çevir. Şablonlar tek sözlük ve aynı örnek veri sözleşmesinden beslenir.
- Dış servis çağrılarını açık veritabanı işlemi içinde bekletme. Kararı ve outbox kaydını birlikte sakla. Güncel durumu göndermeden tekrar kontrol et.
- Mevcut bileşeni genişletmeden önce davranış farkını belirt. Mobil ve tema farkını ayrı sayfa kopyalarıyla çözme. Rol kontrollerini merkezi izin politikasına bağla. Özelliğe özel kodu kullanılmadan ortak katmana çıkarma.
- Her değişiklikte tip denetimi, lint, Vitest, ilgili gerçek PostgreSQL entegrasyonu, Playwright ve üretim derlemesini çalıştır. Arayüzde [görsel kabul](figma-v2.md) ve klavye testi ekle. Hata düzeltmesini yeniden üreten testle birlikte teslim et.
- S00 bitişinde README'ye tek kurulum yolu, seed, test, yedek ve geri dönüş komutlarını yaz. Varsayılan profil dışarıya mesaj veya ödeme göndermez. Gerçek sırlar, kişisel veriler ve özel belgeler sürüm kontrolü dışında tutulur.
