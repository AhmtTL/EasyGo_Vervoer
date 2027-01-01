# Figma v2 · Sprint dağılımı ve görsel kabul

[Proje dizini](../easyGo.md) · [Sprint planı](sprint-plani.md) · [Dosya ve SHA-256 listesi](figma-envanteri.csv)

## Etkin referanslar

Her PNG'nin bir ana sorumlusu vardır. Paylaşılan sayfaların ekranları ilgili işin sprintinde teslim edilir. Örneğin F16'nın tarife ekranı S03'te, ödeme ekranı S07'de, iade ekranı S08'de geliştirilir. Görselleri sprint klasörlerine kopyalama. Yalnız bu listedeki tam adları kullan. Alt klasörleri tarama. Dosya adlarındaki yazım ve boşluklar korunmuştur.

| Kod | Kaynak PNG | Ana sprint | Ayrıca | Kapsam |
|---|---|---|---|---|
| F12 | [12 Design System v2.png](figma/12%20Design%20System%20v2.png) | S01 | S02–S11, SF | Logo, renk, tipografi, grid, tema ve ölçüler |
| F12.1 | [12.1 Components v2.png](figma/12.1%20Components%20v2.png) | S01 | S02–S11, SF | Ortak eylem, giriş, durum ve navigasyon bileşenleri |
| F12.2 | [12.2 Components EN & TR.png](figma/12.2%20Components%20EN%20%26%20TR.png) | S01 | S02–S11, SF | İngilizce ve Türkçe bileşenler, uzun metinler |
| F12.3 | [12.3 Public Website v2.png](figma/12.3%20Public%20Website%20v2.png) | S04 | S05, S11, S12 | Genel site, rezervasyon girişi, iletişim ve kurumsal sayfalar |
| F13 | [13 Booking & Alternatives v2.png](figma/13%20Booking%20%26%20Alternatives%20v2.png) | S05 | S04, S06, S08, S09, S11 | Rota, fiyat, Schiphol, başvuru, alternatif yanıtı ve kısmi iptal |
| F14 | [14 Customer Dashboard v2.png](figma/14%20Customer%20Dashboard%20v2.png) | S09 | S02, S06–S08, S11 | Hesap, müşteri takvimi, ödeme, belgeler ve profil |
| F15 | [15 Admin Operations v2.png](figma/15%20Admin%20Operations%20v2.png) | S06 | S02, S03, S05, S08, S10, S11 | Kullanıcılar, şoförler, kaynaklar, operasyon, takvim, ayarlar ve raporlar |
| F16 | [16 Tarriffs & Finance v2.png](figma/16%20Tarriffs%20%26%20Finance%20v2.png) | S07 | S03, S05, S06, S08, S09, S11 | Tarife, maliyet, ödeme, fatura, iptal ve iade |
| F17 | [17 Driver & Apps v2.png](figma/17%20Driver%20%26%20Apps%20v2.png) | S09 | S11, SF | PWA ve kurulum S09, şoför paneli yalnız SF |
| F18 | [18 Email v2.png](figma/18%20Email%20v2.png) | S10 | S02, S05–S09, S11, S12 | İşlem e-postaları, diller ve görünüm |
| F19 | [19 Business Cards v2.png](figma/19%20Business%20Cards%20v2.png) | S10 | S04, S11, S12 | Ön/arka kartvizit, iki seçenek ve genel rezervasyon QR hedefi |
| F20 | [20 Errors & Recovery v2.png](figma/20%20Errors%20%26%20Recovery%20v2.png) | S11 | S01–S10, SF | Hata ve kurtarma durumları ilgili ekranla birlikte |
| F21 | [21 Prototype v2.png](figma/21%20Prototype%20v2.png) | S11 | S04–S10 | Prototip akışları ve karar dalları |
| F22 | [22 QA & Handoff v2.png](figma/22%20QA%20%26%20Handoff%20v2.png) | S11 | S00–S10, S12, SF | İzlenebilirlik, ölçüm, eksikler ve teslim kontrolleri |

