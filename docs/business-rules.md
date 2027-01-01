# EasyGo Vervoer · İş kuralları

[Belge dizini](../easyGo.md) · [Kararlar](decisions.md) · [Kabul kriterleri](acceptance-criteria.md)

Bu belge ürünün hesap ve durum kurallarını tanımlar. Rit, bir alış saati olan bağımsız yolculuktur. Rezervasyon bir veya daha çok rit içerir. Durak, rit içindeki bir noktadır.

## BR-01 · Hizmet ve yolcu bilgileri

Baarn ve Utrecht merkezli, Hollanda genelinde önceden rezervasyon. Başlangıçta tek araç. Sonradan araç ve şoför eklenebilir. Fiyatlar KDV dâhildir. Vergiyi toplamın üzerine yeniden ekleme.

Adres ve popüler konum seçimi, gün, yerel saat ve kişi sayısı ile teklif alınır. Aynı ardışık noktaları, kapasite aşımını, geçmişi ve ülke dışını reddet. Telefonu uluslararası biçimde doğrula. Ad, e-posta ve telefon fiyat görüldükten sonra alınır. Telefon yolculuk koordinasyonu içindir. Müşteri bir hesap açmadan da şartları ve fiyatı kabul edebilir.

## BR-02 · Tarife ve sürümler

| Yönetici ayarı | İlk değer |
|---|---|
| Kilometre | €3,00 |
| Bağımsız rit başına minimum | €10,00 |
| Baarn içi sabit fiyat | €10,00, minimumdan ayrı ayar |
| Açılış, dakika, ara durak ve bekleme bedeli | Kapalı, €0 |
| Gece, hafta sonu, Hollanda resmî tatilleri | Kapalı, her biri ×1,00 |
| Bölge dışı ek ücret, boş sürüşü müşteriye yansıtma, dönüş indirimi | Kapalı |

Admin kalemleri bağımsız açıp kapatabilir. Pasif ücret sıfır, pasif katsayı bir kabul edilir. Gecenin örnek aralığı [22.00, 06.00), hafta sonu cumartesi ve pazar. Resmî tatiller yönetilebilir NL tarih listesinde tutulur. Tarifenin etkin sürümü planlanan alış anına göre teklif hazırlanırken seçilir. Tüm parasal alanlar EUR sentidir. Ara işlemlerde ondalık hassasiyet korunur. Vergi dâhil €60 için örnek %9 oranında net €55,05 ve vergi €4,95. Hizmet kapsamı ve oran canlıdan önce doğrulanır.

## BR-03 · Sabit fiyat ve hesap sırası

| Kalkış | Varış | İlk durum |
|---|---|---|
| Baarn | Baarn | €10,00 |
| Baarn | Eemnes | Fiyat girilene kadar standart hesap |
| Baarn | Soest | Fiyat girilene kadar standart hesap |
| Baarn | Bilthoven | Fiyat girilene kadar standart hesap |
| Baarn | Hilversum | Fiyat girilene kadar standart hesap |
| Baarn | Utrecht | Fiyat girilene kadar standart hesap |
| Baarn | Amsterdam | Fiyat girilene kadar standart hesap |
| Baarn | Amersfoort | Fiyat girilene kadar standart hesap |
| Baarn | Leusden | Fiyat girilene kadar standart hesap |
| Baarn | Schiphol | Fiyat girilene kadar standart hesap |

Sabit fiyat kuralında doğrulanmış yerleşim veya bölge kimlikleri, kalkış ve varış, tek veya çift yön, araç sınıfı, geçerlilik aralığı ve etkinlik bilgisi olsun. Boş fiyat ücretsiz rit anlamına gelmez. Ters yön ancak etkinleştirilmişse aynı fiyatı alır. Baarn içi örneğinde başlangıç ve bitiş farklı adreslerdir.

**Hesap sırası**

