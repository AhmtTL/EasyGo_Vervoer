# Kullanıcılar, yetkiler ve şoför kayıtları

[Plan](sprint-plani.md) · [F15 Admin Operations](figma/15%20Admin%20Operations%20v2.png) · [ERD](erd.md) · [API](api-integration.md)

## Menü ve görevler

F15’te **Settings → Users and roles** sayfası ve **Drivers** ekranı mevcut. Aynı işlem için ikinci bir hesap sistemi kurulmaz. Yönetim panelinde aşağıdaki iki yol bulunur. Mobilde bunlara “Meer / More / Diğer” üzerinden ulaşılır.

| Menü | NL | EN | TR | Önerilen uygulama yolu |
|---|---|---|---|---|
| Personel hesapları | Instellingen → Gebruikers en rechten | Settings → Users and permissions | Ayarlar → Kullanıcılar ve yetkiler | `/admin/settings/users` |
| Planlama kayıtları | Chauffeurs → Chauffeur toevoegen | Drivers → Add driver | Şoförler → Şoför ekle | `/admin/drivers` |

**US-KU1** — İşletme sahibi olarak personel davet etmek, hesabı görmek, yetkiyi değiştirmek ve erişimi kapatmak istiyorum.

**US-KU2** — Operasyon yöneticisi olarak giriş hesabı açmadan bir şoförü eklemek, aramak, vardiyaya atamak ve gerekirse çalışmaya kapatmak istiyorum.

**US-KU3** — Şoför paneli açıldığında mevcut şoför kaydını bir hesaba bağlayıp yalnız atanmış işleri göstermek istiyorum. Eski yolculuklar ve atamalar değişmemeli.

## Yetki tablosu

F15 “Users and roles” ve F16 “Tariff publish dialog” ayrıntılarını temel alan uygulama planı. Owner işletme sahibidir ve yönetim panelinin tüm işlemlerini yapabilir.

| İşlem | Owner | Admin | Şoför hesabı |
|---|---|---|---|
| Kullanıcıları listele, davet et, rol değiştir, erişimi kapat | Evet | Hayır | Hayır |
| Operasyonel şoför/araç ekle, düzenle, ata | Evet | Evet | Hayır |
| İşi incele, onayla, reddet, alternatif öner | Evet | Evet | Hayır |
| Manuel özel fiyatı gerekçeyle gir | Evet | Minimum ve üstü | Hayır |
| Tarife taslağı düzenle ve simüle et | Evet | Evet | Hayır |
| Yeni fiyat tarifesini yayımla | Evet | Hayır | Hayır |
| İptal politikasını yönet, mali inceleme ve tahsilat yap | Evet | Evet | Hayır |
| Şoför olarak kendi görevini işle | SF’de bağlı profile göre | SF’de bağlı profile göre | SF’de yalnız kendi ataması |

İlk sürümde şoför giriş ekranı ve şoför yetkileri kapalıdır. Müşteri ve misafir personel işlemlerine erişemez. Admin şoför oluşturabilmek için Owner yetkisi istemez. Kullanıcı davetleri ve hesap rolleri için Owner sınırı, yönetim panelindeki konumdan bağımsız olarak sunucuda uygulanır.

## Bileşenler ve işlem sırası

