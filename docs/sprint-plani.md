# EasyGo Vervoer · Sprint planı

[Proje dizini](../easyGo.md) · [PNG dağılımı ve görsel kabul](figma-v2.md) · [Teknik uygulama](teknik-uygulama.md) · [Kullanıcılar](kullanicilar.md)

**Durum** — Plan hazır. Uygulama sprintleri henüz başlamadı. Sprint numaraları teslim sırasıdır. Kapasite ve hız ölçülmeden takvim taahhüdü verilmez. Her sprint öncekinin çalışan çıktısını genişletir. S00–S10 yerel geliştirme, S11 doğrulama, S12 yayın hazırlığıdır. SF sonraki sürümdür.

**Tek migration** — Bütün veri modeli S00'da tasarlanır ve tek başlangıç migration'ıyla doğrulanır. Finans, iletişim ve şoför tabloları da buna dahildir. Sonraki sprintler mevcut şemayı kullanır. Şema sapması olursa [tek migration süreci](teknik-uygulama.md) işletilir.

**Görsel hedef** — 14 etkin Figma PNG'sinin tamamı sprintlere atanır. Referans bulunan her ekran kendi dil, tema, genişlik ve durumuyla birebir karşılaştırılır. Aşağıdaki F kodları [PNG envanterindeki](figma-envanteri.csv) dosyalara karşılık gelir. F12, F12.1, F12.2, F20 ve F22 arayüzü olan tüm sprintlerde ortaktır. F21 akışları ilgili ekranlarla birlikte geliştirilir. Gelecek şoför ekranları SF'de teslim edilir.

## Teslim sırası ve kabul koşulları

### S00 · Yerel ortam ve bütün veri modeli

- [ ] Node.js LTS, TypeScript strict, Next.js, npm kilidi, Docker Compose, PostgreSQL, worker, Mailpit ve özel belge deposunu kur. Örnek ortam dosyası, test profili ve komutları README'ye yaz. Dış ağ, gerçek kişiler ve canlı anahtarlar olmadan çalıştır.
- [ ] ERD, Better Auth, kullanıcı/şoför ayrımı, takvim kısıtları, mali kayıt ve bildirim ihtiyaçlarını birlikte modelle. Tek başlangıç SQL'i, tekrar çalışabilir seed ve test verisi üret.
- [ ] **Çıkış** — İki boş veritabanı aynı şemaya ulaşır. Tekrar deploy bekleyen değişiklik bulmaz. Seed yinelenince kayıtlar çoğalmaz. Çakışan aktif blok reddedilir. Web ve worker durum kontrolü ile Mailpit denemesi geçer.
- **Kaynak** — F22, [ERD](erd.md), [bağımlılıklar](dependencies.md), [teknik kabul listesi](teknik-uygulama.md).

### S01 · Tema, dil ve ortak bileşenler

- [ ] F12, F12.1, F12.2 ve resmî logoyu kullan. Tasarım değişkenleri, Inter, grid, form, buton, tablo, tarih, saat, takvim, diyalog, bildirim, durum ve navigasyon bileşenlerini oluştur.
- [ ] NL varsayılan, EN ve TR sözlükleri, açık/koyu/sistem tercihi, Amsterdam zaman dilimi ve EUR biçimlerini merkezîleştir. F20 yükleniyor, boş, hata ve tekrar deneme durumlarını ekle.
- [ ] **Çıkış** — Bileşen örnekleri iki temada ve üç dilde test edilir. Form odağı, tuş sırası ve dar ekran taşmaları kontrol edilir. İlk Playwright görsel karşılaştırma raporu üretilir.

### S02 · Kimlik, Kullanıcılar ve kaynaklar

- [ ] F15 Settings, Users and roles, Security, Drivers, Vehicles, Customers, Audit log ve No permission ekranlarını uygula. F14 hesap erişimi ve F18 davet e-postası için aynı kimlik servislerini kullan.
- [ ] [Kullanıcılar menüsünü](kullanicilar.md), Owner davetini, TOTP, oturum denetimi ve hesap gerektirmeyen şoför kaydını tamamla. Araç kapasitesi, bakım ve mevcut atama kontrolünü ekle.
- [ ] **Çıkış** — Yeni şoför listede ve planlama kaynağında tek kez görünür. Admin hesap yetkisi veremez. Yetkisiz API isteği reddedilir. Kapanan tek araçtaki ileri tarihli işler korunur.
- **Testler** — KU-01–08, EC-32. Atamalı senaryoları S06'da tekrarla.

### S03 · Fiyat motoru ve yönetim ayarları