1. Uygun, etkin ve fiyatı tanımlı sabit güzergâhı kontrol et. Varsa müşteriye o toplamı sun. Tekrar kilometre, minimum, katsayı veya başka ek ücret bindirme. Ara duraklar kural kapsamı dışındaysa standart hesabı kullan.
2. Diğer ritlerde `taban = açılış + metre × km_bedeli / 1000 + saniye × dakika_bedeli / 60`. `katsayı = max(1, geçerli ve aktif katsayılar)`. `brüt = max(minimum, taban × katsayı + önceden gösterilen ekler)`. Ekler yalnız etkinse ara durak, kararlaştırılmış bekleme ve bölge ücretini içerir. Hassas hesapla ve en son sente yuvarla.
3. Başlangıçta standart fiyat `max(€10, km × €3)`. Örneğin 2 km €10, 5 km €15. €10 bir taban tutardır. Daha uzun bir sabit güzergâhtan kısa olan her mesafeyi otomatik olarak €10'a sabitleme. Baarn içi sabit kural etkinse farklı adresler arasındaki 5 km de €10 olur.
4. Ara duraklı tek ritte bir minimum uygula. Retour veya ayrı ritlerde her yönü kendi zamanına, mesafesine ve kuralına göre hesapla. İleride dönüş indirimi açılırsa etkilenen her ritin nihai payını teklif anında kaydet. Tek toplam ve ayrı rit dökümü göster.
5. Tarife ve iptal koşullarını sürümle. Teklif, tutarlar, vergi, süre ve müşteri kabulünün anlık kaydını sakla. Sonraki değişiklikler mevcut rezervasyonlara işlemez. Admin saat veya tutar değişikliği önerirse müşterinin yeniden kabulünü al.

Aynı kapsam ve geçerlilikte çakışan sabit kayıtları yayımlama. Manuel özel fiyat gerekçesi saklanır ve müşteriye onaylatılır. Minimumdan düşük özel fiyat ayrıca yetki gerektirir. Aktif dönüş indirimi varsa standart dönüş bedeline uygula ve minimumu koru. Sabit fiyata ilave indirim uygulama. Brüt rit tutarını en son yarım yukarı sente yuvarla. Teklif toplamı bu tutarların toplamıdır. Zaman bedeli için tahmini sürüş ve önceden kararlaştırılmış ek bekleme süresini iki kez sayma.

## BR-04 · Çoklu rit ve havalimanı

- Tek yön, sıralı ara durak, dönüş ve bağımsız birden çok rit hem müşteri hem yönetici tarafından oluşturulabilir. Bir rezervasyonun birden çok riti, her ritin kendi saati, durakları, aracı, şoförü, fiyatı, durumu ve iptal kaydı vardır. İki yön için tek ödeme yapılabilir.
- **Schiphol'a gidiş** için “Hoe laat wilt u op Schiphol zijn?” sorusuyla istenen varış tarihini ve saatini al. Önerilen alış = hedef varış − tahmini sürüş − ayarlanabilir trafik payı. Gün değişimini ve Amsterdam saat dilimini dikkate al. Müşteriye alış ve hedef varış zamanını birlikte göster. Schiphol'dan alışta buluşma saati ve noktasını sor. Uçuş numarası, terminal veya uçuş takibi yok.
- Dönüş için ters noktaları öner, farklı tarih ve adreslere izin ver. Her yön ayrı bloklanır. İki rit arasındaki tüm süreyi otomatik rezerve etme. Aynı anda tek müşterinin çakışan gidiş ve dönüş saatlerini reddet.
- Saatler Europe/Amsterdam bölgesinde gösterilir ve mutlak zaman olarak saklanır. Var olmayan yerel saati reddet. Çift yaşanan saatte UTC farkı seçtir. Ön süreleri gerçek geçen dakikalarla hesapla.

## BR-05 · Kapasite ve takvim

- Admin tüm talepleri, manuel rit girişini, tarife ve bölgeleri, takvim ve kapasiteyi, ödemeleri, faturaları, iadeleri ve bildirimleri yönetir. Gün bazlı istisnalar, vardiyalar ve saat blokları düzenlenebilir. Müşteriye müsait saatleri gösterme seçeneği açılıp kapatılabilir. İki modda da admin onayı ve çakışma kontrolü gerekir.
- **Önerilen planlama değerleri** — Saat seçimi 15 dakika, işler arası tampon 15 dakika, en erken başvuru için 2 saat ön bildirim, en ileri tarih 180 gün, teklif süresi 15 dakika ve alternatif yanıt süresi 30 dakika. Bunlar değiştirilebilir önerilerdir. Başvuru ön süresi ve ücretsiz iptal süresi ayrı ayarlardır.
- Haftalık vardiya temel alınır. Tek güne ait çalışma aralığı haftalık kuralın yerini alır. Kapalı bloklar, mevcut atamalar ve süresi dolmamış alternatifler her ikisinden düşülür. İstisna eklemek onaylı riti sessizce iptal etmez.
- Tampon her işten sonra bir kez uygulanır. Ardışık işler arasında önceki tahmini bitiş + tampon + boş sürüş ≤ yeni alış olmalıdır. Önceki ve sonraki komşuyu kontrol et. Vardiya, koltuk, araç ve şoför uygunluğu her yazımda sunucuda tekrar doğrulanır.
- Müşteriye boş saat göstergesi kapalı başlar. Açıldığında yalnız uygun başlangıçlar görünür. Kapalıyken istenen saat talep edilebilir, yönetici çakışma çözülmeden onay veremez. İki modda da çalışma kuralları ve admin onayı geçerlidir.
- Yönetici takvimi tüm işleri, kaynak ve blokları, müşteri takvimi kendi ritlerini gösterir. İleride şoför takvimi yalnız kendisine atanan işleri gösterir. Hepsinde gün, hafta, ay, mobil gündem ve “Bugün” eylemi bulunur. Müşterinin kişisel takvimi, herkese açık müsaitlik anahtarından bağımsızdır.