- **Kullanıcılar** — Ad, rol, durum, son giriş ve iki adımlı giriş sütunları. Arama, filtre, davet, detay, süreli daveti yenileme veya iptal, erişim kapatma. Liste, mobil kart ve boş durum ortak bileşenlerden gelir. Kullanıcı detayında Şoförler ekranına kısayol bulunur.
- **Şoförler** — “Şoför ekle” panelinde ad, iletişim telefonu, aktiflik ve erişim durumu. İlk sürümde varsayılan “Giriş hesabı yok”. Bir işlem içinde bir kaynak ve bir şoför kaydı üret. Oluşan kimliği doğrudan vardiya ve atama seçicisinde kullan. Mükerrer olasılığında mevcut şoförü göster, benzer ad veya telefonla otomatik birleştirme yapma.
- **Davet** — Owner e-posta ve izinli rol seçer. Süreli davet tek kullanımlıktır. Doğrulama ve personel TOTP kurulumu tamamlanmadan operasyon yetkisi verilmez. Kendiliğinden personel kaydı yoktur. Aynı e-posta mevcutsa sessizce yeni rol verme. Davet etkinleştirmesi son kullanıcı onayı gerektirir.
- **SF hesap bağlantısı** — Mevcut şoförü seç ve doğrulanmış kullanıcıya bağla. Kullanıcı ve şoför bire bir bağlanır. Yeni kaynak veya ikinci takvim üretilmez. Şoför rolü atanması kişiyi yönetici yapmaz.
- **Devre dışı bırakma** — Hesabı kapatmak aktif oturumları sonlandırır. Şoförü kapatmak yeni atamaları önler. Gelecek işler varsa etkilenenleri listele ve yeniden atama veya açık işletme kararı iste. Geçmiş rit ve belgeler korunur.
- **İşlem geçmişi** — Aktör, hedef, zaman, gerekçe ve değişen yetki kaydedilir. Parola, TOTP sırrı, ham davet bağlantısı ve kimlik doğrulama bilgileri geçmişe yazılmaz.

## API ve veri eki

[Ortak API kurallarını](api-integration.md) kullan. Aşağıdaki yolların ön eki `/api/v1`. Liste ve detay için Owner, operasyon kaynakları için Owner veya Admin yetkisi kontrol edilir. Tüm yazmalarda tekilleştirme, güncellemede sürüm kontrolü yapılır.

| Yöntem ve yol | Kapsam |
|---|---|
| GET /admin/users ve GET /admin/users/{id} | Personel listesi ve detay. Hassas kimlik verisi dönmez. |
| POST /admin/users/invitations | Owner daveti ve tek teslimat olayı. |
| POST /admin/users/invitations/{id}/revoke | Açık daveti iptal et. Yenilemede eski davet geçersizdir. |
| POST /staff/invitations/accept | Geçerli daveti hedef hesap doğrulamasıyla tüket. GET işlemi tüketmez. |
| PUT /admin/users/{id}/access | Rol ve aktiflik. Son etkin Owner kaybını eşzamanlı işlemde de önle. |
| GET, POST /admin/resources ve PUT /admin/resources/{id} | Mevcut sözleşme. Şoför kaydı için tür DRIVER. Hesap yetkisi vermez. |
| PUT /admin/users/{id}/driver | SF'de Owner tarafından tekil şoför bağı. İlk sürümde erişim kapalı. |

S00 şeması `USERS`, Better Auth tabloları, personel davetleri, `RESOURCES`, `DRIVERS`, `AUDIT_LOG` ve `OUTBOX` ilişkilerini birlikte kapsar. `DRIVERS.user_id` boş olabilir, doluysa tekildir. `resource_id` tekil ve zorunludur. Davet, rezervasyona bağlı işlem anahtarından ayrı amaç ve yaşam döngüsüne sahiptir.

## Kabul testleri

| Kod | Eylem ve beklenen sonuç |
|---|---|
| KU-01 | Owner masaüstü ve mobil menüden kullanıcı listesini açar. Admin doğrudan API ile rol değiştirmeyi dener, 403 alır. |
| KU-02 | Admin şoför ekler. Aynı isteği tekrarlayınca bir şoför ve bir kaynak vardır, giriş hesabı yoktur. |
| KU-03 | Owner daveti yeni kişi tarafından doğrulanır. TOTP tamamlanmadan admin işlemi yapılamaz. |
| KU-04 | Süresi geçmiş, iptal edilmiş veya kullanılmış davet yeni erişim vermez. E-postayı önizlemek daveti tüketmez. |
| KU-05 | Son etkin Owner rolü kaldırılamaz. İki eşzamanlı istekte de en az bir etkin Owner kalır. |
| KU-06 | Personel erişimi kapanınca eski oturum korunan kaynağı açamaz. İşlem denetim kaydında görünür. |
| KU-07 | İleri tarihli ataması bulunan şoförü kapatma girişimi etkilenen işleri gösterir. Sessiz iptal olmaz. |
| KU-08 | Şoför kaydı tek başına panel erişimi vermez. İlk sürümde şoför bağlantı ucu kapalıdır. SF'de ikinci kullanıcıya aynı şoför atanamaz. |
