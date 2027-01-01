# EasyGo Vervoer · Bildirimler ve kartvizit

[Belge dizini](../easyGo.md) · [İptal kuralları](business-rules.md) · [Kartvizitler](demo.html#kaarten)

## Kanal seçimi

- **E-posta** temel kanaldır. Rezervasyon özeti, fiyat, koşullar, karar, ödeme düğmesi ve PDF burada yer alır. Önerilen gönderen `EasyGo Vervoer <ritten@updates.easygovervoer.nl>`, yanıt adresi `info@easygovervoer.nl`. Bunlar henüz kurulmuş adresler değildir. Yanıtlar için ayrıca okunabilen bir posta kutusu gerekir.
- Resend panelindeki gönderim alt alanına ait SPF, DKIM ve istenen MX kayıtlarını DNS'e ekleyin. Mevcut posta MX kayıtlarını koruyun. DMARC raporlarını kontrol ederek politikayı sıkılaştırın. [DNS örneği](https://resend.com/docs/guides/dns/cloudflare) ve [Resend test adresleri](https://resend.com/docs/dashboard/emails/send-test-emails) kullanılabilir. Yerelde yalnızca Mailpit çalışır.
- Admin paneli, e-posta ve izinli Web Push kullanılır. Kilit ekranında yalnız yeni talep veya inceleme bilgisi gösterilir. Telefon rit koordinasyonu içindir. İlk sürümde SMS gönderimi veya rıza alanı yoktur.

## Teslimat

Durum ve outbox olayı aynı işlemde yazılır. Olay, kanal ve hedef kaydı birlikte tekildir. Göndermeden güncel durumu ve bağlantıyı kontrol et. Artık ödenmiş bir rit için hatırlatma gönderme. Teslimat bildirimlerini doğrula. Geçici hatada yeniden dene, kalıcı hatayı panelde göster. Yanıtı belirsiz işlemi sağlayıcı üzerinden kontrol et.

Mesaj kayıtlarında açık bağlantı anahtarı, adres veya kart bilgisi tutmayın. Özel URL için en az 128 bit rastgelelik, amaç ve süre kullanın. Doğrulama tablosunda yalnız özetini saklayın. Gönderim sırasında gereken tek kullanımlık içeriği şifreli ve kısa ömürlü tutun. Alternatif yanıtı POST ile bir kez tüketilir. Ödeme bağlantısı ödeme tamamlanınca veya süresi bitince kullanılamaz. GET ile açılışta işlem yapılmaz. Bağlantı tarayıcıları adına karar veremez.

## Hollandaca e-posta şablonları

Şablon anahtarlarının NL, EN ve TR karşılıkları bulunmalıdır. Aşağıda ana dil örnekleri verilmiştir. Girdileri kaçışla, düz metin karşılığı ekle. Çoklu ritte tarih, noktalar, tutar ve iptal alanlarını rit başına tekrarla, sonda tek toplam göster. Konu ve günlüklerde tam adres veya özel anahtar kullanma.

### Zorunlu iptal bilgisi

Başvuru öncesi ve onayda gerçek rit verileri ile göster. Ücretli iptal kapalıysa ücretsiz metni seç. Yerel saat ve tarih birlikte görünür. Üst sınır, kayıtlı oran tutarı ve kademedeki tavanın küçüğüdür. Bütün müşterilere aynı avro tutarını yazma.

| Dil | Metin |
|---|---|
| NL | U kunt deze rit tot en met {{deadline}} kosteloos annuleren. Daarna beoordelen we de aantoonbare schade. De kosten zijn maximaal {{rate}} van de ritprijs en nooit meer dan {{limit}}. |
| EN | Cancel this ride free of charge up to and including {{deadline}}. Later cancellations are reviewed for documented loss. The charge is limited to {{rate}} of the fare and cannot exceed {{limit}}. |
| TR | Bu riti {{deadline}} dâhil ücretsiz iptal edebilirsiniz. Daha sonraki iptallerde belgelenebilir zarar incelenir. Kesinti rit bedelinin {{rate}} oranını ve {{limit}} tutarını aşamaz. |

### 1 · Başvuru alındı

**Onderwerp — We hebben uw ritaanvraag {{ref}} ontvangen**

Beste {{naam}},

U wilt op {{wanneer}} van {{van}} naar {{naar}} reizen met {{aantal}} reiziger(s). De afgesproken prijs bij bevestiging is {{prijs}} inclusief btw. U koos voor {{betaalwijze}}.

{{cancellation_policy}}

We controleren de beschikbaarheid. Uw rit is nog niet bevestigd. U ontvangt onze reactie per e-mail.

Met vriendelijke groet,  
EasyGo Vervoer

### 2 · Yöneticiye yeni talep

**Onderwerp — Nieuwe ritaanvraag {{ref}} voor {{wanneer}}**

Er wacht een aanvraag voor {{aantal}} reiziger(s). Ritprijs {{prijs}}. Controleer de route en de planning voordat u beslist.

[Open de aanvraag]({{admin_url}})

### 3 · Onay ve çevrimiçi ödeme

**Onderwerp — Uw rit {{ref}} is bevestigd · betaal online**

Beste {{naam}},

Uw rit op {{wanneer}} van {{van}} naar {{naar}} is bevestigd. De vaste ritprijs is {{prijs}} inclusief btw. U koos voor online betalen.

{{cancellation_policy}}

[Betaal veilig via EasyGo]({{betaal_url}})

U kunt ook de QR-code hieronder scannen. Na ontvangst van uw betaling sturen we de factuur per e-mail.

*E-posta bileşeni aynı ödeme adresinin QR görselini düğmenin altında üretir. Süre belirtiliyorsa yalnız işletmenin onayladığı gerçek son tarihi gösterin.*

### 4 · Onay ve araçta ödeme

**Onderwerp — Uw rit {{ref}} is bevestigd · betalen in de taxi**

Beste {{naam}},

We halen u op {{wanneer}} op bij {{van}} en brengen u naar {{naar}}. U betaalt na de rit {{prijs}} inclusief btw, contant of met uw betaalpas bij de chauffeur. U hoeft nu niets te betalen.

{{cancellation_policy}}

### 5 · Alternatif zaman

**Onderwerp — Past een andere ophaaltijd voor rit {{ref}}?**

Beste {{naam}},

Op {{oud_moment}} zijn we helaas niet beschikbaar. We kunnen u ophalen op **{{nieuw_moment}}**. De nieuwe vaste prijs is **{{nieuwe_prijs}}** inclusief btw. De eerdere prijs was {{oude_prijs}}.

{{cancellation_policy}}

[ Bekijk het voorstel en geef uw keuze door ]({{voorstel_url}})

We houden deze tijd vrij tot {{geldig_tot}}. De rit is pas definitief als u het voorstel op de pagina accepteert. Zonder reactie vervalt het voorstel.

### 6 · Ret

**Onderwerp — Geen taxi beschikbaar voor aanvraag {{ref}}**

Beste {{naam}},

Helaas hebben we op {{wanneer}} geen taxi beschikbaar. Uw aanvraag is niet bevestigd. Er is niets in rekening gebracht. Via [onze website](https://easygovervoer.nl/reserveren) kunt u een ander tijdstip aanvragen.

### 7 · Tahsilat ve fatura

**Onderwerp — Betaling ontvangen · factuur {{factuurnummer}}**

Beste {{naam}},

We hebben uw betaling van {{prijs}} voor rit {{ref}} ontvangen. U vindt uw factuur als pdf in de bijlage. Bewaar deze voor uw administratie. Bedankt dat u voor EasyGo Vervoer kiest.

### 8 · Yolculuk tamamlandı

**Onderwerp — Uw ritbewijs voor rit {{ref}}**

Beste {{naam}},

Bedankt voor uw reis met EasyGo Vervoer. Uw ritbewijs vindt u in de bijlage. Heeft u een vraag over uw rit? Antwoord op deze e-mail of neem contact op via {{contact_url}}.

### 9 · Ödeme tamamlanmadı

**Onderwerp — Uw betaling voor rit {{ref}} staat nog open**

De online betaling van {{prijs}} is nog niet afgerond. Uw rit is bevestigd. [Controleer de betaalstatus]({{betaal_url}}). Is het bedrag al afgeschreven? Neem dan eerst contact met ons op.

### 10 · İptal ve iade

**Onderwerp — Uw rit {{ref}} is geannuleerd**

Uw rit op {{wanneer}} is geannuleerd. {{terugbetaling_tekst}} Heeft u een vraag? Antwoord dan op deze e-mail.

*İade metnini gerçek işlem durumundan seçin. “We beoordelen uw terugbetaling.” ile “We hebben {{bedrag}} terugbetaald.” farklı aşamalarda kullanılmalı.*

### 11 · Geç iptal incelemesi ve karar

**Onderwerp — Annulering van rit {{ref}}**

Uw rit is geannuleerd. We beoordelen of er kosten zijn gemaakt. De maximale kosten voor deze rit zijn {{limit}}. U ontvangt onze beslissing per e-mail.

**Karar sonrasında** — De annuleringskosten bedragen {{fee}}. De reden is {{reason}}. {{refund_status}} Heeft u een vraag of wilt u bezwaar maken? Neem contact op via {{contact_url}}.

İade talebi açıldıysa henüz tamamlandığını yazma. Araçta ödeme seçilmiş ve tahsilat yapılmamışsa iade vaadi verme. Yalnız bir yön iptal ediliyorsa kalan ritlerin durumunu ekle.

## Kartvizit

[İki tasarımı görüntüle](demo.html#kaarten) · [Vektör QR](reserveren.svg)

**A · Gece** — Logoyla aynı lacivert zemin, mavi rota çizgisi ve turuncu nokta. Arka yüzde “Scan en plan uw rit”, açık adres ve QR. **B · Gündüz** — Buz mavisi zemin, lacivert tipografi ve turuncu rota işareti. İki seçenekte de telefon ve e-posta baskıdan önce doğrulanır.

Kalıcı hedef **https://easygovervoer.nl/reserveren**. Şirket bu adresi uzun vadede korumalı. Sayfanın yolu değişirse aynı alan adında yönlendirme ekleyin. Kartvizit linkinde kişi, ödeme anahtarı veya süre yoktur. Önizleme matbaa dosyası değildir.

Önerilen bitmiş ölçü 85 × 55 mm. Matbaayla 3 mm taşma ve güvenli alanı doğrulayın. QR için beyaz zeminde yaklaşık 25 mm ayırın. Dört modül boşluğu koruyun. Çizgiyi bozmayın, logo bindirmeyin. Site HTTPS ile yayına alınıp telefonlardan test edilmeden toplu baskıya geçmeyin. Basılı provayı gerçek boyutta Android ve iPhone ile okutun.



[Logo dosyası](easyGo_Logo.png) 512 × 512 pikseldir. Ön yüzde kare oranını ve orijinal lacivert zeminini koruyun. E-postada görsele “EasyGo Vervoer” alternatif metnini ekleyin. Görsel yüklenmezse gönderen adı ve işlem metni okunabilmelidir.
