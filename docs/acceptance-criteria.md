# EasyGo Vervoer · Kabul kriterleri

[Belge dizini](../easyGo.md) · [Hikâyeler](user-stories.md) · [İstisnalar](edge-cases.md)

Her AC aynı numaralı US ve EC ile birlikte değerlendirilir. Bu belge uygulanacak testlerin tarifidir. AC-21 gelecek aşamadır. Para testleri EUR sentle, tarih testleri sabitlenmiş saat ve Europe/Amsterdam bölgesiyle çalışır.

| Kimlik | Başlangıç | Eylem | Gözlenebilir sonuç |
|---|---|---|---|
| AC-01 | QR adresini açan bir misafir | Baarn ve bir popüler varış seçer | Form kişisel bilgi istemeden doğrulanmış iki nokta gösterir. Dil seçimi girdileri korur. |
| AC-02 | Sabit kural yok ve standart tarife aktifken | 20 km, 30 dakikalık gece yolculuğu hesaplanır | €60,00 brüt, döküm ve teklif süresi gösterilir. İkinci kez vergi eklenmez. |
| AC-03 | 2 km + 3 km duraklı gidiş ve ayrı 2 km dönüşte sabit fiyat yokken | Teklif alınır | İki rit €15 ve €10 olarak gösterilir. Toplam €25, tek başvuru ve iki ayrı zaman bloğu vardır. |
| AC-04 | Hedef 15 Ocak 00.20, sürüş 45 ve tampon 15 dakikayken | Teklif alınır | 14 Ocak 23.20 alış ve 15 Ocak 00.20 varış ayrı gösterilir. Uçuş alanı yoktur. |
| AC-05 | Süresi geçmemiş bir teklif varken | Aynı istek iki kez gönderilir | Tek PENDING referansı, tek alındı e-postası ve tek admin görevi oluşur. Tahsilat başlamaz. |
| AC-06 | İki ritli talep beklerken | Bir ritin aracı doluyken onay denenir | 409 ve çakışan rit gösterilir. Hiçbir rit kesinleşmez. Açık ret seçilirse ücret oluşmaz. |
| AC-07 | Aktif öneri ve geçici bloklar varken | Müşteri e-postayı açar ve kabul eder | Açılış karar vermez. POST yeni koşulları kesinleştirir, blok kalıcı olur ve tek onay gider. |
| AC-08 | Haftalık vardiyada bir güne istisna eklenirken | Gün, hafta, ay ve gündem arasında geçilir | Aynı tarih ve filtre korunur. İstisna diğer haftalara taşmaz. Onaylı iş varsa değişiklik engellenir. |
| AC-09 | Dolu saat 14.00 ve boş saat 16.00 iken | Müsaitlik gösterimi açılır ve kapatılır | Açıkken yalnız 16.00 sunulur. Kapalıyken 14.00 talep edilebilir, çakışma çözülmeden onaylanmaz. Kişisel takvim çalışır. |
| AC-10 | Önceki ve sonraki iş kayıtları varken | Bölge dışı manuel rit oluşturulur | Yaklaşma, yolcu ve sonraki işe sürüş ayrı görünür. Üsse fazladan dönüş yazılmaz. Özel fiyat için gerekçe ve mutabakat alınır. |
| AC-11 | V1 ile €60 kabul edilmişken | V2 kilometre bedeli €3,50 yapılır | Aynı standart 20 km yeni teklifte €70 olur. Eski tutar ve koşullar değişmez. |
| AC-12 | Baarn içi €10 etkin ve dış rotada fiyat boşken | Baarn içinde 5 km ve farklı bölgeye 5 km hesaplanır | İlki €10, ikincisi €15 çıkar. Tek yön kuralı ters yönde kullanılmaz. |
| AC-13 | Onaylı €60 online rit varken | Dönüş sayfası webhook öncesi açılır, sonra iki ödeme bildirimi gelir | İlk ekran beklemede kalır. Doğrulanan işlem bir tahsilat ve tek satış belgesi üretir. |
| AC-14 | Araçta ödenecek bir rit tamamlandığında | Başarılı POS tahsilatı kaydedilir | Online bağlantı yoktur. Tek belge ve gün sonu satırı oluşur. Ritbewijs tamamlanma anına bağlıdır. |
| AC-15 | Alış 14.00 ve süre 120 dakika iken | Dönüş iptali tam 12.00'de ulaşır | Sadece dönüş iptal olur, ücretsiz iade başlatılır. Gidiş ve tahsilat payı korunur. |
| AC-16 | Dört varsayılan kademe varken | Yalnız K2 €20'den €18'e değiştirilip yayımlanır | Yeni €170 teklif sınırı €18, eski €170 için €20 kalır. K1, K3, K4 değişmez. Kullanıcı ve değişim zamanı kaydedilir. |
| AC-17 | €500 ödenmiş ve kanıtlı net zarar €8 iken | €8,01 ve sonra €8 kesinti denenir | İlki reddedilir. İkincisinde €492 iade emri oluşur. Müşteri gerekçe ve itiraz yolunu görür. |
| AC-18 | İki müşteri aynı tarihte rit almışken | Bir üye gün, hafta, ay ve mobil gündemi açar | Yalnız kendi ritleri görünür. Başkasının belge ve rit uçları veri döndürmez. |
| AC-19 | NL, EN ve TR arayüzünde teklif açıkken | Açık, koyu ve sistem arasında geçilir | Adresler, ücret, saat ve form korunur. Kurulum seçeneği veya cihaz yönergesi görünür. Seçim yenilemede korunur. |
| AC-20 | Bir onay mesajı teslim edilemiyorken | Teslimat yeniden denenir | Rezervasyon korunur. Başarısız durum panelde görünür. Gönderim güncel olayı kullanır. |
| AC-21 | Şoför rolü daha sonraki sürümde açıkken | Şoför bir atamayı açar | Atanmış işe ait varış, başlatma ve bitirme eylemleri görünür. Başkasının işi ve tarife ayarları kapalıdır. |

