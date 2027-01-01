# EasyGo Vervoer · Varlık ilişki modeli

[Belge dizini](../easyGo.md) · [İş kuralları](business-rules.md) · [API](api-integration.md)

Mantıksal PostgreSQL tasarımı. Üç görünümde aynı adlı tablolar aynı varlıktır. Bağlantının çokluk işareti en yakın tabloyu tarif eder. Tablolarda aksi belirtilmedikçe id UUID birincil anahtar, yabancı anahtarlar ilgili id, zamanlar timestamptz ve tutarlar tam senttir.

## 1. Teklif, rezervasyon ve takvim

```mermaid
erDiagram
  USERS |o--o| CUSTOMERS : account
  CUSTOMERS ||--o{ BOOKINGS : requests
  BOOKINGS ||--|{ RIDES : contains
  BOOKINGS ||--o{ PROPOSALS : receives
  QUOTES ||--|{ QUOTE_RIDES : prices
  QUOTE_RIDES ||--|{ STOPS : orders
  QUOTES ||--o| BOOKINGS : initial
  QUOTES ||--o| PROPOSALS : alternative
  QUOTE_RIDES ||--o| RIDES : accepted
  RIDES |o--o{ BLOCKS : schedules
  PROPOSALS |o--o{ BLOCKS : holds
  RESOURCES ||--o{ BLOCKS : reserves
  RESOURCES ||--o{ WORK_WINDOWS : availability
  RESOURCES ||--o| VEHICLES : vehicle
  RESOURCES ||--o| DRIVERS : driver
  USERS |o--o| DRIVERS : login
  BOOKINGS ||--o{ ACTION_TOKENS : authorizes
```

| Tablo | Kritik alanlar ve kısıtlar |
|---|---|
| USERS, CUSTOMERS | Better Auth kullanıcı, oturum, hesap, doğrulama ve iki adım tabloları. Rol, dil ve tema. Müşteri user_id isteğe bağlı ve tekil. Misafire id ile erişim verilmez. |
| BOOKINGS | ref tekil, customer_id, initial_quote_id tekil, accepted_quote_id, contact_snapshot, locale, terms_version, accepted_at, payment_choice, status, revision. Başvuru iletişim kaydı sonradan profil değişse de korunur. |
| QUOTES, QUOTE_RIDES | expires_at, consumed_at, input_digest, total_cents. Satırda quote_id + sıra tekil, pickup_at, target_arrival_at, passengers, metres, seconds, breakdown, vat_bps, gross_cents, pricing_version_id, policy_version_id, tier_index, rate_bps, cap_cents, free_until, visible_limit_cents. Teklif satırı değiştirilemez. |
| STOPS, POPULAR_PLACES | quote_ride_id + sıra tekil. İlk ve son dahil en az iki nokta. Kaynak kimliği, adres ve doğrulanmış konum. Adminin yer listesi değişse de kabul edilmiş buluşma noktası korunur. |
| RIDES, PROPOSALS | booking_id + sıra tekil, accepted_quote_ride_id tekil, durum ve gerçek zamanlar. Öneride booking_id, quote_id tekil, bitiş, karar zamanı ve durum. Rezervasyonda aynı anda en çok bir aktif öneri. |
| RESOURCES, VEHICLES, DRIVERS | Her kaynak tam bir araç veya şofördür. Araçta kapasite, personelde etkinlik. Her alt kaydın resource_id alanı tekildir. |
| WORK_WINDOWS, BLOCKS | Haftalık çalışma ve gün istisnası. Blokta resource_id, ride_id, proposal_id, tür, occupied_range, expires_at, active. Tür HOLD, CONFIRMED veya CLOSED. Kapanışta ride_id boş olabilir. Her önerilen rit için biri araç, biri şoför olmak üzere iki blok. |
| ACTION_TOKENS | booking_id, varsa proposal_id veya ride_id, digest tekil, amaç, expires_at, used_at, revoked_at. Ham anahtar saklanmaz. |

HOLD kabulünde aynı bloklar kesinleşir ve ritin kabul edilmiş teklif satırı güncellenir. Geçmiş satır ilk teklif ve öneri üzerinden erişilebilir. Boş sürüş uygunluğu aynı işlemde kaynak kilidiyle kontrol edilir.

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE blocks ADD CONSTRAINT active_resource_overlap
  EXCLUDE USING gist (resource_id WITH =, occupied_range WITH &&)
  WHERE (active);
