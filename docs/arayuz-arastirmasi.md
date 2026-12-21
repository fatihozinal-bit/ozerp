# OzERP arayüz araştırması ve r462 "akıcı arayüz" katmanı

Tarih: 21.12.2026 · Sürüm: r462

İstek: "ERP'de arayüzler daha akıcı ve kullanıcı dostu olsun. Bu, bütün sayfalarda ve sekmelerde geçerli olsun. Kullanıcı arayüzü en iyi PLM ve
ERP'leri araştır (ör. CONTACT CIM Database)."

## 1. Kısa sonuç

- Kullanıcıların kolay bulduğu sistemlerde ortak nokta özellik sayısı değil. **Hız, az tıklama ve kişinin nerede olduğunu her an bilmesi** öne çıkıyor.
  Teamcenter G2'de en çok özelliği olan sistem, ama kolay kullanım puanı en düşük olanlardan. Şikâyetler yavaşlık ve zor öğrenme üzerine.
- OzERP bu desenlerin çoğuna zaten sahip: Ctrl+K komut kutusu (Odoo ile aynı), adres ve Geri/İleri geçmişi, favoriler ve son açılanlar, her yerde sağ tık,
  tablo görünümü (sütun, filtre, Excel), "Nasıl hesaplandı?" kaynak sayfaları, Özet'i kişiye göre düzenleme (Business Central "Role Center" gibi),
  formda Esc / Ctrl+Enter, telefonda alt çubuk.
- Eksik olanlar sayfalar arası **geçişin akıcılığıydı**. Aynı anda birkaç sayfayla çalışırken her seferinde menüye dönmek gerekiyordu.
  Dönülen sayfa en baştan açılıyordu. Uzun sayfada aşağı inince Ara ve Geri kayboluyordu. Sayfalardaki "sabit" çubuklar bir CSS hatası yüzünden hiç sabit kalmıyordu.
  r462 bunları **sayfaların koduna dokunmadan, bütün sayfalara birden** uygulayan ortak bir katmanla giderir (bölüm 3).

## 2. İncelenen sistemler

| Sistem | Öne çıkan arayüz deseni | OzERP'e etkisi |
|---|---|---|
| **CONTACT CIM Database / Elements** (PLM) | 2026.1 sürümüyle Windows istemcisi bırakıldı, tamamen web mimarisine geçildi. Arayüz kendi tasarım sistemi üzerine kurulu. Yeni sürümde klavye desteği ve erişilebilirlik iyileştirildi. "Nerede kullanılıyor" yapısı ve PDF üzerinde işaretleme / imza uygulamanın içinde. | Klavyeyle her işin yapılabilmesi (kısayollar, şeritte ok tuşları), tutarlı tek tasarım dili |
| **SAP Fiori** (S/4HANA) | Dinamik sayfa başlığı: başlık ve ana işlemler kaydırınca üstte kalır. Liste raporu (süz → kayda in). Nesne sayfası (bölümlere ayrılmış kayıt). Esnek sütun düzeni: liste ve kayıt yan yana, en çok 3 sütun. Yoğunluk seçimi: "compact" (fare) / "cozy" (dokunmatik). | Sabit üst çubuk, Sıkı / Rahat yoğunluk. Liste + kayıt yan yana: sonraki adım |
| **Odoo 17/18** | Ctrl+K komut kutusu; / menü, @ kişi, # kanal önekleri. Alt (Mac'te Ctrl) basılı tutulunca ekrandaki kısayollar görünür. Ctrl+Enter ile onay. Konum yolu (breadcrumb) ve "önceki konum" kısayolu. Kayıtta aşama çubuğu, her aşamada geçen süreyle. | Alt basılı tutunca şerit numaraları, konum yolu, ? penceresi. Aşama çubuğu: sonraki adım |
| **Microsoft Dynamics 365 Business Central** | Role Center (kişiye göre ana sayfa, kişiselleştirilebilir). Sağda açılıp kapanan, v26'dan beri boyutlanabilen FactBox paneli (kayıtla ilgili özet). "Tell Me" araması ve sonuçtan doğrudan yer imi. | Özet düzeni zaten var. FactBox benzeri sağ panel: sonraki adım |
| **Arena, Propel, Duro, OpenBOM, Aras, Teamcenter** (PLM) | G2 kolay kullanım puanları: Propel 8,5 · Arena 8,1 · OpenBOM 8,0 · Aras 7,9 · Teamcenter 7,7. Arena için "eski görünüm, yavaş, çok seviyeli ürün ağacında gezinmek zor" yorumları var. Teamcenter için "güçlü ama öğrenmesi zor, yavaş". | Ürün ağacında ve ilişkili kayıtlarda tek tıkla gezinme (belge çipleri zaten var). Hız her şeyden önemli |
| **ERP kolay kullanım sıralamaları** | Bir karşılaştırmada arayüz puanı: Acumatica 4,5 · Sage Intacct 4,4 · Business Central 4,3 · Odoo 4,2. SAP için "Fiori iyileştirdi ama hâlâ karmaşık". | Yöntemleri farklı olduğu için yalnız yön gösterir |

