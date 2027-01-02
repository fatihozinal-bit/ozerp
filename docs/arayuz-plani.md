# OzERP arayüz geliştirme planı

Tarih: 23.12.2026 · Başlangıç sürümü: r470 · Amaç: daha hızlı, daha temiz, daha şık

## 1. Başlangıçtaki durum (r470'te ölçüldü)

Örnek veriyle (184 fatura, 999 üretim kaydı) ölçüldü. Telefon sütunu, işlemcisi 4 kat yavaşlatılmış benzetimdir.

| Sayfa | Bilgisayar | Telefon | Sayfadaki öğe sayısı |
|---|---|---|---|
| Satış Faturaları | 0,4 sn | 2,3–3,1 sn | 22.117 |
| Üretim Kayıtları | 0,3 sn | 2,3–3,5 sn | 18.431 |
| Stok Hareketleri | 0,2 sn | 2,3 sn | 10.577 |
| Defterler | 0,2 sn | 1–2 sn | 11.315 |
| Programın açılışı (yerel sunucu, internet süresi hariç) | 0,7 sn | 3,6 sn | 5.336 |

### Yavaşlığın nedenleri

1. **Fatura listesi iki kez çiziliyor.** `tgUygula` tabloyu çizer, hemen ardından `filtreUygula` aynı tabloyu yeniden çizer.
2. **Görünmeyen kartlar da üretiliyor.** Tablo görünümünde 184 faturanın kartı (16.361 öğe) gizli olarak yine çizilir.
3. **Bütün satırlar birden basılıyor.** Üretim Kayıtları 999 satırı düğmeleriyle birlikte tek seferde çizer.
4. **Sayı biçimlendirme pahalı.** `fmt` / `fmt2` her sayı için `toLocaleString` ayarını yeniden kurar.
5. **Sürüm kontrolü programın tamamını indiriyor.** `yeniSurumBak`, açık her ekranda 10 dakikada bir 1,16 MB indirir (saatte yaklaşık 7 MB).
6. **Açılışta veritabanının tamamı iniyor.** Cihazda kopya tutulmadığı için ekran her seferinde internetin hızını bekler.

### Dağınık görünümün nedenleri

1. **Tek bir tasarım ölçüsü yok.** 21 yazı boyutu, 17 köşe biçimi ve 42 gölge tanımı kullanılıyor.
2. **Tanımsız renkler var.** `--line` hiç tanımlanmamış. Bu yüzden ör. Özet'teki dönem şeridinin ayırıcı çizgileri görünmüyor.
3. **Liste sayfaları kalabalık.** Satış Faturaları'nda iki ayrı "Yeni fatura" düğmesi, iki araç satırı ve ayrı CSV / Excel düğmeleri var.
4. **Tutarlar hizasız.** Aynı sütunda €2.049,1 ile €2.063,18 alt alta. Üstteki kur kutusu da nokta kullanıyor (55.3512).
5. **Telefonda fatura tutarı görünmüyor.** Listeden önce beş satır araç var; tutar için tabloyu yana kaydırmak gerekiyor.

## 2. Aşamalar

Her aşama ayrı bir sürümdür. Bir aşama yayında sorunsuz çalışmadan sonraki yayınlanmaz.

### Aşama 1: Hız (görünüm değişmez) — r471, 24.12.2026'da yayınlandı

- [x] Tablo tek seferde çizilir; ölçü almak için sayfayı bekleten `tgAcikGenislik` düzeltildi.
- [x] Satış Faturaları'nda gizli kart yalnız satır açılınca, işlem menüsünde, toplu silmede ya da kart görünümünde üretilir (`tembelKartlar`).
- [x] Tablo görünümündeki listeler ile Üretim Kayıtları ve Stok Hareketleri'nde önce 100 satır çizilir, kaydırdıkça devamı gelir (`tgDevam`, `parcaCiz`).
  Arama, süzgeç, sıralama, toplam, sayaç, CSV ve Excel bütün kayıtlarda çalışır.
- [x] Sayı biçimlendirici bir kez kurulur.
- [x] Sürüm kontrolü küçük `surum.json` dosyasına bakar; okunamazsa eskisi gibi program dosyasına. **Her sürümde `index.html` ile birlikte artırılır** (testte denetlenir).
- [x] Kullanılmayan Space Grotesk yazı tipi indirilmez.

Telefon benzetiminde sayfanın ilk açılışı, aynı ölçümde eski ve yeni sürüm (ikişer ölçümün ortalaması):

| Sayfa | r470 | r471 |
|---|---|---|
| Satış Faturaları | 1,8 sn | 0,3 sn |
| Üretim Kayıtları | 1,9 sn | 0,3 sn |
| Stok Hareketleri | 1,7 sn | 0,2 sn |
| Defterler | 1,2 sn | 0,9 sn |
| Özet | 0,8 sn | 0,4 sn |

Program açılışı bu aşamada ele alınmadı (Aşama 5).

Bilinen iki küçük fark: tarayıcının kendi araması (Ctrl+F) henüz çizilmemiş satırları görmez, listenin arama kutusu görür.
Üretim Kayıtları ve Stok Hareketleri'nde sütun genişliği ilk 100 satıra göre belirlenir (birkaç piksel oynar).

Kayda gitme (arama, bağlantı) tablo görünümünde kaydın satırına kaydırır ve satırı vurgular; r470'te liste başta kalıyordu.

### Aşama 2: Görünüm (tek tasarım dili) — r472, 24.12.2026'da yayınlandı, giriş doğrulandı

- [x] Ölçüler tek yerde: 6 yazı boyutu (atölye ekranında bir de 28 px), 3 köşe, 2 gölge. Renkler yalnız değişkenden gelir; tanımsız olan
  kalmadı. Boşluk ölçeği ana bileşenlerde (blok, kart, araç satırı) kullanılıyor, küçük iç boşluklarda henüz değil.
- [x] Kart ve bloklarda gri başlık bandı ve kalın renkli kenar kalktı. Renk yalnız anlam taşıdığında kullanılıyor (zarar, gecikme, onay, makine durumu).
- [x] Her sayfada en çok bir mavi düğme var, diğerleri sade. Seçili dönem ve sekme mavi düğme değil, açık mavi zemin. Düğmelerdeki
  emojiler yerine tek tip çizgi simgeler geldi; menülerde yalnız yazı var.
- [x] Para işaretli tutarlar iki haneli ya da tam sayı. Kur kutusu virgüllü; virgül de nokta da kabul edilir.
- [x] Yolda düzeltilen eski kusurlar: telefonda Aylık kapasite tablosunda ürün ve kalem adları görünmüyordu; bazı seçim kutuları telefonda
  sağdan taşıyordu; pencere boyutu değişince menü başlıkları büyük harfe dönüyordu.

