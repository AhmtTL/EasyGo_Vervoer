# EasyGo Vervoer · Proje dizini

Baarn ve Utrecht merkezli, Hollanda genelinde önceden onaylı taksi rezervasyonu. Varsayılan dil NL, diğer diller EN ve TR. İlk hedef, hosting veya gerçek sağlayıcı hesabı gerektirmeyen yerel sürüm.

## Geliştirmeye başlama

1. [Sprint planından](docs/sprint-plani.md) S00'ı aç. Sprintler iş sırasını belirtir. Başlangıç tarihi ve ekip kapasitesi henüz belirlenmedi.
2. [Tek migration ve bileşen mimarisini](docs/teknik-uygulama.md) ve [kullanıcı yönetimini](docs/kullanicilar.md) şema tasarımında birlikte uygula. Uygulanan sprintler sprint planında işaretlidir.
3. [Figma v2 eşleştirmesinden](docs/figma-v2.md) ilgili ekranları bul. [PNG envanteri](docs/figma-envanteri.csv) etkin dosya listesidir. `docs/figma/eski/` yalnızca tarihsel arşivdir. Geliştirmede, görsel testte veya varlık seçiminde kullanma.
4. [Geliştirme promptundaki](docs/gelistirme-promptu.md) genel talimatları seçili sprint kapsamında uygula. Her sprintte kanıtları ve açık işleri kaydet.

## Kaynaklar ve öncelik

| Konu | Kaynak |
|---|---|
| Ürün kapsamı ve kararlar | [Kararlar](docs/decisions.md) · [İş kuralları](docs/business-rules.md) |
| Davranış ve doğrulama | [Kullanıcı hikâyeleri](docs/user-stories.md) · [Kabul kriterleri](docs/acceptance-criteria.md) · [Sınır durumları](docs/edge-cases.md) |
| Teknik temel | [Mimari](docs/architecture.md) · [ERD](docs/erd.md) · [API](docs/api-integration.md) · [Bağımlılıklar](docs/dependencies.md) |
| Görsel kaynak | [V2 tasarım rehberi](docs/figma-v2.md) · [Resmî logo](docs/easyGo_Logo.png) · [Tasarım sistemi ilkeleri](docs/figma-prompt.md) |
| İletişim ve baskı | [Bildirim ve kartvizit](docs/iletisim.md) · [Rezervasyon QR kaynağı](docs/reserveren.svg) |

Yeni plan, kullanıcı yönetimi ve tek migration kararlarını mevcut belgelere ekler. Görsel düzeni v2 belirler. Hesaplamalarda iş kuralları, davranışta kabul kriterleri geçerlidir. Örnek fiyat, ad, saat veya görüntüdeki durum iş kuralına dönüşmez. Çelişkiyi ilgili sprintte karar ve test örneğiyle kaydet.

`figma-prompt.md` içindeki “Phase 1 only” ilk tasarım talebinin sınırıdır. Yazılım kapsamı sprint planında tanımlanır. [Yerel demo](docs/demo.html) kavramları gösterir. Menüleri ve taslak ekranları üretim arayüzüne taşıma.