**Diğer varlıklar** — [Resmî logo](easyGo_Logo.png) S01'den itibaren her yüzeyde 1:1, özgün renkler ve Fit ile kullanılır. [Kalıcı QR](reserveren.svg) S04/S10/S12'de yalnız `https://easygovervoer.nl/reserveren` içindir. Müşterinin özel ödeme QR'ı S07'de ayrıca üretilir. `eski/` ve demo kapsam dışıdır.

## %100 PNG uyumu nasıl ölçülür?

**Kaynak kapsamı** — 14/14 etkin PNG atanmıştır. Bu oran tasarımın uygulandığını göstermez. **Görsel uyum henüz ölçülmedi.** F22'deki 53 gereksinim ve 3.210 çerçeve farklı ölçülerdir. Her çerçeve bağımsız bir sayfa değildir. F21 akışları ve F22 notları için ölçüt, senaryo ve kanıt eşleşmesidir.

1. Her sprintte önce kaynak dosya adını, SHA-256 değerini, çerçeve adını, rolü, test verisini, genişliği, temayı, dili ve durumu kaydet. Çerçeveyle uygulama yolu arasında eşleştirme kur. Figma'nın geliştirici notlarını veya boş tuvalini arayüze taşıma.
2. Görsel karşılaştırmayı aynı ölçüde, aynı örnek verilerle ve mümkünse Figma'dan alınmış özgün 1× çerçeveyle yap. Bazı panoların yüksekliği 32.768 px. Ölçeklenmiş genel panoyu büyüterek birebir doğrulama yapma. Eksik 1× kaynak varsa dosya ve çerçeveyi “referans bekliyor” olarak bildir. Mevcut PNG'leri değiştirme.
3. Playwright testinde tarayıcı ve işletim sistemi sürümünü, cihaz piksel oranını, yerel saati, dili, verileri, görsel varlıkları ve Inter yazı tipini sabitle. Fontları bekle, animasyonları ve imleç yanıp sönmesini durdur. Sistem teması hem açık hem koyu tercihe göre doğrulanır.
4. Beklenen, gerçekleşen ve fark görsellerini sakla. Birebir koşul aynı boyut ve sıfır farklı pikseldir. Renk, boyut, boşluk, hizalama, ikon, fotoğraf, logo, metin, odak ve durum farklarını ayrı incele. Eşik artırarak, alan maskeleyerek veya uygulamanın görüntüsünü otomatik referans yaparak sonucu geçirme.
5. Her hedef için **eşleşti / fark var / referans bekliyor / test bekliyor** durumunu kaydet. Yeni çeviri veya eksik tasarımda paylaşılan bileşenlerle uygulamaya devam et, ekranı ayrıca incele. Referansı olmayan ekrana birebir onay verme. Yazı rasterizasyonu farkları da raporlanır. Onaylı yeni referans gerekirse sürüm ve gerekçesi saklanır.
6. İlk sürümde geçerli eşleşen çerçeve sayısını planlanan toplam çerçeve sayısına böl. Eksik ve test bekleyenler paydada kalır. SF ayrı raporlanır. Her iki temada tüm hedefler kanıtlanana kadar %100 görsel uyum ilan edilmez. E-posta, PDF ve baskıyı kendi görüntüleme ortamında ayrıca kontrol et.

### Görsel test kaydı örneği

| Sprint | Referans ve çerçeve | Durum ve veri | Görünüm | Uygulama yolu | Sonuç | Kanıt |
|---|---|---|---|---|---|---|
| S05 | F13 / Route price | 20 km, 30 dk, €60, 2 kişi | NL, 390, açık | /reserveren | Test bekliyor | Henüz yok |
| S02 | F15 / Users and roles | Owner, iki personel | NL, 1440, koyu | /admin/settings/users | Test bekliyor | Henüz yok |

## Figma iyileştirmeleri ve eksiklerin sorumluları

