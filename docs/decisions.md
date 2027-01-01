# EasyGo Vervoer · Karar kaydı

[Belge dizini](../easyGo.md) · [İş kuralları](business-rules.md) · [Sistem mimarisi](architecture.md)

Bu kayıt ürün kapsamını, iş kuralları belgesi hesaplama ve geçişleri yönetir. Tasarım verileri ve sağlayıcı örnekleri gerçek müşteri kaydı değildir.

## Karar özeti

| No | Karar | Uygulamaya etkisi |
|---|---|---|
| D01 | İlk hizmet Baarn ve Utrecht merkezli, Hollanda geneli | Tek araç ve şoförle başla, kapasiteyi veriyle artır. Boş yaklaşma ve dönüş maliyetlerini iç raporda tut. |
| D02 | Tek iş akışı, misafir ve isteğe bağlı hesap | İletişim bilgileri teklifi gördükten sonra. Yönetici saat ve fiyatı kesinleştirir. |
| D03 | Rit, durak ve rezervasyon ayrıdır | Çoklu ritler birlikte onaylanır. Gidiş, dönüş ve Schiphol için ayrı planlama ve kısmi iade mümkündür. |
| D04 | KDV dâhil €3/km, minimum €10, Baarn içi sabit €10 | Diğer sabit fiyatlar boş başlar. Süre ve ek ücretler pasif. Her tarife değişikliği sürümlenir. |
| D05 | Ücretsiz iptal 120 dakika, geç iptalde %15 ve dört ayrı tavan | Önceki tek €15 sınırı kaldırıldı. Admin yalnız yeni teklifleri etkileyecek şekilde her tavanı değiştirir. Zarar gösterilmeden kesinti yok. |
| D06 | Müşteri, yönetici ve ileride şoför panellerinde takvim | Kişisel takvim ile halka açık müsaitlik farklıdır. Yetkisiz müşteri bilgisi gösterilmez. |
| D07 | Google olmadan PDOK, popüler konumlar ve yerel OSRM | Harita veya sürüş yardımı yok. Adres arama ve yol mesafesi ayrı servislerdir. |
| D08 | Mollie ilk sürümde, nakit/POS seçeneği korunur | Randevu, ödeme, iade ve belge durumları bağımsızdır. |
| D09 | Resend, panel ve isteğe bağlı Web Push | Ücretli SMS, SMS izni ve SMS sağlayıcı bağımlılığı ilk sürüm dışında. |
| D10 | Web ve PWA, NL/EN/TR, açık/koyu/sistem | Site ve tüm panellerde aynı bileşenler. Tema, gece tarifesinden bağımsızdır. |
| D11 | [Resmî marka görseli](easyGo_Logo.png) | 512 × 512 PNG. Zemin #0B1020, mavi geçiş ve turuncu vurgular korunur. Amblem yeniden çizilmez. Küçük ikon ve baskı ayrı boyutlarda kontrol edilir. |
| D12 | Tek kod tabanı, web ve worker, PostgreSQL | Domain mevcut. Yerel akış hosting ve haricî anahtar gerektirmez. VM dağıtımı sonraki aşamadır. |

## İptal politikasının başlangıç değerleri

| Kabul edilmiş rit bedeli | Başlangıç tavanı | Admin alanı |
|---|---:|---|
| €0,00–99,99 | €15 | K1 |
| €100,00–199,99 | €20 | K2 |
| €200,00–499,99 | €30 | K3 |
| €500,00 ve üzeri | €50 | K4 |

Her satırdaki değer bir üst sınırdır. %15, seçilen satır ve net zararın en küçüğü uygulanabilecek azami tutardır. Admin daha düşük bir tutara veya tam iadeye karar verebilir. [BR-09 ve BR-10](business-rules.md) hesap sırası, sürümleme ve örnekleri tanımlar.

## Adres ve süre