- [ ] F16 tarifeler, simülasyon, sürümler, sabit rotalar, maliyetler, iptal ayarları ve F15 bölgeler/popüler yerleri bağla. Aktif ve taslak sürümleri ayır. Sürüm yayını yetkisini kontrol et.
- [ ] Ortak fiyat ve iptal hesaplarını BR-02, BR-03, BR-06, BR-09 ve BR-10'a göre yaz. Varsayılan €3/km, €10 minimum ve ayrı Baarn içi €10. Diğer dokuz sabit rota boş. Ekler kapalı. Aktif katsayılardan en yükseği uygulanır.
- [ ] **Çıkış** — 20 km €60 brüt, AT-6 örneği €84. K2 €20'den €18'e geçince eski teklif korunur. Dört bağımsız tavan, oran ve süre doğrulanır. Maliyet eksikse kârlılık bilinmiyor gösterilir.
- **Testler** — US/AC-02, 11, 12, 16 · EC-10–12, 16 · AT-4–6.

### S04 · Genel site, adres ve rota

- [ ] F12.3 ana sayfa, menü, alt bölüm, kurumsal ve hukuki sayfalar, iletişim formu, F13 rota başlangıcı, F19 kartvizit girişini uygula. `/reserveren` dil bağımsız doğrudan formu açar. Demo bağlantılarını taşıma.
- [ ] Adres önerisi ve yol hesaplayıcısını ayrı adaptörlerle kur. Yerelde kurgu adres ve yol verisi kullan. PDOK ve kendi OSRM bağlantıları test profiline hazırlanır. Harita, navigasyon ve GPS yok.
- [ ] **Çıkış** — QR ile form açılır. Girişler ve sıralı duraklar sayfa geçişinde korunur. Rota bulunamazsa fiyat üretmeden manuel teklif yolu gösterilir. İletişim mesajı yerelde teslim edilir.
- **Testler** — US/AC-01 · EC-01, 02, 12, 26 · F21 Flow 01 başlangıcı.

### S05 · Misafir rezervasyonu ve teklif

- [ ] F13 rota → fiyat → iletişim ve ödeme tercihi → kontrol → talep alındı. Çoklu rit, ara durak, dönüş, Schiphol, teklif yenileme, vazgeçme, misafir bağlantısı ve F18 alındı bildirimini uçtan uca çalıştır.
- [ ] Tutarı sunucuda hesapla. Başvuruda teklif satırlarını, iletişim bilgisini ve kabulü sabitle. Tek başvuru, tek bildirim olayı ve tek admin görevi üret. Bekleyen talep ödeme veya kapasite tahsisi oluşturmaz.
- [ ] **Çıkış** — Duraklı gidiş €15 ve dönüş €10, toplam €25. Schiphol için 00.20 varış önceki gün 23.20 alış verir. Aynı teklif iki sekmede tekrar tüketilemez. Dil veya tema değişimi teklif süresini uzatmaz.
- **Testler** — US/AC-02–05 · EC-03–05, 22, 26, 28, 29 · F21 Flow 01, 01b, 07, 09.

### S06 · Admin operasyonu, karar ve takvim

- [ ] F15 talepler, manuel rit, takvim, vardiya, gün istisnası, blok, araç, şoför ve müsaitlik anahtarını bağla. F13 alternatif karşılaştırması, kabul, ret ve süre sonu ile F18 karar bildirimlerini tamamla.
- [ ] Aynı hizmet manuel ve web taleplerini denetler. Önceki/sonraki boş sürüş, tampon ve kapasiteyi birlikte kontrol et. Çoklu ritlerin tamamını tek işlemle onayla. Alternatifte süreli blok bırak, ret veya süre sonunda kaldır.
- [ ] **Çıkış** — İki admin son aracı aynı anda onaylayamaz. Çakışmada hiçbir rit kısmen kesinleşmez. Açık/kapalı müsaitlik, manuel özel fiyat gerekçesi, kabul kaydı ve tarih/filtre korunumu çalışır.
- **Testler** — US/AC-06–10 · EC-06–10, 25, 27, 29, 32 · F21 Flow 02, 04, 08.

### S07 · Ödeme, fatura ve yolculuk belgeleri

- [ ] F16 ödeme, kontrol, nakit/POS, gün sonu ve PDF ekranları ile F14 belge erişimi ve F18 ödeme e-postalarını bağla. Sahte sağlayıcıyla onay sonrası özel bağlantı ve ödeme QR'ı üret.
- [ ] Tarayıcı dönüşünde doğrulama bekle. Sağlayıcı sonucunu doğrula, tahsilatı ritlere dağıt. Gecikmiş veya beklenmeyen ödemeyi incelemeye taşı. Tamamlanan rit için ayrı ritbewijs üret.
- [ ] **Çıkış** — Çift bildirim tek tahsilat ve tek satış belgesi üretir. Başarısız ödeme rezervasyonu bozmaz. Araç içi ödemeye online link gitmez. Başarısız POS kaydı ödendi sayılmaz.
- **Testler** — US/AC-13, 14 · EC-13, 14, 20, 23, 29 · F21 Flow 01, 01b, 04.

### S08 · İptal, kısmi iade ve mutabakat