Not: Puanlar kullanıcı yorumlarından derlenmiştir. Şirket büyüklüğü ve kullanım alanı karışık olduğu için kesin sıralama değil, eğilim olarak okunmalıdır.

## 3. r462'de yapılanlar (bütün sayfalar ve sekmeler)

Hepsi `index.html` içinde tek bir katmanda bulunur (CSS: "r462: Akıcı arayüz", JS: `ak…` işlevleri). Sayfa kodlarına dokunulmadı.
Sayfa değişimi `EK_HER_ZAMAN` ile izlenir. Böylece ileride eklenecek her sayfa da bu davranışları kendiliğinden alır.

1. **Açık sayfalar şeridi** (tarayıcı sekmeleri ve PLM çalışma alanları gibi). Açılan her sayfa üst çubukta, aramanın yanında sekme olur.
   - Tıklayınca sayfa **kaldığı yerden** açılır. × düğmesi, orta tık ya da Alt+W sekmeyi kapatır.
   - Sekmeler sürükleyerek sıralanır. Alt+1…9 ile sekmeye geçilir (Alt basılı tutulunca numaralar görünür).
   - Sağ tık menüsünde "Kapat" ve "Diğerlerini kapat" vardır.
   - En çok 10 sekme tutulur, sınır aşılınca en az kullanılan düşer. Liste kullanıcıya göre, bu cihazda saklanır. Telefonda sekmeler üst çubuğun altında kendi satırındadır.
2. **Sabit üst çubuk** (Fiori dinamik başlık gibi). Masaüstünde Geri, Ara, açık sayfalar, kur ve uyarılar kaydırınca menünün altında kalır.
3. **Sabit çubuk hatası düzeltildi.** `main` öğesindeki `overflow-x: hidden` onu kaydırma kutusu yapıyordu. Bu yüzden sayfalardaki sabit çubuklar sayfa kayınca hiç sabit kalmıyordu
   (Tanımlar "Değişiklikleri kaydet" çubuğu, Özet düzen çubuğu…). `overflow-x: clip` ile düzeltildi.
   Bu çubuklar ve kayda atlama (`scrollIntoView`) artık menünün ve üst çubuğun altında kalmaz (`scroll-padding-top`).