| No | Sprint | Kaynak ve gözlem | Beklenen sonuç |
|---|---|---|---|
| G01 | S01 | F12–12.2, F22. Bazı dar ekran metinlerinde kayıtlı stil eksik. | Ortak stil ve sayısal hizalama kullan. Logo gerilmez, ikon etiketi kesilmez. 44×44 dokunma hedeflerini metin bağlantılarında da kontrol et. |
| G02 | S01–S11 | F22'ye göre yalnız NL olan sayılar F12.3 için 14/20, F13 için 44/54, F14 için 34/51, F15 için 39/60, F16 için 34/57, F17 için 8/49. | Her sprint kendi NL/EN/TR anahtarlarını teslim eder. Eksik anahtar, kırpılma ve teknik durum kodları denetlenir. Form bilgileri ve teklif süresi korunur. |
| G03 | S01–S11 | 390 ve 1440 yaygın, 320/1024 sınırlı, 1280 özellikle müşteri panelinde. | 390 ve 1440'ta iki tema × üç dil. 320, 375, 768, 1024, 1280 ve 1920'de yerleşim kontrolü. Klavye, ekran okuyucu, %200 yakınlaştırma, odak ve azaltılmış hareket testi. |
| G04 | S02 | F15 Users and roles ve Drivers var. Şoför kaydı ve giriş yetkisi karıştırılabilir. | Ayarlar altındaki Kullanıcılar ve yetkiler menüsünü koru. Şoför ekleme ve bağlantı için [KU-01–08](kullanicilar.md) testlerini kullan. |
| G05 | S04–S05 | EC-01, EC-26. Geçiş bağlantısı kısmi, A → B → A örneği eksik. | Formu yeniden doldurtma. Aynı şehirde iki farklı adres geçerli. Aynı ardışık adres reddedilir. Duraklı tek rit ile ayrı dönüş ayrı ücretlenir. |
| G06 | S05–S06 | F13, F15, F21. Başvuru, kesin onay ve ödeme farklı aşamalar. | Her adımda tek öncelikli eylem. Ücret, son ücretsiz an, teklif sonu ve sıradaki adım görünür. Alternatifte iki fiyat ve saat açıkça karşılaştırılır. |
| G07 | S07–S08 | EC-23, F16. İki ritli ödemenin kısmi iade prototipi sınırlı. | Hangi yönün iptal edildiğini, korunan payı, bekleyen iadeyi ve kalan tahsilatı ayrı göster. Ödeme doğrulanana kadar başarı mesajı yok. |
| G08 | S09 | AC-18, EC-19. Mobil kurulum ve rol erişimi doğrulanmamış. | Sahiplik testi, kurulum yoksa tarayıcı yönlendirmesi, reddedilen izinde e-posta yolunun çalışması. |
| G09 | S10 | EC-20, EC-29. Ödenmiş ritte atlanan hatırlatma günlüğü eksik. | F15 bildirim geçmişinde “zaten ödendi” gerekçesi görünür. E-posta tarayıcısının GET isteği işlem yapmaz, anahtarı tüketmez. |
| G10 | S11 | F21–22. Koyu tema, ret ve geri dönüş dallarının tamamı denenmemiş. | Her akışı olumlu, olumsuz ve tekrar girişle çalıştır. F20'deki 38 durumun ilgili testi ve kurtarma eylemi kaydedilir. |
| G11 | S10–S12 | F18, F19, F22. Şirket bilgileri ve ödeme QR örneği geçici. | Doğrulanmış iletişim ve belge alanları, farklı e-posta istemcileri, baskıdaki QR tarama testi. Gerçek ödeme bağlantısı kartvizite taşınmaz. |

**Teslim ilkesi** — Mevcut v2 kompozisyonunu koru. Tasarımda olmayan ekranı önce aynı bileşenlerle ve içerikle tarif et. İş kuralına aykırı durum veya erişilebilirlik sorunu varsa ilgili ekranı, nedeni ve düzeltmeyi raporla. Eski PNG'yle boşluk doldurma.
