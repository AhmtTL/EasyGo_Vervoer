# EasyGo Vervoer · Kullanıcı hikâyeleri

[Belge dizini](../easyGo.md) · [Kabul kriterleri](acceptance-criteria.md) · [İş kuralları](business-rules.md)

US-01 ile US-20 ilk sürümün kapsamıdır. US-21 sonraki sürüm için Figma'da gösterilir. İlişkili kabul testi ve istisna aynı sıra numarasını kullanır.

| Kimlik | Rol | İhtiyaç ve amaç | Kural | Test |
|---|---|---|---|---|
| US-01 | Misafir | Kartvizitten geldiğimde formu doğrudan açıp iletişim bilgisi bırakmadan adres seçmek istiyorum. | BR-01 | AC-01 |
| US-02 | Yolcu | Taahhütte bulunmadan KDV dâhil kesin fiyatı ve süresini görmek istiyorum. | BR-03 | AC-02 |
| US-03 | Yolcu | Ara durak, dönüş veya farklı saatte ek bir rit ekleyerek tek başvuruda bulunmak istiyorum. | BR-04 | AC-03 |
| US-04 | Schiphol yolcusu | Uçuş bilgisi vermeden hedef varıştan önerilen alış saatini öğrenmek istiyorum. | BR-04 | AC-04 |
| US-05 | Misafir | Teklifi kabul edip telefon, e-posta ve ödeme tercihiyle durumumu takip etmek istiyorum. | BR-07 | AC-05 |
| US-06 | Admin | Uygun bir işi onaylamak veya uygun olmayanı gerekçeyle reddetmek istiyorum. | BR-07 | AC-06 |
| US-07 | Yolcu | Önerilen yeni saati ve ücreti karşılaştırıp güvenli biçimde yanıtlamak istiyorum. | BR-07 | AC-07 |
| US-08 | Admin | Araç ve şoförlerin programını tek takvimde yönetip bir günü kapatmak istiyorum. | BR-05 | AC-08 |
| US-09 | Admin | Müşterilere uygun saatleri isteğe bağlı göstermek istiyorum. | BR-05 | AC-09 |
| US-10 | Planlama yapan admin | Telefonla rit girip yaklaşma, boş dönüş ve kârlılığı incelemek istiyorum. | BR-06 | AC-10 |
| US-11 | Admin | Yeni tarifeyi simüle ederek mevcut müşterilerin fiyatını korumak istiyorum. | BR-02 | AC-11 |
| US-12 | Admin | Sabit güzergâh, yön ve popüler buluşma yerlerini yönetmek istiyorum. | BR-03 | AC-12 |
| US-13 | Yolcu | Onaydan sonra bağlantı veya QR ile online ödeyip faturamı almak istiyorum. | BR-08 | AC-13 |
| US-14 | Admin | Araçtaki nakit veya POS ödemesini kaydedip gün sonunu kontrol etmek istiyorum. | BR-08 | AC-14 |
| US-15 | Yolcu | Rezervasyondan önce iptal sınırını bilmek ve bir yönü iptal edebilmek istiyorum. | BR-09 | AC-15 |
| US-16 | Admin | Süre, oran ve her avro tavanını ayrı düzenlemek istiyorum. | BR-09 | AC-16 |
| US-17 | Admin | Belgeye dayalı kesinti kararı verip doğru tutarı iade etmek istiyorum. | BR-10 | AC-17 |
| US-18 | Üye | Kendi takvimimde yaklaşan ve geçmiş ritlerimi, faturalarımı görmek istiyorum. | BR-11 | AC-18 |
| US-19 | Kullanıcı | Kendi dilim ve temamla telefondan işlem yapmak istiyorum. | BR-11 | AC-19 |
| US-20 | İşletme sahibi | Teslimat hatalarını ve mali işlemleri denetlemek istiyorum. | BR-11 | AC-20 |
| US-21 | Şoför | Yalnız atandığım işleri takvimde görüp durumlarını bildirmek istiyorum. | BR-05 | AC-21 |

## Birlikte teslim edilecek akışlar

1. **Fiyat ve başvuru** — US-01–05, US-11–12. Adres sağlayıcısı bağlı olmasa da kurgu rotalarla doğrulanır.
2. **Operasyon** — US-06–10. Birden çok ritte kapasite kontrolü, alternatif ve blokların salınması birlikte çalışmalıdır.
3. **Para ve belgeler** — US-13–17. Ödeme, kısmi iptal, müşteri bildirimi ve günlük rapor birlikte izlenir.
4. **Erişim** — US-18–20. Takvim, kişisel veri sınırları, dil, tema ve hata ekranları her akışta geçerlidir.