- Paylaşılan ekran yalnız işlev referansıdır. Projeye ait bir görsel değildir. Açılışta alış noktası, varış, tarih, saat, kişi sayısı ve “Bereken ritprijs” eylemi yeterli. Durak, dönüş ve ek yolculuk isteğe bağlı açılır. Adres seçerken kişisel bilgi gerekmiyor.
- **Yol tarifi, şoför navigasyonu, harita açma düğmesi ve canlı konum takibi kapsam dışı.** Yalnız teklif ve planlama için karayolu mesafesi ve tahmini süre gerekir. Harita görseli, harita döşemesi ve Google anahtarı gerekmez.
- Seçilen adres kaynağı [PDOK Locatieserver](https://www.pdok.nl/pdok-locatieserver). Hollanda adresleri için ücretsiz öneri ve koordinat sorgusu. Mahalle, sokak, posta kodu ve kapı numarasını doğrula. Baarn İstasyonu ve Schiphol gibi sık kullanılan buluşma yerleri için adminin yönetebileceği doğrulanmış bir liste ekle. Her ticari işletmenin ismen bulunacağı sözü verilmez.
- Seçilen mesafe hesabı, [OpenStreetMap verileri](https://www.openstreetmap.org/copyright) ve kendi sunucumuzdaki [OSRM](https://project-osrm.org/). Hollanda yol ağını yerelde işle. [Route servisine](https://project-osrm.org/docs/v26.6.1/http) sırayla seçilmiş noktaları gönder. `steps=false` ve `overview=false` ile metre ve saniye al. Mesafeyi kuş uçuşu hesaplama. Süre canlı trafik garantisi taşımaz. Veri atfını göster, veri güncelleme ve lisans koşullarını takip et.
- Google sorgu faturası yok. Kendi sunucumuzun CPU, RAM, disk ve bakım maliyeti var. PDOK ücretsiz bir dış hizmet, sınırsız kapasite taahhüdü varsayma. Yazarken kısa gecikme, önceki isteği iptal, sunucu hız sınırı ve izleme uygula. Gerekirse Hollanda adres indeksini ayrıca kendi sunucumuza al. Her tuşta rota hesaplama. Sistem erişilemiyorsa manuel teklif akışına geç. Ücretli servise otomatik geçiş yapma.
- Hostingsiz aşamada örnek adresler ve kayıtlı test mesafeleriyle geliştir. Yerel Docker ile gerçek OSRM performansını ölç. VM kapasitesini bu ölçüme göre seç. Genel kullanıma açık demo rota sunucularına bağımlı olma.

## Üyelik ve dağıtım

- Misafir rezervasyonu korunur. İsteğe bağlı üyelik için müşteriyi doğrulanmış hesaba bağla. Sade “Ritlerim” ekranında yaklaşan ve geçmiş ritler, alternatif yanıtı, iptal, ödeme durumu ve faturalar bulunur. Eski kayıtları yalnız ad veya e-posta eşleşmesiyle hesaba açma.
- Web sitesi, yönetici paneli, müşteri profili ve e-postalar NL, EN, TR. Ana dil Hollandaca. Müşteri ve admin tercihleri bağımsız. Logonun oranı ve renkleri temalar arasında değişmez.
- HTTPS üzerinden kurulabilir web uygulaması (PWA). Profilde ve misafir menüsünde “Telefona ekle”. [Android Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en) destekliyorsa kurulum istemi, diğer durumlarda menü adımları. [iPhone Safari](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27) için Paylaş → Ana Ekrana Ekle → Web Uygulaması Olarak Aç. Cihazın onayını atlama. Hassas rezervasyon ve ödeme sayfalarını çevrimdışı önbelleğe alma.
- Google Play ve App Store sonraki aşama. “EasyGo Vervoer” adının mağaza ve marka uygunluğu teyit edilmedi. [Apple inceleme koşulları](https://developer.apple.com/app-store/review/guidelines/) dâhil yayın kuralları başvuru öncesinde değerlendirilecek. Mağaza onayı PWA için ön koşul değildir.

## Ekran ve operasyon kapsamı

- **Genel site** — Ana sayfada şirket, hizmet bölgesi, doğrulanmış filo bilgileri ve fiyat formu. Hakkımızda, iletişim, tarifeler, şikâyet, gizlilik, koşullar ve iptal sayfaları. [Kartvizit QR’ı](reserveren.svg) dil bağımsız `https://easygovervoer.nl/reserveren` adresine gider. [İki kartvizit taslağı](demo.html#kaarten) sağlanan logoyu kullanır. Baskı öncesinde iletişim bilgileri doğrulanır.
- **Başvuru** — Mesafe, süre ve KDV dâhil ücret gösterildikten sonra ad soyad, telefon, e-posta, ödeme tercihi ve şart kabulü alınır. Müşteri referans numarası, admin panel ve e-posta bildirimi alır. Admin onaylar, reddeder veya süreli alternatif önerir. Müşteri yeni saati ve varsa yeni fiyatı açıkça kabul eder. Ret ve süre aşımı geçici takvim bloklarını kaldırır. Birden çok rit için varsayılan, tamamını birlikte onaylamaktır.
- **Manuel rit ve planlama** — Telefonda alınan talebi admin oluşturabilir, fiyatı gerekçeli olarak değiştirebilir, takvimi kontrol edip mutabık kalınan riti onaylayabilir. Günlük, haftalık ve aylık takvim, araç ve şoför atamaları, önceki ve sonraki işlere erişim süreleri, kapalı günler ve saatler yönetilir. Müşteriye müsaitlik gösterimi başlangıçta kapalıdır.
- **Yönetim menüsü** — Özet, ritler, takvim, müşteriler, araçlar, şoförler, ödemeler, faturalar, raporlar, bildirimler, şablonlar, tarife simülasyonu, popüler konumlar, çalışma saatleri, dil, güvenlik ve işlem geçmişi. İlk roller Owner ve Admin. Planlayıcı, şoför ve muhasebe erişimi ileride görev bazında sınırlandırılır. Şoför ekranında atanmış işler, varış, başlatma, tamamlama ve tahsilat kaydı öngörülür.
- **Ödeme ve belge** — Onaydan önce ödeme istenmez. Online seçenlere özel bağlantı ve ödeme QR’ı e-postayla gönderilir. Mollie ödeme sayfasında etkin iDEAL/Wero ve kart yöntemleri sunulur. Sağlayıcıdan doğrulanmış ödeme veya araçta kaydedilen nakit/POS tahsilatı fatura işini tetikler. Tekrarlanan bildirim ikinci fatura üretmez. PDF fatura e-postayla gönderilir. Yolculuk sonunda ayrıca ritbewijs sunulur. [Bildirim ve kartvizit taslakları](iletisim.md) saklanır. SMS ileride değerlendirilebilir.
- **Önerilen planlama değerleri** — Saat seçimi 15 dakika, işler arası tampon 15 dakika, en erken başvuru için 2 saat ön bildirim, en ileri tarih 180 gün, teklif süresi 15 dakika ve alternatif yanıt süresi 30 dakika. Bunlar değiştirilebilir önerilerdir. Başvuru ön süresi ve ücretsiz iptal süresi ayrı ayarlardır.

İlk sürümde Owner ve Admin onayları ve tahsilatları yönetir. Sonraki şoför ekranları Figma'da gelecek aşama olarak etiketlenir. Misafir işlemleri için panel üyeliği zorunlu değildir. Yöneticiye açık hesap kaydı kapalıdır.

## Teknik seçimler

| Alan | Seçim |
|---|---|
| Web, panel ve formlar | Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, React Hook Form, Zod, next-intl, FullCalendar Standard |
| Veri ve güvenlik | PostgreSQL, Prisma, SQL kısıtları, Better Auth, yöneticide iki adımlı giriş ve sunucuda yetki kontrolü |
| Adres ve mesafe | PDOK ve PostgreSQL’de popüler konumlar, OpenStreetMap yol ağı üzerinde kendi OSRM servisimiz |
| Bildirim ve belgeler | React Email, Resend, yerelde Mailpit, Web Push ve VAPID, PDFKit, QRCode |
| Arka plan ve test | PostgreSQL outbox ve Node.js worker, Vitest, Playwright, test PostgreSQL’i ve sahte ödeme sağlayıcısı |
| Dağıtım | Şimdilik yerel Docker Compose. İleride Avrupa’da Ubuntu VM, Caddy, HTTPS, kalıcı depolama, erişim kısıtları, izleme, şifreli dış yedek ve geri yükleme testi |

## Açık konular

**Yayından önce açık kalanlar** — Baarn dışındaki sabit fiyatlar, kesin çalışma takvimi, araç kapasitesi ve gerçek işletme maliyetleri, iletişim bilgileri, servis hesapları, koşulların hukuki ve muhasebesel kontrolü.

KDV ve avans belgeleri, geç iptal metni, veri saklama planı, alan adı e-postası ve gerçek trafik hacmi üzerinden VM boyutu yayına geçişten önce değerlendirilir. Fiyatı tanımsız rotalara uydurma fiyat girilmez.