- [ ] F13, F14, F16, F18 üzerinden tek yön iptali, mali inceleme, zarar kanıtı, itiraz, düzeltme belgesi ve iade bildirimini tamamla. F15'te kapasiteyi iptal alındığında bırak.
- [ ] **Çıkış** — 14.00 alış için 12.00 ücretsiz, 12.00.01 incelemedir. €500 ve €8 net zararda €8,01 reddedilir, €8 kesintiyle €492 iade edilir. İki €90 ritin yalnız dönüşünde en çok €13,50 kesilir. Bekleyen iade yinelenmez. Gelmeme ayrı incelemeye gider.
- **Testler** — US/AC-15–17 · EC-15–17, 23, 24, 30, 31 · AT-1–5 ve tüm sent sınırları · F21 Flow 03, 05, 06.

### S09 · Müşteri paneli ve mobil PWA

- [ ] F14 profil, geçmiş, gündem/gün/hafta/ay, belge indirme, bildirim ve alternatif yanıtlarını tamamla. F17 kurulum, izin reddi, güncelleme ve çevrimdışı durumlarını ekle. Şoför panelini açma.
- [ ] **Çıkış** — Aynı gün iki kullanıcı yalnız kendi ritlerini ve belgelerini açabilir. Misafir kaydı sahiplik doğrulanmadan bağlanmaz. Dil, tema ve kurulum akışı formu korur. Özel veriler çevrimdışı önbelleğe girmez.
- **Testler** — US/AC-18, 19 · EC-18, 19, 28 · F21 Flow 07, 10.

### S10 · Bildirimler, raporlar ve baskı hazırlığı

- [ ] F15 bildirim geçmişi ve raporlar, F18 şablonları, F19 iki kartvizit, F20 teslimat hataları. Önceki sprintlerin e-postalarını üç dilde ve iki temada kontrol et. İzinli Web Push ve e-posta geri dönüş yolunu dene. SMS yok.
- [ ] **Çıkış** — Eski ödeme hatırlatması atlanır ve nedeni görünür. Teslimat hatası rezervasyonu değiştirmez. Güncel olayı tekrar gönderme çalışır. Kartvizit QR'ı kişisel ödeme adresinden ayrıdır. Doğrulanmamış bilgilerle baskı yapılmaz.
- **Testler** — US/AC-20 · EC-19, 20, 29 · F21 Flow 11, 12.

### S11 · Birleşik kabul ve test ortamı

- [ ] F20 hata örneklerini, F21 Flow 01, 01b ve 02–12'yi, F22 kontrol matrisini gerçek uygulama testlerine bağla. Tüm ekranlarda rol, veri, dil, tema ve görsel karşılaştırma sonuçlarını raporla.
- [ ] **Yerel çıkış** — AC-01–20, EC-01–20 ve EC-22–32, AT-1–6, KU-01–08 geçer. Gerçek PostgreSQL yarış testleri, tip, lint, üretim derlemesi, özel belge erişimi, yedekten dönüş ve tek migration doğrulaması başarılıdır.
- [ ] **Haricî doğrulama** — Ayrı test ortamında PDOK, OSRM, Mollie test webhook'u, e-posta istemcileri, Android ve iPhone doğrulanır. Erişim yoksa bekliyor kaydet. Yerel sonuçları haricî başarı sayma.

### S12 · Yayın hazırlığı

- [ ] F18, F19 ve F22 üzerinden gerçek iletişim, şirket, fiyat, koşullar, muhasebe, saklama ve izin bilgilerini doğrula. Alan adı, HTTPS, gönderici doğrulaması, izleme, özel depolama ve geri yükleme provasını tamamla.
- [ ] **Çıkış** — Test sağlayıcıları canlı profilde engellenir. Şema ve yayın paketi sabitlenir. Uygun ortamda uçtan uca deneme ve geri dönüş planı kayıtlıdır. Kalıcı QR hedefi ve baskı örneği doğrulanır. Yayın ve baskı ayrı kararlardır.

### SF · Gelecek şoför paneli

- [ ] F17 atanmış işler, takvim, varış, başlatma, bitirme ve yetkili tahsilat. F20 atama değişikliği ve yetki kaybı. S02'de tanımlanan şoför kaydını kullan.
- [ ] **Çıkış** — US/AC-21 ve EC-21 geçer. Başka atama açılamaz ve eski oturum değişen görevde işlem yapamaz. Navigasyon yok.

## Her sprintin kapanışı

Uygulanan iş, sahip sprint, PNG ve çerçeve adı, geçen testler, görsel farklar ve açık riskler birlikte kaydedilir. İlgili testler geçmeden ve açık farklar çözülmeden sprint tamamlanmış sayılmaz. Eksik görseli veya haricî bağımlılığı sadece ilgili teslimde beklet. Başka bir sprintin ekranını geçici kopyayla kurma.
