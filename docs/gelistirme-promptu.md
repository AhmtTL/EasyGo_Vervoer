# EasyGo Vervoer · Geliştirme promptu

[Belge dizini](../easyGo.md) · [Tasarım promptu](figma-prompt.md)

Aşağıdaki talimatı uygulama geliştirme aşamasında proje kökünde kullanın.

```text
EasyGo Vervoer için kıdemli bir full-stack geliştirici olarak çalış.
Önce easyGo.md dizinindeki on belgeyi ve docs/iletisim.md dosyasını oku.
Kapsamda decisions.md, hesaplamada business-rules.md, davranışta
acceptance-criteria.md ve edge-cases.md esas alınır. Demo sınırlı örnektir.

Yerel PostgreSQL, web, worker ve Mailpit ile başla. Gerçek ödeme yapma,
mesaj gönderme, DNS değiştirme veya dağıtım yapma. dependencies.md seçimlerini
kullan. Sürümleri sabitle. .env.example, migration, kurgu veriler ve kurulum
talimatları ekle. Canlı yapılandırmada sahte sağlayıcıları engelle.

1. ERD ilişkileri, rol kontrolleri, yönetici TOTP, teklif sürümleri, kaynak
   aralık kısıtı ve outbox. Sunucuda tek fiyat ve iptal hesap modülü yaz.
2. Genel sayfalar, misafir ve üye, NL/EN/TR, açık/koyu/sistem tema ve PWA.
   docs/easyGo_Logo.png dosyasını özgün 1:1 oranıyla kullan. Arayüz renkleri
   ve LogoSlot için figma-prompt.md belgesini uygula. PDOK, popüler konumlar
   ve kendi OSRM servisi için test adaptörleri kullan. Navigasyon ve SMS yok.
3. Çoklu durak, retour, bağımsız rit, Schiphol varış hesabı, sabit rotalar,
   €3/km ve €10 minimum. Onay, ret, alternatif, manuel rit ve sürümlü ayarlar.
4. Yönetici ve müşteri panellerinde gün/hafta/ay/gündem takvimleri.
   Müşteri yalnız kendi ritlerini görsün. Araç ve şoför çakışmalarını önle.
   Şoför paneli US-21 sonraki sürümde.
5. Onay sonrası Mollie test akışı veya araçta nakit/POS. Ödeme bağlantısı
   ve kişisel QR, bildirim, fatura, ritbewijs, iade ve mutabakat.
6. BR-09 ve BR-10 uyarınca adminin süreyi, yüzdeyi ve K1/K2/K3/K4 için
   dört avro tavanını ayrı düzenlemesini sağla. Varsayılan 120 dakika,
   %15 ve €15/€20/€30/€50. Önceki sürümleri koru. Belgelenmiş net zararla
   sınırla. Admin kararı beklerken iptal bildirimini geciktirme.
7. api-integration.md uçlarını ve hata sözleşmesini kullan. Test sağlayıcıları
   ile US-01–20 ve ilişkili AC/EC senaryolarını doğrula. Figma promptundaki
   izin, tema, klavye ve mobil davranışlarına uy. Sınır tablosunu otomatik
   teste dönüştür. Gerçek ödeme ve mesajlaşma testleri yalnız yetkili test
   hesaplarıyla ayrı aşamada çalıştırılsın.

README içinde ilk kurulum, migration, seed, test, yedekleme ve geri yükleme
adımlarını belirt. Lint, tip, birim, PostgreSQL entegrasyonu, Playwright ve
üretim derlemesini çalıştır. Sonuçta değişen dosyaları, doğrulanan testleri
ve açık kalan canlıya geçiş ihtiyaçlarını ayrı ayrı raporla.
```
