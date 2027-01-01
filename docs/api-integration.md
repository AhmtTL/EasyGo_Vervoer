# EasyGo Vervoer · API ve entegrasyon sözleşmesi

[Belge dizini](../easyGo.md) · [ERD](erd.md) · [Kabul kriterleri](acceptance-criteria.md)

Planlanan REST sözleşmesidir. Örnek kimlikler temsili ve adresler kurgudur. Tablodaki tüm yolların ön eki `/api/v1`. JSON alanları camelCase, parasal değerler EUR sent, oranlar baz puan, süreler açık birimlidir. ISO 8601 zamanında UTC farkı zorunlu. Sunucu Europe/Amsterdam doğrulaması yapar.

## Ortak kurallar

- İstemci yazmalarında `Idempotency-Key` ve yetkili değişikliklerde `If-Match` sürümü kullan. Aynı kapsam ve gövdeye aynı sonucu döndür. Değişik gövdede 409, eski sürümde 412. Webhook'lar sağlayıcı sözleşmesine ve kalıcı olay tekilliğine tabidir.
- Kimlik için güvenli oturum çerezi veya yalnız ilgili amaçta geçerli misafir anahtarı kullan. Hesap, müşteri, belge ve rezervasyon bağını sunucuda kontrol et. GET ile onay, tahsilat, iptal ve anahtar tüketimi yapılmaz. Oturumlu yazmalarda kaynak ve CSRF denetimi uygula.
- 200 okuma/karar, 201 kayıt, 202 inceleme veya asenkron işlem, 303 ödeme yönlendirmesi. 400 biçim, 401 giriş, 403 yetki, 404 erişilemeyen özel kayıt, 409 çakışma, 410 süre sonu, 422 kural, 429 hız sınırı, 503 dış hizmet. Yanıtlar kişisel veri içermeyen requestId taşır.

```json
{"error":{"code":"CAP_EXCEEDED","field":"feeCents","maxCents":800,"requestId":"req_demo"}}
```

## Müşteri ve rezervasyon

| Yöntem ve yol | Yetki ve girdi | Sonuç |
|---|---|---|
| GET /locations/suggest | Genel, q, locale | Sınırlı öneri, kaynak ve opaque id. Ham aramayı loglama |
| GET /locations/{id} | Genel, seçilen id | Sunucuda doğrulanmış konum referansı |
| POST /availability | Genel, gün, süre ve kişi | visible false veya uygun başlangıçlar. Araç, şoför ve müşteri verisi yok |
| POST /quotes | Genel, sıralı ritler | Süreli fiyat, rit başına koşullar ve toplam |
| POST /bookings | Genel, quoteId, ad, telefon, e-posta, locale, paymentChoice, termsVersion, kabul | 201 PENDING ve referans. Süre ve tek kullanım zorunlu |
| POST /proposals/respond | Üye veya özel anahtar, proposalId, ACCEPT veya DECLINE | Geçerli tüm ritler için karar. Eski teklifte 410 |
| GET /me/calendar | Üye, from ve to | Yalnız kendi ritleri, [from,to) |
| GET /bookings/{id} | Sahip veya kapsamlı misafir bağlantısı | Ritler, ödeme ve iptal özeti |
| POST /rides/{id}/cancel | Sahip, yetkili personel veya iptal anahtarı | Her rit için tek kayıt, CANCELLED ve mali durum |
| POST /payments/start | Sahip veya ödeme anahtarı, bookingId | Onaylı açık bakiye için 303. Tarayıcı tutar seçemez |
| GET /documents/{id} | Sahip veya yetkili personel | Erişim denetimli PDF |
| PUT /me/preferences | Oturum, locale, theme | NL, EN, TR ve system, light, dark tercihi |
| POST /contact | Genel, kimlik ve mesaj | Hız sınırlı 202, teslimat işi |

## Teklif örneği

İkinci nokta için sabit fiyatın henüz girilmediği kurgu bir rota kullanılır. Gidiş, dönüş ve ek ritler aynı rides dizisinin bağımsız elemanlarıdır. Aradaki noktalar sıralı duraklardır. Schiphol için pickupAt yerine targetArrivalAt gönderilebilir. Aynı ritte ikisi birlikte kabul edilmez.