4. **Konum yolu.** Sayfa başlığının üstünde "Hareketler › Faturalar" görünür. Tıklayınca menünün o bölümü açılır, telefonda menü paneli açılır.
5. **Kaydırma hafızası.** Şeritten ya da Geri / İleri ile dönülen sayfa kaldığı yerden açılır. Menüden açılan sayfa her zamanki gibi en baştan açılır.
   Adreste kayıt varsa (#sayfa/ID) kayda gidilir.
6. **Yumuşak geçiş.** Sayfa değişiminde 0,16 sn'lik belirme, düğmelerde renk geçişi ve basma hissi, klavye odağında belirgin çerçeve.
   İşletim sisteminde "hareketi azalt" açıksa ya da Görünüm'den kapatılırsa geçişler olmaz.
7. **Başa dön.** Uzun sayfada aşağı inince altta ortada "↑ Başa dön" düğmesi çıkar.
8. **Görünüm penceresi (⚙).**
   - Yoğunluk: **Sıkı** (bugüne kadarki görünüm) ya da **Rahat** (geniş satır ve büyük kutu; uzun okuma ve dokunmatik için).
   - Açık sayfalar şeridi, sabit üst çubuk ve yumuşak geçişler açılıp kapatılabilir. Ayarlar bu cihazda saklanır.
9. **Klavye kısayolları.** `?` tuşu bütün kısayolları bir pencerede gösterir. Yeni kısayollar: `/` bu sayfadaki listede ara, Alt+N bu sayfada yeni kayıt,
   Alt+1…9 ve Alt+W şeritteki sekmeler. Kısayollar yazı kutusundayken çalışmaz. AltGr ile yazılan #, [, {, @ gibi karakterler etkilenmez.

Otomatik test: `test/calistir.js` 6. adım. Giriş yapılır, sonra şerit, kaydırma hafızası (şerit ve Geri), menüden başa dönüş, konum yolu,
sabit üst çubuk, Alt+1 / Alt+W, ? penceresi, şeritte sağ tık ve yoğunluk denenir.

## 4. Sonraki adımlar (önerilen, yapılmadı)

1. **Liste + kayıt yan yana** (Fiori esnek sütun, Business Central FactBox). Geniş ekranda listedeki kayda tıklayınca kart sağ panelde açılsın, liste solda yerinde kalsın.
   En çok zaman kazandıracak adım budur: faturaları, siparişleri art arda incelerken listeye dönüp yer aramak gerekmez.
2. **Belge aşama çubuğu** (Odoo). Teklif → Sipariş → İrsaliye → Fatura → Tahsilat zinciri kartın üstünde tek satırda görünsün. Her aşamada ne kadar beklendiği yazsın.
3. **Nesne sayfası bölüm çubuğu** (Fiori). Uzun sayfalarda (Tanımlar, Raporlar) üstte bölüm adları dursun, tıklayınca o bölüme gidilsin.
4. **Ürün ağacında gezinme** (PLM'lerde en çok şikâyet edilen nokta). Çok seviyeli ağaçta yukarı / aşağı tek tıkla gidilebilsin. "Nerede kullanılıyor" görünümü eklensin.
5. **Kullanılabilirlik ölçümü.** 3–5 kişiye sık yapılan 5 iş verilip (fatura kes, sipariş bul, stok düş…) süre ve tıklama sayısı ölçülsün. Her sürümden sonra tekrarlansın.

## Kaynaklar

- CONTACT Elements 2026.1, web mimarisine geçiş: https://www.digitalengineering247.com/article/new-contact-elements-release-transitions-to-optimized-web-architecture/plm
- CONTACT Elements yeni sürüm (klavye desteği, erişilebilirlik): https://www.cimdata.com/en/industry-summary-articles/item/28547-contact-elements-new-release-sets-performance-benchmarks-in-industrial-digitalization
- CONTACT Elements tasarım sistemi (15.4): https://www.digitalengineering247.com/article/contact-software-issues-contact-elements-release-with-software-modules/plm
- SAP Fiori nesne sayfası ve dinamik başlık: https://www.sap.com/design-system/fiori-design-web/v1-136/page-types/floorplans/object-page/usage
- SAP Fiori sayfa düzenleri (esnek sütun, liste raporu): https://www.sap.com/design-system/fiori-design-web/v1-145/page-types/floorplan-overview
- Odoo klavye kısayolları ve komut kutusu: https://www.odoo.com/documentation/18.0/applications/essentials/keyboard_shortcuts.html
- Odoo 17 sürüm notları: https://www.odoo.com/odoo-17-release-notes
- Business Central kişiselleştirme: https://learn.microsoft.com/dynamics365/business-central/ui-personalization-user
- Business Central FactBox: https://learn.microsoft.com/en-gb/dynamics365/business-central/dev-itpro/developer/devenv-adding-a-factbox-to-page
- G2 PLM karşılaştırmaları: https://www.g2.com/compare/teamcenter-vs-openbom-vs-arena-plm-qms · https://www.g2.com/compare/aras-innovator-vs-teamcenter-vs-openbom · https://www.g2.com/compare/arena-plm-qms-vs-propel-propel
- Arena / Propel karşılaştırması: https://www.selecthub.com/plm-software/arena-plm-vs-propel-plm/
- ERP kolay kullanım sıralaması: https://techvendorindex.pages.dev/compare/best-erp-for-ease-of-use/
- SAP arayüzü değerlendirmesi: https://www.techradar.com/best/best-erp-software