## BR-06 · Boş kilometre ve operasyon

Yönetici teklif incelerken önceki işin bitişinden veya araç üssünden alışa boş sürüşü, yolculuğu ve sonraki işe veya üsse boş dönüşü ayrı görür. Sonraki iş varsa ayrıca üsse dönüş varsayma. İki ardışık iş arasındaki aynı boş kilometreyi iki kez sayma.

`İç maliyet tahmini = toplam araç km × işletme km maliyeti + toplam çalışma süresi × saatlik maliyet + doğrudan giderler`. Birimler uyumlu olmalı ve aynı gideri iki kez içermemeli. Maliyet değerlerini işletme girer. Müşterinin €3 tarifesini aracın maliyeti sayma. Bölge dışı veya maliyeti yüksek işleri admin incelemesine işaretle. Sonradan müşteri fiyatını sessizce artırma.

## BR-07 · Talep, karar ve alternatif

Teklif sona ermeden yalnız bir kez tüketilir. Aynı gönderimin tekrarı mevcut kaydı döndürür. Müşterinin girdiği tutara güvenme. Ücret, tarih, duraklar ve koşullar sunucuda kilitlenir. Talep araç ayırmaz. Yönetici telefonla aldığı riti müşterinin mutabakatını kaydederek aynı kontrollerden geçirir.

| Önce | Olay | Sonuç |
|---|---|---|
| Yeni | Geçerli teklif kabulü | PENDING, müşteriye alındı, admine görev |
| PENDING | Onay | Tüm ritler için kapasite bulunduysa tek işlemde CONFIRMED |
| PENDING | Ret | REJECTED, ücret yok |
| PENDING | Alternatif | ALTERNATIVE_PROPOSED, tüm önerilen ritlere süreli blok |
| ALTERNATIVE_PROPOSED | Geçerli kabul | Blokları kalıcılaştır, yeni teklif ile CONFIRMED |
| ALTERNATIVE_PROPOSED | Ret veya süre sonu | DECLINED veya EXPIRED, blokları serbest bırak |
| Bekleyen veya alternatif | Müşteri geri çekti | CANCELLED, ücret yok |

Yeni öneri eski anahtarı geçersiz kılar. Eski/yeni saatler, tutarlar, iptal koşulları ve son yanıt zamanı birlikte gösterilir. Müşteri açıkça onay vermeden hiçbir değişiklik kesinleşmez. Alternatif sonu, standart öneri süresi ile son kabul zamanından erken olanıdır. Geçerli yanıt aralığı kalmamışsa öneri gönderilmez.

Kesinleşen ritler CONFIRMED → IN_PROGRESS → COMPLETED ilerler. Başlamadan iptal edilen rit CANCELLED olur. Tümü iptalse rezervasyon CANCELLED, tümü sonuçlanmış ve en az biri tamamlanmışsa COMPLETED olur. Diğer kesin rezervasyonlar CONFIRMED kalır ve kısmi iptal ayrıca gösterilir. Tahsilat ayrı takip edilir.

## BR-08 · Ödeme ve belge

- **Ödeme ve belge** — Onaydan önce ödeme istenmez. Online seçenlere özel bağlantı ve ödeme QR’ı e-postayla gönderilir. Mollie ödeme sayfasında etkin iDEAL/Wero ve kart yöntemleri sunulur. Sağlayıcıdan doğrulanmış ödeme veya araçta kaydedilen nakit/POS tahsilatı fatura işini tetikler. Tekrarlanan bildirim ikinci fatura üretmez. PDF fatura e-postayla gönderilir. Yolculuk sonunda ayrıca ritbewijs sunulur. [Bildirim ve kartvizit taslakları](iletisim.md) saklanır. SMS ileride değerlendirilebilir.

