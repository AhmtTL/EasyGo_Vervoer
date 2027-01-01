# EasyGo Vervoer

Baarn ve Utrecht merkezli, önceden rezervasyonla çalışan taksi işletmesi için web sitesi, rezervasyon ve yönetim uygulaması. Arayüz dilleri Hollandaca (varsayılan), İngilizce ve Türkçe.

**Durum:** S00 (yerel ortam ve bütün veri modeli), S01 (tema, üç dil, ortak bileşenler) ve S02 (giriş, kullanıcılar, araç, şoför ve müşteri kayıtları) tamamlandı. Yönetim paneli <http://localhost:47300/admin> adresindedir. `/` hâlâ geçici bir başlangıç sayfasıdır; genel site S04 ile gelir. Bileşenler <http://localhost:47300/design-system> adresinde görülür.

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
2. Bağlantıyı açıp adı yazın, sonra QR kodunu bir kimlik doğrulama uygulamasıyla tarayın.
3. Gösterilen kurtarma kodlarını saklayın; yalnız bir kez görünürler.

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

- **Giriş:** E-posta bağlantısı (15 dakika, tek kullanım) ve ardından TOTP kodu. İkinci adım kurulmadan panel açılmaz. Better Auth bu adımı bağlantıyla girişte kendiliğinden uygulamaz; [auth.ts](src/server/auth/auth.ts) içinde bağlanmıştır ve testlidir.
- **Bağlantılar:** E-posta kuyruğunda şifreli bekler, gönderilince silinir. Anahtar adresin `#` bölümündedir ve yalnız düğmeyle tüketilir.
- **Roller:** Owner her şeyi, Admin müşteri, araç ve şoför kayıtlarını yönetir. Şoför kaydı giriş hesabı açmaz. Yetki her API isteğinde veritabanından okunur.
- **API:** `/api/v1`. Yazmalar kendi kaynağımızdan gelmeli ve `Idempotency-Key` taşımalıdır; güncellemeler `If-Match` ile sürüm bildirir. Ortak katman [api.ts](src/server/api.ts) içindedir.
- **Kapatma kuralı:** Bağlı işi olan araç veya şoför kapatılamaz; işler listelenir, hiçbiri kendiliğinden iptal edilmez.

## Yedek ve geri yükleme

```bash
npm run db:backup
npm run db:restore -- backups/<klasör> easygo_restore
```

Yedek, veritabanı dökümünü, özel belgeleri ve dosya özetlerini `BACKUP_TARGET` klasörüne yazar. Geri yükleme özetleri doğrular, sonra **yeni** bir veritabanı ve `storage/restored-<ad>` klasörü oluşturur; var olanın üzerine yazmaz. Geri yüklenen kopyaya geçmek için `.env` içindeki `DATABASE_URL` ve `DOCUMENT_ROOT` değiştirilir. Yedekte ayrıca kaynak kodun ve yerel `docs/` klasörünün arşivi bulunur; `.env` girmez. Yerel yedekler şifreli değildir.

### Push öncesi

`npm run push:prepare` yeni yedek alır, sonra bu projeye ait eski yedekleri, kullanılmayan imajları ve derleme önbelleğini siler. Diğer Docker projelerine dokunmaz. Ardından `dev` dalına push yapılır. Testler push sırasında değil, sprint sonunda bir kez koşulur.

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
| `src/domain` | Saf iş kuralları: Amsterdam saati (diğerleri S03 ile gelir) |
| `src/server` | Ortam, veritabanı, kimlik, kuyruk ve kullanım senaryoları |
| `src/integrations` | E-posta ve özel belge deposu adaptörleri |
| `src/worker` | Arka plan süreci |
| `prisma` | Model, migration, seed |
| `scripts`, `infra` | Kurulum, yedek, geri yükleme, konteyner imajı |
| `tests` | Birim, entegrasyon ve tarayıcı testleri |

Geliştirme `dev` dalında yapılır. Proje belgeleri `docs/` altında yerel tutulur ve depoya eklenmez.
