# EasyGo Vervoer · Sınır ve hata durumları

[Belge dizini](../easyGo.md) · [Kabul senaryoları](acceptance-criteria.md) · [API](api-integration.md)

EC-01–21 numaraları aynı numaralı hikâyeye karşılık gelir. Bir dış sistem yanıt vermediğinde kullanıcıya doğrulanmamış başarı mesajı gösterilmez.

| Kimlik | Durum | Beklenen tepki |
|---|---|---|
| EC-01 | Ana sayfadaki formdan geçiş | Girilen rota korunur, kişisel bilgiler URL'ye eklenmez. |
| EC-02 | Rota bulunamadı | Kuş uçuşu fiyat üretme. Girdiyi sakla ve manuel teklif sun. |
| EC-03 | Dönüş gidişten önce veya aynı araç yetişemiyor | Yalnız sorunlu riti işaretle, diğer bilgileri silme. |
| EC-04 | Önerilen alış geçmişte | Geçerli sonraki saat öner, yolcu onaylamadan değiştirme. |
| EC-05 | İstemci fiyatı değiştirir veya teklif dolar | Değiştirilmiş veriyi reddet, süresi dolan teklifi yenilet. |
| EC-06 | İki admin son aracı aynı anda seçer | Tek işlem başarılı olur, kaybeden güncel takvimi alır. |
| EC-07 | Eski bağlantı ya da ret ve kabul yarışı | Yalnız geçerli ilk karar işler. Süre sonu serbest bırakır. |
| EC-08 | Blokla çakışan ücretli rit | Önce çözüm iste. İşi otomatik iptal etme. |
| EC-09 | Form açıkken son slot alınır | Yeniden doğrula ve alternatif saat göster. Başka müşterinin adını verme. |
| EC-10 | İşletme maliyeti girilmemiş | Kârlılığı bilinmiyor göster, km satış fiyatını maliyet sayma. |
| EC-11 | Çakışan geçerlilik tarihleri | Sürümü etkinleştirme, çakışan kaydı göster. |
| EC-12 | Adı benzer yerleşim veya ara durak | Kimlikle eşleştir. Kural kapsamıyorsa standart tarife uygula. |
| EC-13 | Yanlış para, yanlış profil ya da iptal sonrası ödeme | İncelemeye al, riti yeniden açma. |
| EC-14 | POS reddi, cihaz çevrimdışı veya çift kayıt | Ödeme kanıtı olmadan ödendi işaretleme. Tekrarı engelle. |
| EC-15 | Bildirim 12.00.01'de gelir | İptali kaydet ve geç iptal incelemesi aç. Adminin okuma saatini kullanma. |
| EC-16 | Negatif tutar, eksik satır, tekrar veya eski sürüm | Tüm yayını reddet. Geçerli sürümü koru. |
| EC-17 | İade isteği zaman aşımına uğrar | Sağlayıcı durumunu sorgula. Sonuç belirsizken ikinci iade gönderme. |
| EC-18 | Aynı e-posta ile eski misafir talebi | Sahiplik doğrulanmadan otomatik bağlama. |
| EC-19 | Bildirim izni reddedildi veya kurulum desteklenmiyor | Web ve e-posta akışı çalışır. İzni tekrar zorlamaz. |
| EC-20 | Ödenmiş ritin eski ödeme hatırlatması | Gönderimi atla ve sebebini kaydet. |
| EC-21 | Atama ekranda açıkken değişir | Yetkiyi yeniden denetle ve eski cihazda işlemi reddet. |

## Birden çok işlemi etkileyen durumlar

| Kimlik | Olay | Sistem davranışı ve kontrol |
|---|---|---|
| EC-22 | İlkbaharda saat atlanıyor, sonbaharda saat iki kez yaşanıyor | Boşlukta 422. Tekrarda iki UTC farkı arasından seçim iste. İptal süresini mutlak zamandan çıkar. |
| EC-23 | Bir ödeme hem gidişi hem dönüşü kapsıyor | Her tahsilat payını kilitle. Bir yöndeki bekleyen iadeyi tekrar gönderme. Diğer ritin parasına dokunma. |
| EC-24 | Geç iptal incelemesi sürerken ikinci başvuru geliyor | Takvim bloklarını ilk bildirimde bırak. Yeni işin zarar azaltıcı etkisini incelemeye ekle. |
| EC-25 | Alternatif kabulü ve süre sonu aynı anda | Veritabanı saati ve tek kilit kullan. Tam sona erme anında kabul kapalıdır. |
| EC-26 | Başlangıç ve bitiş aynı şehirde, farklı adreslerde | Şehir adıyla reddetme. Ardışık adres kimliklerini karşılaştır. A → B → A duraklı rit ile ayrı dönüşü ayır. |
| EC-27 | Hazırlık süresi alternatif yanıt penceresini sıfırlıyor | Gönderme. Admin başka saat seçsin. Mevcut rezervasyona fiyat bindirme. |
| EC-28 | Teklif iki sekmede açıldı ve kullanıcı dil veya tema değiştirdi | Tercih değişimi teklifin süresini uzatmaz. İlk tüketimden sonra ikinci bir rezervasyon açılmaz. |
| EC-29 | Özel sayfaya e-posta tarayıcısı GET gönderiyor | Teklif kabul edilmez, iptal ve ödeme yapılmaz. Bağlantı tüketilmez. |
| EC-30 | Seyahat sırasında sonlandırma veya müşteri gelmedi | Standart geç iptali otomatik uygulama. Olayı saat ve gerekçesiyle manuel incelemeye yönlendir. |
| EC-31 | İade sonrası geri ödeme bildirimi veya ters ibraz | Özgün hareketi silme. Otomatik ikinci iadeyi durdur, finans incelemesi ve kayıt zinciri oluştur. |
| EC-32 | Tek araç bakıma alınıyor | Gelecek atamaları listele. Yeni atama veya müşteriye açık karar olmadan onaylı riti kaybetme. |