```

Aralık tipi tstzrange, biçim [başlangıç, bitiş). Boş aralığı reddet. HOLD süresi SQL saatine dayanan değişken bir indeks koşuluyla yönetilmez. İşlem başında ve worker üzerinden süresi dolan kayıtlar pasifleştirilir.

## 2. Tarife ve iptal

```mermaid
erDiagram
  PRICING_VERSIONS ||--o{ FIXED_ROUTES : defines
  PRICING_VERSIONS ||--o{ HOLIDAYS : lists
  PRICING_VERSIONS ||--o{ QUOTE_RIDES : applies
  SERVICE_AREAS ||--o{ FIXED_ROUTES : origin
  SERVICE_AREAS ||--o{ FIXED_ROUTES : destination
  POLICY_VERSIONS ||--|{ POLICY_TIERS : specifies
  POLICY_TIERS ||--o{ QUOTE_RIDES : snapshots
  RIDES ||--o| CANCELLATIONS : cancels
  USERS |o--o{ CANCELLATIONS : reviews
```

- PRICING_VERSIONS saklanan ücret, minimum, katsayı, zaman ve etkinlik alanlarını taşır. Sabit rota fiyatı boşsa kural pasiftir. SERVICE_AREAS içinde üs, çekirdek bölge ve yerleşim kodları bulunur.
- POLICY_VERSIONS içinde free_minutes, rate_bps, enabled, published_at ve created_by. POLICY_TIERS birincil anahtarı (policy_version_id, tier_index). lower_cents sırasıyla 0, 10000, 20000, 50000. Üst sınır sonraki alt sınırdan türetilir. Her satırın cap_cents alanı bağımsızdır. İlk değerler 1500, 2000, 3000, 5000. Dört satır tamamlanmadan sürüm yayımlanamaz.
- QUOTE_RIDES üzerinde (policy_version_id, tier_index) bileşik yabancı anahtardır. BR-09 uyarınca değerler ayrıca dondurulur. CANCELLATIONS içinde ride_id tekil, received_at, initiator, decision_status, evidence_ref, net_loss_cents, allowed_cents, fee_cents, reason, reviewer_id ve decided_at. Bekleyen karar ile sıfır kesinti ayrıştırılır.

## 3. Tahsilat, belgeler ve gönderim

```mermaid
erDiagram
  BOOKINGS ||--o{ PAYMENT_ATTEMPTS : attempts
  PAYMENT_ATTEMPTS |o--o| SETTLEMENTS : settles
  BOOKINGS ||--o{ SETTLEMENTS : receives
  SETTLEMENTS ||--|{ ALLOCATIONS : distributes
  RIDES ||--o{ ALLOCATIONS : receives
  ALLOCATIONS ||--o{ REFUNDS : limits
  CANCELLATIONS ||--o{ REFUNDS : authorizes
  BOOKINGS ||--o{ DOCUMENTS : owns
  OUTBOX ||--o{ DELIVERIES : sends
  USERS ||--o{ PUSH_SUBSCRIPTIONS : enables
```

| Kayıt | Tutarlılık |
|---|---|
| PAYMENT_ATTEMPTS, SETTLEMENTS | Her denemede sağlayıcı id ve idempotency key tekil. Beklenen tutar ve ortam sabit. POS/nakitte attempt boş, yöntem, sorumlu, zaman ve terminal referansı kayıtlı. |
| ALLOCATIONS, REFUNDS | (settlement_id, ride_id) tekil. Dağıtım toplamı tahsilata eşit. İade satırı dağıtım ve iptal ile aynı rite ait. Haricî iade id tekil. Bekleyen ve kesinleşen iadelerin toplamı payı aşamaz. |
| DOCUMENTS | Tür, kaynak türü ve kaynak id bileşimi tekil. Kaynak tahsilat, rit veya iade olabilir. Belge no tekil, özel dosya anahtarı ve gerekiyorsa önceki belge id. |
| OUTBOX, DELIVERIES, PUSH_SUBSCRIPTIONS | event_key tekil, next_attempt_at, deneme sayısı, durum. Olay + kanal + hedef tekil. İzin geri çekilince abonelik devre dışı. |
| AUDIT_LOG, IDEMPOTENCY_KEYS, SETTINGS | Aktör, işlem, kayıt, önceki ve yeni sürüm, zaman. Anahtar kapsamı aktör + eylem + anahtar. İstek özeti, sonuç referansı ve son tarih. Finansal kayıtta silme zinciri yok. Global takvim ve bildirim ayarları sürümlü. |

Tekillik ve pozitif değer denetimleri veritabanında, tablolar arası toplam ve dört kademe denetimi kilitli yayın veya ödeme işlemi içinde uygulanır. Şema fiziksel migration öncesi taslaktır.