```json
{
  "locale":"nl",
  "rides":[{"points":["loc_a","loc_b"],"pickupAt":"2027-01-15T14:00:00+01:00","passengers":2}]
}
```

```json
{
  "quoteId":"q_demo","currency":"EUR","totalCents":6000,
  "expiresAt":"2027-01-10T09:15:00Z",
  "rides":[{
    "metres":20000,"seconds":1800,"grossCents":6000,"pricingVersion":"v1",
    "pickupAt":"2027-01-15T14:00:00+01:00","pricingSource":"DISTANCE",
    "cancellation":{"policyVersion":"p1","freeMinutes":120,
      "freeUntil":"2027-01-15T12:00:00+01:00","rateBps":1500,
      "tier":"K1","tierCapCents":1500,"visibleLimitCents":900}
  }]
}
```

## Yönetici

| Yöntem ve yol | Sözleşme |
|---|---|
| GET /admin/bookings | cursor, status, paymentStatus, date ve arama. Liste ve sonraki cursor |
| POST /admin/bookings | Manuel talep. Teklif, mutabakat kanıtı, varsa özel tutar ve gerekçe. Aynı onay servisi |
| POST /admin/bookings/{id}/decision | APPROVE + tüm atamalar, REJECT + gerekçe veya PROPOSE + yeni teklif ve atamalar |
| GET /admin/calendar | from, to, vehicleId, driverId, status. Bloklar, gösterilecek saatler ve uygunluk uyarıları |
| POST /admin/blocks | resourceId, başlangıç, bitiş, neden. Onaylı işle çakışırsa 409 |
| DELETE /admin/blocks/{id} | Yalnız manuel kapanışın kaldırılması. Atama silinemez |
| PUT /admin/availability | Haftalık vardiya, gün istisnası, görünürlük, tampon ve seçim adımı |
| POST /admin/pricing/preview | Taslak kalemler, sabit rota ve örnek girdi. Kaydetmeden eski ve yeni toplam |
| POST /admin/pricing/versions | Doğrulanan yeni tarife, geçerlilik ve sabit rota listesi |
| GET /admin/cancellation-policies/current | Etkin ayarlar ve ETag |
| POST /admin/cancellation-policies/preview | Örnek bedeller için önceki ve yeni tavanlar, yayın yapmaz |
| GET /admin/cancellation-policies | Yayınlayan kişi, zaman, etkin sürüm ve önceki değerler |
| GET /admin/cancellations | Durum ve gün filtresi. İncelemedeki talepler, kanıtlar ve kayıtlı üst sınırlar |
| GET /admin/resources | Araç, şoför, kapasite ve etkinlik filtreleri |
| PUT /admin/resources/{id} | Yetkili araç veya şoför güncellemesi. Açık atamalar korunur |
| POST /admin/resources | Yeni araç veya şoför. Hesap yetkisi ayrıca verilir |
| PUT /admin/popular-places/{id} | Doğrulanmış adres, kısa ad, çeviriler ve etkinlik |
| PUT /admin/service-areas/{id} | Üs, çekirdek alan ve yerleşim kodları. Değişiklik teklif geçmişine yansımaz |
| POST /admin/cancellation-policies | Yetkili, If-Match, aşağıdaki tam sürüm. Tek işlemde yayın ve audit |
| POST /admin/cancellations/{id}/decision | WAIVE veya CHARGE, netLossCents, feeCents, reason, evidenceRef. Sunucu kayıtlı tavanı uygular |
| POST /admin/rides/{id}/settle | CASH veya POS, tutar ve terminal referansı. Aktif borcu aşamaz |
| POST /admin/rides/{id}/start veya /admin/rides/{id}/complete | Durum geçişi ve zamanı. Tamamlanmada ritbewijs |
| GET /admin/reconciliation | Tarih ve kanal bazında tahsilat, bekleyen iadeler, farklar |
| POST /admin/deliveries/{id}/retry | Yeniden denemeye uygun ve hâlâ geçerli olaylar |

### İptal politikasını yayımlama

