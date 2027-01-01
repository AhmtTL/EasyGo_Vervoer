# EasyGo Vervoer · Bağımlılıklar

[Belge dizini](../easyGo.md) · [Mimari](architecture.md) · [API](api-integration.md)

Planlanan bağımlılık envanteridir. Henüz uygulama paketi veya kilit dosyası yoktur. İlk kurulumda uyumlu kararlı sürümler seçilip paket kilidine ve Docker imaj etiketlerine sabitlenir. Sürümlerle birlikte lisans, bakım ve açık taraması kaydedilir.

| Katman | Paket veya servis | Kullanım ve ön koşul |
|---|---|---|
| Çalışma ortamı | Node.js LTS, npm, TypeScript strict | Web ve worker aynı sürüm. Tek paket kilidi ve temiz npm ci kurulumu |
| Arayüz | next, react, react-dom, tailwindcss, shadcn/ui | Ortak bileşenler, tema değişkenleri, sunucu ve istemci sınırları |
| Form ve dil | react-hook-form, @hookform/resolvers, zod, next-intl | Aynı doğrulama şemaları, NL/EN/TR kaynakları, yerelleştirilmiş para ve tarih |
| Takvim | @fullcalendar/core, react, daygrid, timegrid, list, interaction eklentileri | Standard paket ailesi. Araç ve şoför için filtreler. Ücretli kaynak zaman çizelgesi varsayılmaz. |
| Tarih ve tutar | @js-temporal/polyfill, decimal.js | Amsterdam yerel saat doğrulaması, tam sent, oran hesabı |
| Kalıcılık | PostgreSQL, btree_gist, prisma, @prisma/client, pg | Örtüşme kısıtları için SQL migration. Kuyruk aynı veritabanında |
| Hesap | better-auth, Prisma adaptörü, TOTP | Açık personel kaydı yok. Kurtarma ve 2FA kurulum testi |
| Adres ve rota | PDOK, OSRM Backend, OpenStreetMap NL verisi | Yerelde test adaptörü. Canlıda kendi OSRM ağı ve veri atfı. Veri yenilemede eski sürüme dönüş |
| Tahsilat | Mollie Payments ve Refunds, sunucu HTTP istemcisi | Test ve canlı anahtarlar ayrılır. İşlem başına sağlayıcı masrafı olabilir. Fiziksel POS bağımsız |
| İletişim | resend, @react-email/components, @react-email/render, nodemailer, Mailpit, web-push | Yerelde SMTP. Canlıda DNS doğrulaması, yanıt kutusu, VAPID ve HTTPS |
| Belgeler | pdfkit, qrcode, lisanslı Unicode font | Türkçe karakter ve avro desteği. Özel dosya depolama |
| Kalite | vitest, @playwright/test, ESLint, @axe-core/playwright | Birim, tarayıcı, klavye, erişilebilirlik ve gerçek PostgreSQL entegrasyonu |
| Dağıtım | Docker Engine, Compose, Linux VM, Caddy | Kalıcı volume, erişim ayarları, şifreli dış yedek, izleme |

## Ortam sözleşmesi

| Grup | Değişkenler | Yerel davranış |
|---|---|---|
| Temel | APP_ENV, APP_URL, DATABASE_URL, BETTER_AUTH_SECRET | Geliştirme sırrı ilk kurulumda üretilir |
| Rota | ROUTING_MODE, PDOK_BASE_URL, OSRM_BASE_URL | fixture modu. İnternet ve harita anahtarı gerekmez |
| Ödeme | PAYMENT_MODE, MOLLIE_API_KEY, MOLLIE_PROFILE_ID, WEBHOOK_BASE_URL | fake modu. Canlı hesap bilgisi okunmaz |
| İletişim | MAIL_MODE, SMTP_URL, RESEND_API_KEY, RESEND_WEBHOOK_SECRET, MAIL_FROM, MAIL_REPLY_TO | Mailpit. Dış gönderim yok |
| Push | PUSH_ENABLED, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | Varsayılan kapalı, sahte sağlayıcı ile test |
| Dosya | DOCUMENT_ROOT, BACKUP_TARGET | Özel yerel klasör, git dışında |

Tarifeler, iptal saatleri ve dört tavan veritabanında yönetilir. Bunlar ortam değişkeni veya sabit frontend değeri yapılmaz. Sırları .env.example içine yazma. Canlı profil sahte servisler veya eksik zorunlu sırlarla başlamaz. Yerel sıfırdan kurulum, migration, seed, web, worker ve Mailpit birlikte sınanır.

## Bağımlılık sırası

1. PostgreSQL → uzantı ve migration → başlangıç araç/şoför ve politika → web ve worker.
2. Örnek adres ve sahte ödeme → rezervasyon ve takvim → ödeme, fatura, iptal ve iade testleri.
3. Gerçek yol veri seti ve test ödeme hesabı → test webhook'u → mutabakat → canlı anahtarlar.
4. Doğrulanmış alan adı, gönderim adresi, özel belge depolaması, [logo](easyGo_Logo.png) ve PWA ikonlarının cihaz testi, üretim izleme → yayın.

İlk sürümde Google harita hesabı, SMS sağlayıcısı, Redis, Kubernetes ve mağaza üyeliği gerekmiyor. Sunucu, e-posta hacmi, ödeme ücretleri, yol verisinin işlenmesi ve yedekler için bütçe ayrılır.