Talep veya alternatif aşamasında NOT_DUE. Onaydan sonra AWAITING_ONLINE veya DUE_IN_VEHICLE. Online ödeme açık ritlerin toplamını kapsar, tahsilat tutarı ritlere dağıtılır. Nakit ve POS her ritin sonunda ayrı kaydedilebilir. Her tahsilat için tek satış belgesi, her biten rit için tek yolculuk belgesi üret. Tümü tahsil edilmişse PAID. Başarısız bir deneme randevuyu bozmaz. Geç ödeme, uyumsuz tutar ve ikinci gerçek tahsilat manuel incelemeye düşer. Kart bilgisi tutulmaz.

## BR-09 · Ücretsiz iptal ve kademeler

**Admin → Ayarlar → İptal ve iade** ekranında ücretsiz süre (120 dakika), azami oran (%15), kesintinin etkinliği ve aşağıdaki **dört avro tavanı ayrı ayrı değiştirilebilir**. Ortak bir avro alanı kullanılmaz. Aralık sınırları ilk sürümde sabittir.

| Kabul edilmiş rit bedeli | Başlangıç tavanı | Admin alanı |
|---|---:|---|
| €0,00–99,99 | €15 | K1 |
| €100,00–199,99 | €20 | K2 |
| €200,00–499,99 | €30 | K3 |
| €500,00 ve üzeri | €50 | K4 |

Aralıklar sent cinsinden [0,10000), [10000,20000), [20000,50000), [50000,∞). Kademeyi indirim sonrası, KDV dâhil, kabul edilmiş **tek rit** bedeli belirler. Kademe artan dilim vergisi gibi toplanmaz. Bağımsız gidiş ve dönüş ayrı incelenir. Test örneği olarak iki €90 rit birlikte €180 ödense bile her biri K1'dir.

Süre negatif olamaz. Oran 0–100 arasında ve en fazla iki ondalık basamaklıdır. Her tavan sıfır veya pozitif tam sent olmalıdır. Sıfır o kademede kesintiyi kapatır. Aralık eksik, çakışan veya yinelenmişse yayımlama. Üst kademenin tavanı daha düşükse farkı önizlemede belirt. İptal kesintisi hiçbir durumda admin onayı olmadan uygulanmaz.

Değişiklik için taslak → simülasyon → yetkili yayın akışı kullanılır. Eski sürüm silinmez. Teklif oluşturulurken kural sürümü, seçili kademe, oran, avro tavanı, süre, son ücretsiz an ve hesaplanan üst sınır dondurulur. Admin ayarı yalnız yeni teklifleri etkiler. Önceden kabul edilmiş ritler ve geçerli teklifler korunur.

| Durum | İşlem |
|---|---|
| Henüz onaylanmamış talep | Geri çekme, ücret yok |
| Alışa kayıtlı süre kadar veya daha fazla kaldı (varsayılan ≥ 2 saat) | Otomatik iptal, varsa ilgili ritin tahsilatını tamamen iade et |
| Alışa kayıtlı süreden az kaldı (varsayılan < 2 saat), rit henüz başlamadı | İptali alındığı anda kaydet, yolcuyu ve atanan şoförü bilgilendir, takvimi serbest bırak. Ücret değerlendirmesini yöneticiye gönder. |
| Admin ücretsiz iptali onayladı | Kesinti yok, ödenmiş tutarın tam iadesi |
| Admin ücretsiz iptali kabul etmedi | Gerekçeyi ve belgelenebilir net zararı kaydet. Onaylı ve önceden açıklanmış bir politika varsa en fazla aşağıdaki tutarı değerlendir. |
| Admin yanıt vermedi veya zarar gösterilemiyor | Otomatik kesinti yok. İncelemeyi gecikme uyarısıyla takip et. Zarar yoksa tam iade. |
| İşletme iptal etti | Müşteriye kesinti yok, ilgili rit için tam iade |

## BR-10 · Kesinti ve iade hesabı