**Ölçüldü (örnek veri, r471 ile yan yana):** 49 hesap ölçümü aynı. 88 görünümün bütün metni, yazım farkları dışında aynı. 65 sayfa masaüstü ve
telefonda, 77 yeni kayıt formu açılıp bakıldı; hata yok. Ekrana sığan kayıt sayısı masaüstünde aynı (Mizan'da bir satır az), telefonda
bazı listelerde bir satır az. Açılış ve sayfa geçiş süreleri aynı kaldı; yalnız Sevkiyat yaklaşık 4 ms daha ağır.
Müşteriye giden çıktıların (fatura, sipariş, irsaliye…) düzeni değişmedi, yalnız tutarlar iki haneli yazılıyor.
Kurallar `test/tasarim.js` ile her sürümde denetleniyor.

### Aşama 3: Sade listeler ve telefon — r474, 24.12.2026'da yayınlandı, giriş doğrulandı

- [x] Aşama 1'de görülen iki eski kusur düzeldi: listede tarih ekranda yazdığı gibi (04.12.2026 ya da 4.12.2026) aranınca bulunuyor, 2026-12-04
  biçimi de çalışıyor; bir kayıt değişince tablo kutusu bulunduğu yerde kalıyor, sayfa yeniden açılınca başa dönüyor.
- [x] Aşama 2'de görülen eski kusur düzeldi: Stok Hareketleri, raporlar, işlem geçmişi ve basılan belgelerde tarih 07.12.2026 biçiminde.
- [x] Listeli 34 sayfada aynı düzen: başlık ve sağında tek mavi "+ Yeni", altında tek araç satırı, altında liste. Birden çok bölümü olan sayfalar
  (Kasa & Banka, Bakım, Puantaj, Tanımlar, Dönem Sonu gibi) olduğu gibi kaldı.
- [x] CSV ve Excel tek "İndir" menüsünde; Excel artık düz tablolarda da var. Kart / tablo, sütunlar, sütun filtresi ve kayıtlı görünümler
  "Görünüm" menüsünde. Uzun kullanım ipucu "!" simgesinde.
- [x] Telefonda 15 sayfada satırlar iki satırlık özet: müşteri ve tutar üstte, belge no ve vade / gecikme altta. Dokununca kayıt bütün düğmeleriyle
  açılır. Süzgeçler "Süz" düğmesinde, sıralama, toplu seçim, tablo ve kart görünümü ile indirme "⋯" menüsünde.
- [x] Sıradaki altı sayfanın hepsi yeni düzende. Alacak yaşlandırma ve Cari Ekstre çok sütunlu tablo olduğu için telefonda yana kaydırılıyor.

**Ölçüldü (örnek veri, r472 ile yan yana):** telefonda (390 × 844, deneme bandı kapalı) ilk ekranda tutarıyla görünen satış faturası 0 → 11, alış
faturası 0 → 11; sevkiyat 4 → 10 kayıt. 49 hesap ölçümü aynı. Listelerin arama, süzgeç ve dışarı aktarma sonuçları 127 yerde karşılaştırıldı: tek
fark düzelen tarihler. Eski sayfalardaki 75 başlık düğmesinin hepsi yeni sürümde aynı işi yapıyor; 94 sağ tık menüsünde eksik yok. Açılış ve sayfa geçiş
süreleri aynı kaldı. `test/telefon.js` bunları her sürümde denetliyor.

### Aşama 4: Akıcı gezinme

r462'de yazılıp geri alınan özellikler küçük parçalar halinde döner (kod `2f73343` sürümünde duruyor):

- [x] Önce: dönülen sayfanın kaldığı yerden açılması, sabit üst çubuk. **r476, yayınlandı (24.12.2026), giriş doğrulandı.**
  - Geri / İleri ile dönülen sayfa aynı satırdan açılır; arama, süzgeç, açık kayıt ve sayfa içi sekme de aynı kalır. Menüden açılan sayfa baştan
    başlar. Yer yalnız açık sekmenin belleğinde durur, sayfa yenilenince silinir.
  - Bilgisayarda üst çubuk (Geri, arama, kur, QR, uyarılar) menünün altında sabit. Telefonda değişiklik yok: menü ve arama zaten alttaki çubukta.
  - Yolda düzelen eski kusur: Tanımlar'daki "Değişiklikleri kaydet" çubuğu kaydırınca ekrandan çıkıyordu, artık görünür kalıyor.
  - Ölçüldü (r474 ile yan yana): r474'te denenen 7 sayfanın hepsi Geri'de baştan açılıyordu, r476'da hepsi kaldığı yerden (bilgisayar, telefon ve
    6 kat yavaşlatılmış bilgisayar). Listeler, düğmeler ve sağ tık menüleri aynı; sayfa geçişine 1–2 ms eklendi. `test/gezinme.js` denetliyor.
- [x] Sonra: açık sayfalar şeridi, klavye kısayolları. **r477, yayınlandı (25.12.2026), giriş doğrulandı.**
  - Şerit: açılan sayfalar üst çubukta sekme olur (en çok 9). Tıklanınca sayfa bırakıldığı yerden açılır; ×, orta tık, Alt+W ya da sağ tık kapatır.
    Yenileyince kalır, tarayıcı sekmesi kapanınca silinir. 1000 pikselden dar ekranda ve telefonda yoktur.
  - Kısayollar: Alt+1…9 (açık sayfalar), Alt+W (kapat), Alt+N (yeni kayıt), / (listede ara), ? (kısayol listesi). Yazı kutusundayken çalışmaz.
  - r462'den alınmayanlar: sekmeleri sürükleyerek sıralama, konum yolu, Görünüm penceresi, "Başa dön" düğmesi.
  - r476'daki bir kusur düzeldi: sayfa aşağıdayken Ctrl+K ile arama yapınca sayfa yukarı kayıyordu.
- [x] Yeni: geniş ekranda liste solda, seçilen kayıt sağda. Faturalara art arda bakarken listeye dönmek gerekmez. **r478, yayınlandı (25.12.2026), giriş doğrulandı.**
  - Tablo görünümündeki listede satıra tıklanınca kayıt sağda açılır, liste yerinden oynamaz. Başka satır, ‹ › ya da ↑ ↓ kaydı değiştirir; ×, Esc ya da
    aynı satır kapatır. Çift tık eskisi gibi düzenlemeyi açar.
  - Liste daralınca sığmayan sütunlar gizlenir (sıralanan ve süzülen kalır); gizlenen değerler kaydın altında yazar. Excel ve CSV'de bütün sütunlar durur.
  - Liste 1100 pikselden darsa (küçük pencere, telefon) kayıt eskisi gibi satırın altında açılır. Görünüm › "Kaydı sağda aç" ile listeye özel kapatılır.
  - Satış ve alış faturaları ile ortaklar hareketleri tabloyla açıldığı için hemen böyle çalışır. Sipariş, cari, stok gibi kartla açılan listelerde önce
    Görünüm › Tablo seçilir.
  - Yolda düzelen eski kusur: başka bir kullanıcı kayıt yapınca liste yeniden çiziliyor, klavye satırı kaybediyordu; artık ↑ ↓ çalışmaya devam eder.
  - Ölçüldü (r477 ile yan yana): faturadan faturaya geçiş 40–55 → 10–12 ms, çünkü liste yeniden çizilmiyor. Hesaplar, listeler, düğmeler ve sağ tık menüleri
    aynı. `test/yanyana.js` denetliyor.

### Aşama 5: Açılış hızı