## AC-15–17 · İptal sınırları için referans veri

Her satırda yolcu başlama öncesinde son 120 dakika içinde iptal etmiş, rit tamamen ödenmiş, zarar en az €100 ve admin izin verilen en yüksek kesintiyi seçmiştir. Tablodaki değerler senttir. Oran kesri yukarı yuvarlanmaz.

| Rit | Kademe | Tavan | %15 aşağı | Kesinti | İade |
|---:|---|---:|---:|---:|---:|
| 1000 | K1 | 1500 | 150 | 150 | 850 |
| 9999 | K1 | 1500 | 1499 | 1499 | 8500 |
| 10000 | K2 | 2000 | 1500 | 1500 | 8500 |
| 10001 | K2 | 2000 | 1500 | 1500 | 8501 |
| 17000 | K2 | 2000 | 2550 | 2000 | 15000 |
| 19999 | K2 | 2000 | 2999 | 2000 | 17999 |
| 20000 | K3 | 3000 | 3000 | 3000 | 17000 |
| 20001 | K3 | 3000 | 3000 | 3000 | 17001 |
| 49999 | K3 | 3000 | 7499 | 3000 | 46999 |
| 50000 | K4 | 5000 | 7500 | 5000 | 45000 |
| 50001 | K4 | 5000 | 7500 | 5000 | 45001 |

- AT-1 · Rit 50000, net zarar 800 → en fazla 800 kesinti, 49200 iade. Zarar yoksa 50000 iade. Net zarar 800 iken admin 300 seçerse 49700 iade.
- AT-2 · İki €90 ritte tek €180 ödenmiştir. Yalnız dönüş geç iptal edilirse zarar yeterliyken en çok €13,50 kesilir. Dönüş iadesi €76,50 ve gidiş payı €90 kalır.
- AT-3 · 14.00 alış için 11.59.59 ve 12.00.00 ücretsiz. 12.00.01 inceleme. Bekleyen talep ve işletme iptalinde kesinti her zaman sıfır.
- AT-4 · Yeni sürümde süre 90 dakika, oran %10, yalnız K4 €35. Yeni €500 için 14.00 alışta son ücretsiz an 12.30 ve üst sınır €35. Önceki sürümde 12.00 ve €50 korunur.
- AT-5 · K1–K4 ayrı ayrı sıfırlanabilir. Değişen satırda yeni teklifler için kesinti sıfırdır. Eksik satır, yüzde 101 veya negatif tutar 422 üretir.
- AT-6 · 20 km, 30 dakika için yalnız test tarifesinde €4 açılış, €3/km, €0,20/dk, gece ×1,20 ve hafta sonu ×1,10 açıldığında hafta sonu gece €84. Standart ayarlara dönünce €60.

## Yayın kontrolü

- Birim testlerinde formülleri, sınırları ve zaman geçişlerini çalıştır. Gerçek test PostgreSQL'inde eşzamanlı onay, alternatif ve iade testlerini tekrarla.
- Web ve müşteri/admin takvimlerinde 390 ve 1440 px, 3 dil ve 2 tema kombinasyonlarını doğrula. Klavye ile rezervasyon, takvim gezinme ve iptal tamamlanabilsin. Renk olmadan durumlar ayırt edilsin.
- Test sağlayıcılarıyla sipariş → onay → ödeme → belge → kısmi iade zincirini çalıştır. Kayıt sayısı, tutar ve özel dosya yetkisini kontrol et. Gizli bağlantı veya kişi bilgisi günlüklerde bulunmamalı.
- Temiz kurulum, migration, tip denetimi, lint, test, üretim derlemesi ve boş veritabanına yedek dönüşü kanıtlanmadan canlıya geçme.