```text
oran_sınırı_sent = aşağı_yuvarla(rit_bedeli_sent × oran_baz_puan / 10000)
teklif_sınırı_sent = min(oran_sınırı_sent, seçili_kademe_tavanı_sent)
karar_sınırı_sent = min(teklif_sınırı_sent, max(0, belgelenebilir_net_zarar_sent))
0 ≤ admin_kesintisi_sent ≤ karar_sınırı_sent
iade_hedefi_sent = max(0, ilgili_rite_dağıtılmış_tahsilat_sent − admin_kesintisi_sent)
yeni_iade_sent = max(0, iade_hedefi_sent − önceki_başarılı_ve_bekleyen_iadeler_sent)
```

%15 = 1500 baz puan. Oran tavanını aşağı yuvarlama ürün tercihidir. €99,99 için €14,99 ile yüzde sınırı aşılmaz. Kesinti kapalıysa veya iptal ücretsizse karar sıfırdır. Zarar belgelenemiyorsa tam iade yapılır. Gerekçe, hesap dökümü ve itiraz kanalı müşteriye iletilir. İptal bildirimi ve mali karar ayrıdır.

Admin sıfır ile bu tutar arasında karar verir. Tasarruf edilen giderleri ve yerine alınan işin etkisini zarardan düş. €10 minimum rit ücretini iptal bedeli olarak kullanma. Tavanı her bağımsız rit için değerlendir. Bir ritin ara durakları ayrı kesinti doğurmaz.

| Ödenmiş rit | Kademe | Net zarar | Azami kesinti | Bu tutarda iade |
|---|---|---:|---:|---:|
| €50 | K1 | €20 | €7,50 | €42,50 |
| €170 | K2 | €40 | €20 | €150 |
| €300 | K3 | €45 | €30 | €270 |
| €500 | K4 | €65 | €50 | €450 |
| €500 | K4 | €8 | €8 | €492 |

Admin kesinti gerekçesini kaydeder. Sistem tavanı aşan tutarı engeller. Müşteriye hesap dökümü ve itiraz kanalı iletilir. Örneğin saat 14.00 alışında 12.00’de ulaşan iptal ücretsizdir. 12.01’de ulaşan iptal incelemeye gider. Adminin bildirimi açtığı an dikkate alınmaz.

Alınmış ödemenin üzerinde iade yapılamaz. Araçta ödeme seçildiyse otomatik kart çekimi yapılmaz. Aynı iptal veya iade bildirimi iki kez mali işlem üretmemeli. Gidiş tamamlandıysa yalnız iptal edilen dönüşü değerlendir. Gelmeme ve başlamış yolculuğun sonlandırılması için bu kuralı otomatik uygulama.

İptalle açık ödeme bağlantısını geçersiz kıl, kalan ritlere gerekiyorsa yeni tutarla bağlantı üret. Ödenmemiş kesinti ayrı alacak değerlendirmesidir. İadede durum REFUND_PENDING, doğrulamada REFUNDED veya PARTIALLY_REFUNDED, hata durumunda inceleme olur. Mevcut satış belgesini değiştirme. Gerekli düzeltme belgesini özgün belgeyle ilişkilendir.

**Dayanaklar** — [Hollanda BW 8:1165](https://concordans.nl/wetten/BWBR0005034/artikel/8%3A1165) yolcu taşıma sözleşmesinin sona erdirilmesini, bildirimin alınmasını, araç seferini geciktirme istisnasını ve zararı ele alır. [BW 6:237(i)](https://wetten-overheid.nl/wet/BWBR0005289/artikel/237) tüketiciye yüklenen fesih bedelinin makul kayıp veya kâr kaybı karşılığı olmasına ilişkin ölçütü açıklar. [KNV sektör koşulları, madde 4.4](https://www.knv.nl/wp-content/uploads/2024/12/Algemene-Vervoersvoorwaarden-ZT-vs-010120-NL-nw-logo.pdf) kanıtlanabilir zarar halinde makul tazminatı örnekler. KNV koşullarının EasyGo'ya kendiliğinden uygulanacağı varsayılmamalı. Süre, oran ve kademeler işletme tercihidir. Şartları ve zarar hesabını yayından önce Hollanda'da yetkili bir uzmana inceletin.

## BR-11 · Erişim ve sunum

Misafir yalnız işlemine özel, süreli bağlantıyla, üye kendi hesabıyla erişir. Personel yetkileri sunucuda denetlenir. Müşteri ve adminin dilleri bağımsızdır. NL, EN ve TR metinleri, gündüz/gece/sistem tercihleri ve kurulum işlemi [karar kaydına](decisions.md) uyar. Bildirim hataları rezervasyon kararını geri almaz. SMS ilk sürümde kullanılmaz.