```json
{
  "enabled":true,"freeMinutes":120,"rateBps":1500,
  "tiers":[
    {"id":"K1","fromCents":0,"capCents":1500},
    {"id":"K2","fromCents":10000,"capCents":2000},
    {"id":"K3","fromCents":20000,"capCents":3000},
    {"id":"K4","fromCents":50000,"capCents":5000}
  ]
}
```

Bir hücre değişse de dört satır birlikte doğrulanır. Alt sınırlar sabittir. Tavanlar düzenlenebilir. Eksik satır, yanlış eşik, geçersiz oran veya negatif süre ve para 422 üretir. Yanıt yeni policyVersion ve etkilenen teklif kapsamını verir. Mevcut teklifleri toplu güncelleme yoktur.

Örnek geç iptalde rit €500 ve net zarar €8 ise `{"decision":"CHARGE","netLossCents":800,"feeCents":800,"reason":"Aantoonbare voorrijkosten","evidenceRef":"ev_demo"}` kabul edilebilir. €8,01 denemesi CAP_EXCEEDED döndürür. Onaylı iade 49200 sent ise 202 ile iade işi döner. Başarı e-postası yalnız kesinleşince gönderilir.

## Dış servisler

1. **PDOK** — [Suggest ve Lookup](https://www.pdok.nl/pdok-locatieserver) için [v3.1 OpenAPI](https://api.pdok.nl/bzk/locatieserver/search/v3_1/ui/) sözleşmesini kullan. Önerileri kendi popüler konumlarıyla birleştir. Kaynak kimliğini sunucuda çöz, WGS84 boylam ve enlem sırasını doğrula. Yazma gecikmesi, iptal edilen istekler ve hız sınırı uygula.
2. **OSRM** — [HTTP Route](https://project-osrm.org/docs/v26.6.1/http) üzerinden iç serviste `/route/v1/driving/{coordinates}?steps=false&overview=false`. Boylam,enlem çiftlerini durak sırasıyla noktalı virgülle ayır. code Ok ve dolu routes bekle. distance metre, duration saniye. NoRoute veya erişim hatasında manuel teklif sun. Navigasyon yönergesi üretme.
3. **Mollie** — [Ödeme akışı](https://docs.mollie.com/docs/accepting-payments) ve [tekrar koruması](https://docs.mollie.com/reference/api-idempotency). Sunucuda POST /v2/payments için EUR ve iki ondalıklı değer, açıklama, anonim sipariş referansı, redirectUrl ve webhookUrl kullan. Dönen id'yi kaydet, _links.checkout adresine 303 dön. POST /webhooks/mollie üzerinde klasik ödeme bildirimi id’sini al. Sağlayıcıdan GET ile durumu tekrar oku, kayıt, ortam, tutar, para ve beklenen sağlayıcı hesabını doğrula. Güvenli kayıt sonrası 200. Kesin sonucu bilinmeyen denemeyi körlemesine tekrarlama.
4. **İadeler** — [Kısmi iade](https://docs.mollie.com/docs/refunds) için [POST /v2/payments/{paymentId}/refunds](https://docs.mollie.com/reference/create-refund). Tahsilat payı ve iade kimliğiyle eşleştir. Gecikmiş sonuçları sorgula. Zaman aşımında önce mevcut işlemi ara. POS ve nakit iadesi ayrı manuel kanaldan kanıtla kaydedilir.
5. **Resend ve Web Push** — E-posta işini kayıtlı dilde oluştur. POST /webhooks/resend için [imza doğrulamasını](https://resend.com/docs/webhooks/verify-webhooks-requests) ham gövdede uygula. Sağlayıcı olay kimliğine göre tekilleştir. Push aboneliği kullanıcı izniyle POST /me/push-subscriptions üzerinden eklenir ve DELETE /me/push-subscriptions/{id} ile kapatılır. Geçersiz abonelikte teslimat durdurulur.

Yerel testlerde kişisel veri ve canlı sır kullanılmaz. Haricî webhook testi gerektiğinde yalnız test uçlarını geçici HTTPS üzerinden aç. Form ve yönetici tarafında sağlayıcı hata gövdesini doğrudan gösterme.