- [x] Son veriler cihazda saklanır; program onlarla hemen açılır, güncel veri arkadan gelir. Güncelleme bitene kadar üstte "güncelleniyor" yazar. (r479, 25.12.2026'da yayınlandı, girişi doğrulandı)
- [x] Program dosyası için internet 1,5 saniye beklenir, gelmezse cihazdaki son sürüm açılır. (r480, yayın onayı bekliyor)

**Karar (25.12.2026):** şirket verisinin kopyası yalnız "Bu cihazda beni hatırla" ile giren **yöneticilerin** cihazında durur.

r479, cihazdaki kopya:

  - Kopya çıkışta, rol, parola ya da e-posta hesabı değişince, kullanıcı silinince ve atölye modu açılınca silinir. 7 gün açılmayan cihazdaki kopya
    kullanılmaz. Diğer kullanıcıların parola izleri kopyaya yazılmaz.
  - Kapalı ya da internetsiz bir cihaz yetki değişikliğini ancak yeniden bağlanınca öğrenir; kopya o anda silinir.
  - Kopya ekrandayken hiçbir şey yazılmaz, kayıt formu açılmaz, kendiliğinden çalışan işler (kur, TÜFE, düzeltmeler) bekler. Nedeni: sayaç, stok ve aylık
    kayıt paketleri belgenin bütününden hesaplanıyor, eski veriyle yazılırsa başkasının yeni kaydını ezerdi.
  - İnternet yoksa yönetici son verilere saatiyle birlikte yalnız bakabilir. Bağlantı gelince program kendiliğinden güncellenir.
  - Ölçüldü (bağlantı benzetimi, örnek veri): ilk ekran 1,2 → 0,5 sn; 8 kat büyük veride 3,1 → 1,7 sn; telefon benzetiminde 2,8 → 2,3 sn (orada süreyi
    işlemci belirliyor). Güncel verinin gelme süresi değişmedi.
  - `test/kopya.js` denetliyor; bulut veritabanı `test/bulut.js` ile taklit edilir.
  - Geri dönülürse: r478 kopyayı bilmediğinden silmez. Geri dönüş sürümüne `ozerp-kopya` veritabanını silen satır eklenmelidir.

r480, program dosyası (`sw.js`):

  - Program açılırken önce sunucuya sorulur. Sürüm aynıysa cihazdaki dosya açılır; yenisi 1,5 saniyede inerse yenisi açılır. Yanıt ya da dosya
    gecikirse, sunucu hata verirse ya da internet yoksa cihazdaki son sürüm açılır, yenisi arkada iner ve sonraki açılışta gelir. Bütün rollerde geçerli.
  - "Yeni sürüm yayınlandı" bildirimi, yeni program cihaza indikten sonra çıkar; "Yenile" yavaş internette de hemen yeni sürümü açar.
  - Yarım inen dosya eskisinin yerine geçmez. Kur, TÜFE ve sürüm dosyaları artık saklanmaz (her gün yeni bir kur dosyası birikiyordu).
  - Ölçüldü (bağlantı benzetimi, kayıtlı veriyle açılan yönetici): sunucu 2,5 saniyede yanıt verirken 2,9 → 1,8 sn; 1,2 Mbit/sn internette yeni sürüm
    yayınlandığında 8,5 → 1,9 sn. Hızlı internette değişmedi (0,4 sn).
  - `test/program.js` denetliyor. Geri dönüşte ek işlem gerekmez: eski `sw.js` aynı önbelleği kullanır.

## 3. Yayın kuralları

r462 (akıcı arayüz) ile r463 (sunucu tarafı yetki) birlikte yayınlandı, kullanıcılar giremedi ve ikisi birden geri alındı.
Hangisinin neden olduğu kayıtlarda yazmıyor. Aynı durum yaşanmasın diye:

1. Arayüz sürümünde veri biçimi, giriş ve yetki koduna dokunulmaz.
2. Bir sürümde tek aşama (ya da parçası) yayınlanır.
3. Yayından önce bütün testler geçer; ayrıca yönetici dışında bir rolle giriş denenir.
4. Yayından sonra bir yönetici olmayan kullanıcının girebildiği doğrulanır. Giremiyorsa önceki sürüme hemen dönülür.
5. Bu belgedeki süreler her aşamadan sonra yeniden ölçülür.

## 4. Kapsam dışı

- Programı React gibi bir altyapıyla baştan yazmak. Yavaşlığın nedeni altyapı değil, yukarıdaki noktalar.

## 5. Gece modu — r483, 26.12.2026'da yayınlandı

- Üst çubuktaki ay / güneş düğmesi (telefonda Menü'de, atölye modunda üst satırda) koyu renklere geçirir. Seçim cihazda saklanır (`ozerp_tema`);
  seçmeyen kullanıcıda görünüm değişmez.
- Renkler `index.html`'in başında iki takımdır: gündüz (`:root, .oniz-kagit`) ve gece (`:root[data-tema="koyu"]`, yalnız ekranda). Yeni renk iki takıma
  da yazılır. Üstüne beyaz yazı gelen zeminde `--accent-dolgu` gibi dolgu renkleri kullanılır.
- Yazdırma, önizleme kâğıdı ve PDF gece modunda da beyazdır.
- Ölçüldü (r481 ile yan yana, 65 sayfa): gündüz görünümü telefonda birebir aynı, masaüstünde yalnız yeni düğme ile kalite grafiğinin üç çizgi / nokta
  renginde küçük ton farkı var. `test/gece.js` denetliyor.

## 6. Sayfa içi grafikler — r484, 28.12.2026'da yayınlandı

- Üretim Kayıtları'nda günlük / haftalık / aylık üretim (ürünler renk renk) ve altında ayrı ölçekte fire oranı; Duruş Kayıtları'nda ay ay duruş saati
  (nedene ya da makineye göre) ve yanında döküm. Duruş Kayıtları'ndaki "Bu ay duruş analizi" bunun içindedir; bu ay kayıt yokken artık boş kalmaz.
- Grafik altındaki listeyle birlikte çalışır: arama ve seçimler grafiğe uygulanır, çubuğa tıklayınca liste o döneme süzülür. Tarih seçimi grafiği
  daraltmaz, seçilen dönem öne çıkar; aralık gün gün çizilemeyecek kadar uzunsa haftaya, sonra aya geçilir.
- Üretim adedi Özet'teki kuralla sayılır (yalnız son operasyon, birkaç günlük kayıt günlere eşit). Fire oranı bütün operasyonlardan, "Üretim analizi"yle aynı.
- Telefonda kapalı gelir, başlığına dokununca açılır. Tutar yetkisi olmayan ₺ görmez.
- Kod `index.html`'de "r484" başlığı altında (`SG`, `sgCiz`, `kayitGrafikVeri`, `durusGrafikVeri`); başka bir listeye grafik eklemek için `SG`'ye satır ve bir veri
  işlevi yeter. `test/grafik.js` denetliyor.

## 7. Kâr Durumu sayfası — r485, 28.12.2026'da yayınlandı, giriş doğrulandı

- Kullanıcının sorusu: "bu işten kazanıyor muyuz, ne durumdayız, ne geldi, ne gitti, işin sonunda kârımız nedir, projeksiyon nedir". Menüde Özet ve
  Takvim'in yanında (telefonda menünün en üstünde) kendi sayfası var; Özet'e yeni bir şey eklenmedi.
- Yeni bir hesap yoktur. Gelir, gider ve vergi Özet'in kayıtları; kasa ve borçlar Kasa & Banka. Bu hesaplardan biri değişirse sayfa da değişir. Net
  kâr = kesilen fatura − iade − gider − amortisman − kurumlar vergisi, KDV hariç; Özet gibi Hesap Defteri'ni kullanmaz (yalnız oraya yazılmış harcama
  gidere girmez). Son 90 günde fatura yoksa ya da faturalar kullanıcıya kapalıysa gelir, üretimin satış karşılığıdır.
- İlk sürümdeki projeksiyon (ay sonu tahmini, "bugünkü hızla" ve "plana göre" 12 ay) r488'de kaldırıldı (aşağıda).
- "Kasa, alacak, borç" toplamı yalnız para, alacak ve borçtur; makine, stok, faturası kesilmemiş sevk ve ortakların parası girmez. Hesap Defteri'ndeki
  Virgo hesabı da girmez: o defter ödenmiş her gideri "Virgo ödedi" sayıp borca yazar, kendi kasamızdan ödenen gider iki kez düşülürdü.
- Özet ve maliyet yetkisi olan görür; kasa ve borç bölümleri ayrıca Kasa & Banka yetkisi ister. Rol sayfalarında ayrı seçilmez.
- Kod `index.html`'de "r485" başlığı altında (`kzVeri` hesap, `kzHtml` görünüm, `kzSvg` grafik, `KZ_SAYFA` rakamların hesap sayfaları).
  `test/kardurumu.js` denetliyor.
- Üst menü çubuğu yeni düğmeyle ikinci satıra düşmesin diye 1361–1620 px'te alan simgeleri ve bağlantı yazısı, 1310 px'in altında alan okları gizlenir.

### r486: yazı yerine rakam, "Güncel" — 28.12.2026'da yayınlandı, giriş doğrulandı

- Kullanıcının isteği: "daha rakamsal olsun, yazı az olsun, yok zarardayız yok şu, böyle detaylara gerek yok, nesnel ol; bir de Kasım sonu yazmışsın, şu an
  son hali olmamış, onu da isterim, Güncel diye gelsin mutlaka". İlk sürümdeki hüküm ("Şimdiye kadar zarardayız…") ve anlatım cümleleri kaldırıldı.
- **Bu sayfada kural:** cümle, hüküm ve "zarar" sözü yazılmaz; tutar ve işareti yazılır. Tanım (i) balonunda, hesap tıklanınca açılan penceredir. Test bunu
  denetler. Başabaş faturası ve "baştaki zarar hangi ay kapanıyor" satırları da kalktı (Başabaş Özet'te var).
- **Güncel** = işin başından bugüne: tamamlanan aylar + bu ay bugüne kadar. Özet'in "Genel toplam"ıyla aynı kayıtlar ve aynı vergi zinciri; bu ayın
  maaşı, kirası ve faizi ayın tamamıdır (r357'deki kullanıcı kararı), faturası bugüne kadardır. Ay başında bu yüzden düşer, ay ilerledikçe toparlar. Sabit
  Kıymet kartı yoksa makine kartının amortismanı da düşülür; Özet'in genel toplamı onu saymaz, fark oradan gelir.
- Dört bölüm: "Net kâr" (kartın satırları toplanınca net kâr çıkar), "Kasa, alacak, borç", "Gelen ve giden" (açılışta Güncel; önceki aylar seçilir),
  "Ay ay" (grafik ve açık duran rakam tablosu). Kartlar r488'de değişti.

### r487: "Elde kalan" — 29.12.2026'da yayınlandı, giriş doğrulandı

- Kullanıcının sorusu: "Tahminlerde vs amortismanlar eksi, aslında o para geri cebe gelmiyor mu?" Evet: amortisman kasadan çıkan para değildir, makinenin
  parası alırken çıkmıştır. Kullanıcı "Elde kalanı ekle" dedi.
- **Elde kalan = net kâr + amortisman, KDV hariç.** Kartların son satırı, ay ay tablonun sütunu; grafik kutusunda ve hesap pencerelerinde de yazar.
  Amortisman yoksa yazılmaz (net kârla aynıdır). Net kâr ve hesabı değişmedi.
- Aylık Kapasite'deki "Kasaya kalan nakit" ile aynı kuraldır; Özet'teki "Elde kalan" (r451) ay sonu tahminidir ve KDV'den kalanı da ekler. Kredi anaparası
  ve makine alımı düşülmez, bu paradan ödenir.
- Tablodaki "Toplam" sütunu "Toplam net kâr" oldu: yanına elde kalan gelince neyin toplamı olduğu belli olsun.
- Telefonda ay ay tablo (sayfada ve hesap pencerelerinde) sıkı yazılır: net kâr, elde kalan ve toplam yana kaydırmadan görünür, 360 piksellik ekranda da.

### r488: yalnız gerçekleşen rakamlar, tahmin ve plan yok — 29.12.2026'da yayınlandı

- Kullanıcının isteği: "plana göre gerçekleşen vs bunu yapmayalım direk neyse o olsun, bir planımız yok, planlanan denilen yer tahminden ibaret, orayı iptal
  edelim bence şimdilik" ve "sadece anlık değerler, gerçekleşenlere odaklan".
- Kalkanlar: ay sonu tahmini, "bugünkü hızla" ve "plana göre" 12 ay; hem kartlardan, grafikten ve tablodan, hem hesap pencerelerinden. "Gerçekleşen" gibi
  ayırıcı sözler de kalktı. "Şimdilik" dendiği için: geri istenirse kod r487'dedir (`kzGidis`, `V.B`, `V.L`, `V.P`).
- Kartlar: **Güncel** (başından bugüne) · **bu ay** · **geçen ay**. Tamamlanmış ay yoksa yalnız Güncel. Grafikte ve tabloda tamamlanan aylar ve bu ay var;
  az ay varken grafik dar, tablo yanında; aylar çoğalınca grafik genişler, tablo altına iner. Tek ay varken grafik çizilmez.
- **Bu sayfada kural:** yalnız kayıtlardan çıkan rakam yazılır; tahmin ve plan sözü sayfada ve hesap pencerelerinde geçmez, test denetler. Bordrosu ya da kira
  belgesi girilmemiş ayın maaşı ve kirası Özet'teki gibi personel kartından ve kira kaleminden gelir (r355 ve r357, kullanıcı kararı).
- "Faturası kesilmemiş sevk" kendi penceresini açar, "Ay sonu tahmini"ne gitmez. Özet'teki "Ay sonu tahmini" kartı ve Aylık Kapasite değişmedi.

### r489: elde kalan kartta büyük, net kârın sağında — 29.12.2026'da yayınlandı

- Kullanıcının isteği: "amortisman bizim cepten çıkmadığı halde neden çıkmış gibi, elde kalanı da büyük olarak sağda göster, altına + amortisman yaz ve hesaplar
  doğru mu kontrol et".
- Kartta iki büyük rakam var: solda net kâr, sağda elde kalan, altında "+ amortisman" ve tutarı. Dar kartta (telefonda bu ay ve geçen ay) alt alta. Elde kalan
  artık kartın son satırı değildir; rengi kendi işaretinden gelir. Amortisman yoksa kart eskisi gibi tek rakamdır. Hesap değişmedi.
- (i) balonu ve hesap pencereleri amortismanın neden düşülüp geri eklendiğini ve elde kalanın kasadaki para olmadığını yazar (müşteri henüz ödememiş olabilir).
- **Kontrolde bulunanlar** (hesap değiştirilmedi, kullanıcının kararına bırakıldı):
  - Alındığı yılın amortismanı tam yıldır (VUK) ve alış ayından aralığa bölünür: ekimde alınan makinenin ekim–aralık payı, sonraki yılın aylık payının dört
    katıdır. Yılın toplamı ve vergi doğrudur, ayların net kârı düşük görünür; elde kalan etkilenmez.
  - Karışık alış faturası (bir kısmı yatırım, bir kısmı gider): `ozetGiderKayitlari` faturanın tamamına ana türüyle bakar, `skBelgeKalemleri` kalem kalem bakar.
    Ana tür giderse yatırım kalemi hem gidere hem amortismana girer; ana tür yatırımsa gider kalemleri hiçbir yere girmez. Özet'i de etkiler. r490'da düzeltildi.

### r490: karışık alış faturasında her kalem kendi türüyle sayılır — 29.12.2026'da yayınlandı

- Kullanıcı r489 kontrolünde çıkan hata için "hatayı düzelt" dedi. Kural: **faturanın her kuruşu ya gidere ya amortismana girer, bir kez.** Muhasebe fişi ve sabit
  kıymet kartları zaten kalem kalemdi; geri kalanı onlara uyduruldu.
- `alisTurPaylari` faturanın gider türlerine düşen paylarını verir (KDV hariç, KDV, KDV dahil); `alisGiderPaylari` yatırım türlerini çıkarır. Bunları kullananlar:
  Özet gideri ve ona bağlı her şey (Kâr Durumu, başabaş, gider bütçesi, ay sonu tahmini), "kira belgesi var mı" kontrolleri (tahmini kira, takvim), 13 haftalık nakit,
  Finans raporu ve rapor oluşturucudaki gider türü sütunu. Yeni bir yerde `f.giderTuru` ile süzmek yerine bunlar kullanılmalı.
- Gider listelerinde karışık fatura tür başına bir satırdır, yanında "yalnız … kalemleri (faturanın tamamı ₺…)" yazar. Tek türlü ve kalemsiz faturada hiçbir rakam değişmez.
- Çeşidi "Sabit kıymet alımı" olup hiçbir kalemi yatırım türünde olmayan fatura eskisi gibi ne gidere ne amortismana girer: çeşit ile kalemin türü çelişir, hangisinin
  doğru olduğu bilinemez.
- `test/kardurumu.js` sekiz fatura örneğiyle denetler; Özet kazancı ile gelir tablosu arasındaki farkın değişmediğine de bakar.

### r491: "Kasa, alacak, borç"ta devreden KDV — 29.12.2026'da yayınlandı

- Kullanıcının sorusu: "Kâr Durumu'nda devreden KDV'ler dikkate alınıyor mu, onları geri alıyor muyuz, hesap doğru mu?" Net kâr KDV hariçtir ve doğrudur; devreden de KDV
  Beyanı zincirinde sonraki ayların KDV'sinden düşülüyordu. Eksik olan bu bölümdü: müşteri alacağı ve borçlar KDV dahil olduğu halde yalnız geçmiş ayların ödenecek
  KDV'si düşülüyordu. Makine alınan ayda toplam devreden KDV kadar düşük, satışı çok olan ayda bu ayın KDV'si kadar yüksek çıkıyordu. Kullanıcı "Devreden KDV'yi ekle" dedi.
- Üç satır (yalnız tutarı varsa yazılır): **+ Devreden KDV**, **− Bu ayın KDV'si**, **− Bu ayın KDV-2'si** (`kzKdv`). Rakamlar KDV Beyanı ve Vergi & SGK Ödemeleri'nin
  hesabıdır, yeni hesap yoktur. Ay bitince bu ayın KDV'si "Vergi ve SGK borcu"na geçer, toplam değişmez.
- **Kural:** KDV'li her belge toplamı yalnız KDV hariç tutarı kadar değiştirir. `test/kardurumu.js` bunu denetler.
- Net kâr, elde kalan ve Özet değişmedi. Devreden KDV para olarak gelmez, sonraki satışların KDV'sinden düşülür; (i) balonu ve hesap penceresi bunu yazar.
- **Kontrolde bulunanlar** (değiştirilmedi, kullanıcının kararına bırakıldı):
  - Alış iadesi (eksi tutarlı alış faturası) "Tedarikçi ve gider borcu"nu azaltmaz: `nakitDonusum` ve `k:kbf:odemebek` yalnız artı faturaları toplar, Cari Hesap
    (`cariDagitim`) ise iadeyi borçtan düşer. İadenin KDV'si zincire girdiği için toplam iadeyle artacağına KDV'si kadar azalır. r492'de düzeltildi.
  - Zincir ilk kayıtlı aydan sıfırla başlar: programdan önceki aylardan devreden KDV'yi girecek yer yoktur.

### r492: alış iadesi tedarikçi borcunu azaltır — 29.12.2026'da yayınlandı

- Kullanıcı r491 kontrolünde çıkan hata için "Alış iadesini düzelt" dedi. Tedarikçiye iade, eksi tutarlı alış faturasıdır; Cari Hesap (`cariDagitim`) onu borçtan
  düşüyordu, borcu toplayan üç yer ise yalnız artı tutarlı faturaları topluyordu: `nakitDonusum` (Kâr Durumu'ndaki "Tedarikçi ve gider borcu" ve borç günü),
  `ozetKasaFaturalar` (Kasa & banka ayrıntısı) ve `KAYNAK.kbf` (hesap sayfası). Üçü de artık `alisIadeleri` ve `alisIadeTL` kullanır.
- İade varsa Kasa & banka ayrıntısında ve hesap sayfasında "− Alış iadeleri" satırı çıkar, tıklayınca iadeler listelenir. İade borçtan büyükse satır "Tedarikçi avansı" olur.
- Borç günü ve nakit dönüşüm süresi de iade kadar değişir; son 90 günün alışı (akış) satış tarafındaki gibi iade düşülmeden kalır. İadesi olmayan işletmede hiçbir
  rakam değişmez. Net kâr değişmedi: iade gideri zaten azaltıyordu.

### r493: Ana Sayfa, programın açılış sayfası — 30.12.2026'da yayınlandı

- Kullanıcının isteği: "ekran açılır açılmaz dan diye her şey görünüyor, bir açılış ekranı olsun, Özet'e basınca Özet çıksın". Kutularını herkesin dizdiği ilk hâli
  beğenmedi (yayınlanmadı); diğer ERP'lerin açılış ekranlarını görüp "sen bunlardan miksle" dedi, denemeden sonra "yap bir deneyelim, olmadı alırız geri" dedi.
- **Karışım:** boş zemin ve ortada ad (metasfresh), büyük arama ve renkli sayfa simgeleri (Odoo), yalnız sayı yazan dört bekleyen iş kartı (SAP), makine sütunları
  (Carbon). Bu sayfada tutar yazmaz; kartın penceresinde tutarlar gizli açılır. Özet sayfası ve hiçbir hesap değişmedi.
- Kod: `m28_ana.js`. Simgeler `ANA_SIMGE` (çizim ve renk; olmayan sayfa menüdeki simgesiyle gri durur), rolün ilk düzeni `ANA_ILK`, kartlar `ANA_BEK` ve `ANA_LISTE`.
- **Arama tektir:** üst çubuktaki kutu Ana Sayfa'da ortaya (`#anaAra`) taşınır, başka sayfada yerine döner (`anaAramaYeri`). Ctrl+K, barkod okuyucu ve telefonun Ara düğmesi aynı kutudur.
- **Simgeler** kullanıcının kendi `kullanicilar` kaydında durur: `anaDuzen: 'ozet faturalar stok'` (boş metin "hepsini kaldırdım" demektir, alan yoksa rolün ilk düzeni
  gelir). İşlem geçmişine yazılmaz. Yetkisi olmayan sayfanın simgesi görünmez, düzende saklı kalır.
- **Atölye:** her makine bir sütun; açık iş emirleri `planMakineId` ve `planSiraKarsilastir` ile, yani Üretim Planı ve Operatör ekranıyla aynı sırada. Makinesi seçilmemiş
  işler ayrı sütundadır. Köprü bağlı makinede canlı durum, değilse duruş, bugünkü adet ya da son üretim yazar. Son bakılan görünüm cihazda hatırlanır (`ozerp_ana_gorunum`).
- **Yetki:** Ana Sayfa'yı Özet yetkisi olan görür. Yetkisi olmayan (Operatör gibi) eskisi gibi kendi ilk sayfasıyla açar.
- **Adres:** adres boşsa ya da tam `#ozet` ise (eski yer imi) yeni açılışta Ana Sayfa gelir. Yenileyince bulunulan sayfa kalır. Özet'i doğrudan açan bağlantı `#/ozet`'tir;
  "Yeni sekmede aç" ve "Sayfanın bağlantısını kopyala" bunu verir (`adresDis`, `yeniAcilis`).
- Üst menü: yeni düğmeye yer açmak için 1200 px'in altında Ana Sayfa yalnız simgesiyle durur, 980 px'in altında aralıklar daralır. Telefonun alt çubuğunda altı düğme var.
- **Geri almak için:** r493 değişikliği geri çevrilir (`git revert`), sürüm numarası bir artırılır. Kullanıcı kayıtlarındaki `anaDuzen` alanı eski sürümde okunmaz, zararı yoktur.
- `test/anasayfa.js` denetler; `test/calistir.js` ve `test/kopya.js` açılışta Özet yerine Ana Sayfa'yı bekler.

### r494: en dar telefonda alt çubuk — 30.12.2026'da yayınlandı

- r493'ten sonra GitHub testi 320 px'te "Ana Sayfa" yazısının düğmesinden 2 px taştığını buldu; orada yazı tipi daha geniş. 360 px ve altında
  "Ana Sayfa" düğmesi öbürlerinden biraz geniştir, Özet'in sayısı simgeye yakın durur. `test/anasayfa.js` artık 320 px'i geniş yazı tipiyle de dener.

### r495: Geri en fazla Ana Sayfa'ya kadar gider, logo Ana Sayfa'yı açar — 30.12.2026'da yayınlandı

- Kullanıcı: "Geri tuşu çok geri gidebiliyor, en fazla Ana Sayfa'ya gelince bitsin; logoya tıklayınca da Ana Sayfa gelsin". Ana Sayfa'ya dönmek geçmişe yalnız yeni bir
  satır ekliyordu; Geri onu geçip önceki sayfalara iniyordu.
- **Ana Sayfa geçmişin dibidir** (`dibeIn`, `dipKur`): menüden, simgeden, logodan, şeritten ya da Geri ile açılınca önceki sayfalar geçmişten düşer ve Geri düğmesi görünmez.
  Açık sayfalar şeridi değişmedi.
- **Tarayıcının / telefonun Geri'si** Ana Sayfa'da bir kez bildirim verir ("Bir kez daha Geri'ye basarsanız programdan çıkılır"), açık pencere varsa yalnız onu kapatır;
  ancak ikinci Geri programdan çıkar.
- Sayfa içindeki bağlantıyla (`href="#stok/…"`) açılan sayfada Geri düğmesi kapanıyordu; o satır da artık sıra numarası alır.
- **Logo** üst menüde ve telefonda Menü'nün başında düğmedir (`evGit`). Ana Sayfa'yı görmeyen rolde (Operatör gibi) kendi ilk sayfasını açar; o rolde Geri eskisi gibidir.
  Firma adı ve logosu girilmemişse yerinde OZerp yazar.
- `test/anasayfa.js` denetler (`geriDibi`).

### r496: Ana Sayfa'da Atölye panosu ve düzenlemesi — 30.12.2026'da yayınlandı

- Kullanıcı: "Ana Sayfa'da Atölye kısmı çok amatör görünüyor, daha mantıklı bir şey yapalım, düzenleme alanı olsun". r493'ün makine sütunları iş emri açılmayan
  makinede boş kalıyordu; adet ve gidişat görünmüyordu.
- **Sayılar** üstte: "Bugün üretilen", "Açık iş emri", "Fire · bu ay", "Duran makine". Açık iş emri yoksa ikincinin yerinde "Bu ay üretilen" durur. Düzenlemede on
  sayıdan seçilir (`ANA_SAYI`). Yeni hesap yoktur, rakamlar Özet'in ve ilgili sayfanın rakamıdır; tıklayınca o sayfa açılır. Tutar yazmaz.
- **Makine kartı:** durum (köprü bağlıysa canlı; değilse açık duruş, karttaki arıza ya da bakım, bugün kayıt var mı), üretim olan son günün adedi, son 14 günün çubukları,
  sıradaki iş ve sonraki işler. İşlerin sırası Üretim Planı'nınkiyle aynıdır. İş emri yoksa son parça yazar. Köprü ve iş emri olmadan da dolu durur.
- Kartın adedi makinenin yaptığı bütün operasyonları sayar (Özet › Makineler gibi), üstteki sayılar yalnız son operasyonu (Özet'in "Üretilen"i gibi). Çok operasyonlu
  parçada kartların toplamı üstteki sayıdan büyük olabilir.
- **Makine penceresi** (karta tıklayınca): bütün işleri, gün gün üretim ve fire, "Üretim gir" (makine seçili açılır), "Üretim Kayıtları".
- **"Atölyeyi düzenle":** sayı kaldır, ekle, taşı; makine gizle, geri getir, taşı; kartlarda ne görüneceğini seç; başa döndür. Taşıma simgelerdeki koddur (`ANA_IZG`):
  fare, ok tuşları, Delete, Esc. Telefonda yalnız noktalı tutamaktan taşınır, kartın kendisi sayfayı kaydırır.
- **Kayıt:** kişinin kendi `kullanicilar` kaydında `anaSayi`, `anaMakine` (`m3 m1 -m2`: sıra, eksi gizli demektir) ve `anaParca`. İşlem geçmişine yazılmaz. Alan yoksa ilk
  düzen gelir; sonradan eklenen makine sona gelir. Gizlenen makine üstteki sayılara girmeye devam eder.
- `test/anasayfa.js` denetler.

### r497: Aylık Kapasite'nin sonunda elde kalan; KDV ve amortisman düzeltmeleri — 30.12.2026'da yayınlandı

- Kullanıcı: "Aylık kapasitede hesap doğru mu, amortisman ve KDV'den gelen üzerine ekleniyor mu, bunlar yazılıyor mu?" Kontrolde çıkanlar için "Hepsini düzelt" dedi.
- **Tablonun sonu:** Net kâr, + Amortisman, + KDV'den kalan, = Elde kalan ("Kasaya kalan nakit" satırının yerine). Neden eklendiği satırda kısa yazar, hesabı "!" balonunda.
- **KDV'den kalan** = hesaplanan − indirilecek − devlete ödenecek (Özet'teki gibi). Devreden yokken 0'dır. Geçen aydan devreden (KDV Beyanı'ndan) yalnız içinde bulunulan ayda
  eklenir; başka ayda satırda "devreden KDV eklenmedi" yazar. Giderin KDV'si satışınkinden fazlaysa eksidir; önceden bu fark hiç düşülmüyordu.
- **Adet başı gider** hep ₺ sayılır. Kutuda ₺ yazdığı halde € fiyatlı üründe tutar kurla çarpılıyordu (40 → ₺2.214). O kutuya € yazılmış ürün varsa ₺ olarak yeniden yazılmalı.
- Adet başı giderin KDV'si (%20, `KP_DEGISKEN_KDV`) indirilecek KDV'ye girer; önceden ödenecek KDV o kadar fazla görünüyordu.
- **Amortisman** Özet ve Kâr Durumu ile aynı kaynaktan (`ozetAySonuAmortisman`): önce sabit kıymetler, hiç yoksa makine kartları. Bir sabit kıymet varsa makine kartındaki
  alış bedeli sayılmaz. `ozetAySonuAmortisman` da artık sabit kıymet varken o ay payı yoksa makine kartına dönmez (Kâr Durumu'ndaki `kzAmort` gibi).
- `test/kapasite.js` denetler.

### r498: ₺/$ siparişin faturası, iki cihazda kaybolan kayıt, 2027 maaşı — 30.12.2026'da yayınlandı

- Kullanıcı: "İlk üç hatayı düzelt" (piyasadaki ERP'lerle karşılaştırma raporunun ilk üç maddesi).
- **₺ / $ sipariş:** siparişin birim fiyatı kendi para birimindedir ama program onu € sayıp faturada yeniden kurla çarpıyordu (₺180.000'lik sipariş ₺ faturada ₺9.963.216).
  Fatura (hızlı form ve editör), irsaliyeden fatura, iade, cari risk, iş emri kârı, Raporlar, listeler ve CSV artık `belgePB` ile çevirir (`pbDonustur`, `belgeEuro`,
  `siparisKalanEuro`). Hızlı fatura siparişin para birimini önerir. Sipariş formuna Para birimi alanı geldi. € siparişlerde hiçbir rakam değişmez.
  Daha önce kesilmiş faturalar değiştirilmez.
- **İki cihaz:** stok hareketleri, işlem geçmişi, puantaj ve makine kontrolleri aylık tek belgede durur; her kayıt bütün ayı yeniden yazıyordu, aynı anda yazan iki cihazdan
  birinin satırı kayboluyordu. Şimdi satır satır yazılır: `docRef.degistir(fn)` belgeyi okur, değişikliği uygular, "arada başkası yazmadıysa" koşuluyla kaydeder, yazdıysa
  yeniden dener (belgenin içindeki rastgele iz `_s`, son sekiz iz `_sg`). Stok adedi ve ortalama maliyet de böyle: iki cihazın çıkışı ikisi de düşer. Yeni SQL gerekmez.
  Canlı bağlantı kopunca ekranda yazar; bağlanınca ve uykudan uyanınca yalnız değişen belgeler yeniden okunur (`xmin`).
- **Kapsamadığı:** aynı cari / sipariş kartını iki kişi aynı anda düzenlerse eskisi gibi sorulur ya da son kaydeden geçer. Düzeltme, bütün cihazlar r498'yi yükleyince tamamdır:
  r497'de açık kalan cihaz eski yolla yazar.
- **Maaş:** asgari ücret, vergi dilimleri ve asgari ücret desteği yıl yıl tutulur (`YIL_DEGER`, elle yazılan `config.sirket.yillar`). Önceden tek kutuydu: 2027 tutarı yazılınca 2026
  bordroları değişiyor, 2027 bunun %25 fazlasıyla hesaplanıyordu. Tanımlar › Vergi ve mevzuat › "Yıllık değerler"den düzeltilir; boşaltılan kutu programın değerine döner.
  2027: brüt ₺42.966 ve destek ₺2.270 açıklandı (desteğin şartları henüz yayımlanmadı); dilimler (240 / 500 / 1.900 / 6.700 bin) **tahmindir**, Resmî Gazete'de çıkınca yazılacak.
  Bordro ekranları tahmini söyler. SGK primi artık tavana kadar (brüt asgari ücretin 9 katı) hesaplanır.
- `beklenen.json`'da yalnız 13 haftalık nakit tahmini değişti: Ocak ve Şubat 2027 maaşı doğru değerlerle.
- `test/doviz.js`, `test/ikicihaz.js`, `test/maas.js` denetler.

### r499: aynı belge numarası iki kez verilmez — 31.12.2026'da yayınlandı

- Kullanıcı: "Belge numarasını düzelt" (karşılaştırma raporundaki beşinci hata).
- **Sorun:** sıradaki numara her cihazda ekrandaki sayaçtan hesaplanıyordu. İki kişi aynı anda sipariş / fatura / iş emri kaydedince ikisi de aynı numarayı alıyordu. Aynı
  hata tek cihazda da vardı: birkaç satırlı mal kabulde bütün lotlara ve giriş kontrollerine aynı numara veriliyordu.
- **Çözüm:** numara kayıt anında sunucuda ayrılır. Her tür için `sayaclar/<tür>` belgesinde son ayrılan numaralar durur; `kodAyir` bunu r498'deki `docRef.degistir` ile (arada başkası
  yazmadıysa) yazar, başkası aldıysa bir sonrakine geçer. Bütün kayıt yolları `kodluKaydet(tür, kaydet)` kullanır; kayıt yazılamazsa numara geri bırakılır, silinen son faturanın
  numarası da. Yeni SQL gerekmez. Listede bulunan numara sayaç geride kalsa da verilmez.
- **Formda görünen numara öneridir:** cari ve stok kartında form açıkken başkası o kodu aldıysa kayıtta sıradaki kod verilir ve bildirimde yazar. Elle yazılan kod olduğu gibi kalır.
- **Gider pusulası** numarası kayıt sayısından hesaplanıyordu (biri silinince aynı numara yeniden veriliyordu); artık Tanımlar › Kod & numara parametreleri'nde kendi sırası var (`gp`).
- Tanımlar › Kod & numara parametreleri yalnız değiştirilen kutuyu yazar: sayfa açıkken başka cihazın ilerlettiği sayaç geri alınmaz.
- Özet › Uyarılar › Veri sağlığı "Mükerrer kayıt" artık bütün numaralı belgelere bakar (önceden fatura ve stok kodu). Eski çift numaralar kendiliğinden değiştirilmez.
- Sessizce başarısız olan bazı kayıtlar (hızlı iş emri, kritik stok talebi, muhasebe fişi…) artık hatayı söyler; aynı düğmeye çift basmak iki kayıt açmaz.
- **Kapsamadığı:** r498 ve öncesinde açık kalan cihaz numarayı eski yolla alır; düzeltme bütün cihazlar yeni sürümü yükleyince tamamdır. Bağlantı tam numara ayrılırken koparsa
  arada bir numara boş kalabilir.
- `test/numara.js` denetler.

### r500: her yerde arama, kayıt sağda açılır — 31.12.2026'da yayınlandı

- Kullanıcı: "Bir arama çubuğuna ne yazarsak her yerde arasın; sadece fatura değil, faturanın içindeki satırda bile. Alış faturası, satış vs. tıklayınca sağda görüntü açılsın,
  hareket fişi görünsün."
- **Arama:** kutu artık belgelerin satırlarına ve bütün yazılı alanlarına bakar: kalemin adı, açıklaması, tutarı, lotu; plaka, sözleşme no, not… Yeni aranan türler: kur farkı, vergi
  ödemesi, virman, kredi, teminat mektubu, fason, fiyat, ölçü aleti, sabit kıymet, bakım, duruş, vardiya devri, İSG, üretim ve stok hareketi. Tutar noktalı ya da noktasız yazılabilir.
- **Liste:** en iyi eşleşme üstte (kart, belge no, firma; sonra alanlar, sonra satırlar), üretim ve stok hareketi en sonda. Üstteki düğmeler türe süzer ve kaç tane bulunduğunu yazar.
  Belgenin içinde bulunduysa bulunan satır sonucun altında yazar.
- **Sağdaki kayıt** (`m29_fis.js`): sayfa değişmez, liste açık kalır. Belgenin alanları, satırları (bulunan işaretli), toplamı ve kalanı, bağlı kayıtları, stok hareketleri ve muhasebe
  fişi; caride hesap, stokta kart hareketleri. İçindeki bağlantılar aynı yerde açılır, ‹ geri döner. Panel yalnız gösterir: "Düzenle" ve "Sayfasında aç" eski yola gider.
  1000 px'ten dar ekranda tam ekrandır; Geri önce onu kapatır.
- **Yetki:** kişinin göremediği sayfanın kaydı ne listede ne panelde çıkar. Kartlardaki maliyet ve maaş alanları kimsede aranmaz, panelde yazmaz; bordro, avans ve izin kayıtları aramada yoktur.
- Barkod ve QR okuma değişmedi: tam numara kaydın kendi sayfasını açar. Kutuya yazıp Enter'a basınca kayıt sağda açılır, yazı seçili kalır (sonraki okutma eskinin yerine yazılır).
- Programın kendi yazdığı muhasebe fişleri ayrı sonuç olarak çıkmaz, belgesinin panelinde görünür.
- Dizin kutuya girilince arka planda hazırlanır ve liste değişmedikçe yeniden kurulmaz.
- `test/arama.js` denetler.

### r501: giriş hesapları görünür, "çıkış" yalnız o cihazı kapatır — 02.01.2027'de yayınlandı

- Kullanıcı: "Sunucu yetkisine başla". İlk adım: kimin hangi Supabase hesabıyla girdiği bilinmeden rol sunucuda kişiye bağlanamaz. Giriş yolu bu sürümde değişmez.
- Kişi "Kim kullanıyor?" ekranından geçince cihazdaki hesabın e-postası kendi kaydına yazılır (`kullanicilar.hesaplar = { e-posta: { g: gün, s: sürüm } }`, `hesapKaydet`).
  Haftada bir ya da yeni sürümde yenilenir; üç aydır kullanılmayan hesap düşer. Yazılamazsa giriş etkilenmez. İşlem geçmişine yazılmaz.
- Kullanıcılar ekranı: her satırda hesabı ve son giriş günü. Listenin altında hesabı henüz görülmeyenler, farklı rollerin ortak kullandığı hesap, rolü seçilmemiş kullanıcı.
- **"çıkış":** Supabase kütüphanesinin kendi hâli (`signOut()`) aynı hesabın açık olduğu **bütün** cihazların oturumunu kapatır. Bir cihazda çıkış yapılınca aynı e-postayı kullanan
  ötekiler en geç bir saat içinde e-posta girişine düşüyordu. Artık yalnız o cihaz çıkar (`scope: 'local'`). r462 / r463 yayınındaki "giremiyoruz" şikâyetinin nedeni bu olabilir;
  o sürümler taklit bulutta bütün rollerle denendi, programda kilitlenme bulunamadı.
- `test/hesap.js` denetler.

### r502: rol yetkileri veritabanında da uygulanır — 02.01.2027'de yayınlandı (betik kurulana kadar yetkiler değişmez)

- Kullanıcı: "Sunucu yetkisine başla". r462 / r463'teki ilk deneme "diğer kullanıcılar giremiyor" diye geri alınmıştı; bu yüzden giriş yolu bu kez **hiç değişmez**:
  Supabase hesabı → "Kim kullanıyor?" → parola. Betik (`supabase/yetki.sql`) kurulana kadar program eskisi gibi çalışır; adımlar `supabase/README.md`.
- **Yetki hesaba bağlanır, kişiler hesaba:** `kullanicilar.epostalar` (yalnız yönetici yazar). r501'in kaydettiği hesaplar yalnız öneridir; yönetici Kullanıcılar ekranında tek
  onayla bağlar. Ortak hesap (atölye tableti) bağlı kişilerin yetkisini birden alır. Listede yalnız o hesabın kişileri görünür, "Başka hesapla gir" düğmesi vardır.
- **Kimse sessizce dışarıda kalmaz:** betik, hesabı bağlı olmayan kullanıcı ya da kimseye bağlı olmayan kullanılan hesap varsa adlarını yazıp hiçbir şeyi değiştirmeden durur.
  Bağlı olmayan hesapla girilirse ne yapılacağını söyleyen ekran çıkar. Son yöneticinin hesabı kaldırılamaz.
- **Açık sayfalar:** betik program açıkken kurulur ya da geri alınırsa, rol / yetki / bağlantı değişirse sayfa yetkisini kendisi yeniler. r502'den eski açık sayfa kayıt yapamaz,
  "sayfayı yenileyin" der (istek başlığında program sürümü).
- **Alanlar:** genel / satis / para / yonetici. Maaş ve telefon `personelOzel`, para ayarları `configOzel` belgesine ayrılır; program okurken birleştirir (`OZEL_ALANLAR`, `birlesik`).
  Kapasite planının üretim kısmı `kapasiteUretim` adıyla herkese gelir: Özet'teki plan yüzdesi ve Kapasite Doluluk bütün rollerde aynı kalır.
- İşlem geçmişini sunucu yazar (`gecmisYaz` → `ozerp_gecmis_ekle`); internet yoksa satır bekler. Belge akışı yalnız rolün açabildiği sayfaların belgelerini gösterir.
- **Denemede bulunan:** betik birisi kayıt yaparken çalışınca ikisi birbirini kilitleyebiliyordu; betik artık önce tabloyu ayırır, kayıt yapan birkaç saniye bekler.
- Geri alma: `supabase/yetki-geri-al.sql`. `test/yetki/` (üç test) ve `test/hesap.js` denetler; GitHub'da `yetki` işi her push'ta çalışır.
- Yeni sayfa ya da yeni kayıt türü eklenince: para / satış bilgisiyse `ozerp_alan` (yetki.sql) ve `test/yetki/alan.js` birlikte güncellenir, `test/yetki/sayfa.js` farkı gösterir.
