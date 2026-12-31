# OzERP otomatik testleri

Program, gerçek veriye hiç dokunmadan örnek bir fason atölyenin 13 aylık kayıtlarıyla açılır. Saat 08.12.2026 10:00'da (İstanbul) sabittir.
Test şunlara bakar:

1. **Hesaplar değişti mi?** `olcumler.js`'deki her ölçüm (Özet kartları, dönem şeridi ve çalışma günü, ay sonu tahmini, kaç günlük iş olduğu, kasa, KDV, vergi borçları, gelir tablosu,
   açık alacaklar, stok, kredi…) program içinde hesaplanır ve `beklenen.json` ile karşılaştırılır.
2. **Bir ekran bozuldu mu?** Menüdeki bütün sekmeler sırayla açılır. Sayfa hatası, konsol hatası ya da ekrandaki hata kaydı varsa test başarısız olur.
3. **Tıklama ve sağ tık çalışıyor mu?** Satış faturasına tıklayınca kart açılır (önizleme açılmaz), sağ tık menüsündeki "Önizle" önizlemeyi,
   çift tıklama düzenlemeyi açar. Her sekmede kayda, tablo satırına, belge bağlantısına, sayfa ve bölüm başlığına sağ tıklanır;
   tarayıcının menüsü yerine programın menüsü açılmazsa test başarısız olur.
4. **Kasa & banka grafiği doğru mu?** Bakiye grafiğinde toplamın bugünkü değeri Özet'teki "Kasa & banka" ile, her hesabın son noktası
   hesabın bakiyesiyle aynı olmalı. Grafiğin üzerine gelince günün ipucu çıkmalı, bir güne tıklayınca aşağıdaki tabloda yalnız o günün hareketleri kalmalı.
5. **Rakamın "nereden geldi, nasıl hesaplandı" sayfası tutuyor mu?** Her sekmede ve Özet kartlarının ayrıntılarında tıklanabilen rakamlar toplanır,
   her birinin kaynak sayfası (ve o sayfadan açılan alt sayfalar) açılır. Sayfa açılmazsa ya da ekrandaki rakam sayfanın formülünde yoksa
   (±1 ₺ farkla) test başarısız olur. Özet › Gider › Maaş › bir satır › Geri tıklamasının çalıştığına da bakılır.
6. **CNC programı (CAM) doğru mu?** Ölçüsü bilinen parçalar (`test/cam/*.step` ve bir DXF) yüklenir; okunan ölçüler, NC satırları ve benzetim
   sonucu denetlenir. Sonra doğru program bilerek bozulur (ölçü, nokta, hızlı dalma, F, G40…); benzetim yakalamazsa test başarısız olur.
   Resimden okuma da burada sınanır: servis yerine sabit bir yanıt verilir; ölçü tablosuna çevirme, tutmayan ölçülerin soru olarak çıkması ve
   onay verilmeden programın indirilememesi denetlenir. Resmin ne kadar doğru okunduğu burada **ölçülmez** (gerçek servise bağlanılmaz).
   CAD programından çıkmış PDF'ler ise gerçekten okunur (`test/cam/*.pdf`; ölçüleri bilinen, üç ayrı PDF üreticisinden çıkmış çizimler).
   Okunan ölçüler, her satırın dayanağı (yazılı / hesap / ölçüldü), yazıyla çizimin tutmadığı yerlerin söylenmesi, taranmış ve yazısı çizgiye
   çevrilmiş PDF'lerin geri çevrilmesi denetlenir. PDF okuyucu (pdf.js) `test/node_modules`'ten gelir; `test/package.json`'daki sürüm
   `index.html`'deki `CAM_PDFJS` ile aynı olmalıdır.
   Beş kanallı bir soket elle girilir (r469): iç ve dış kanalların hepsinin operasyona girdiği, resimde her operasyonun adının yazdığı ve yazıların
   üst üste binmediği, işlenemeyen yerlerin (alın kanalı, 0,8 mm kanal, arka taraf) listelendiği, süre tablosunun çevrime eşit çıktığı denetlenir.
   Son adımda G1/2" soket taretteki takım listesiyle işlenir (r470): U matkap, 55° boru dişi, çubuk çekme, 1 m'den 25 adetlik döngü ve sürenin
   bir parçaya ait olduğu denetlenir. Çekme satırları da bozulur (yanlış boy, dönen mil, açık kalan pens, unutulan G99, fazla tekrar). Ölçülen
   çevrimle karşılaştırma, takım listesinin makineye kaydı ve eski kaydın metninin korunması da burada sınanır. Pens M kodları örnektir.
   Önceki adımlar genel takımlarla çalışır; taret listesi o sırada boşaltılır.
   Kesme değerlerinin (Vc, f) sizin takımınıza uygunluğu burada **ölçülmez**; onlar başlangıç önerisidir.
7. **CNC canlı izleme doğru mu?** (`cnc.js`) Gerçek makine yerine sahte köprü verisi verilir. Durumlar, günün toplamları, duruşların birleşmesi,
   nedenin Duruş Kayıtları'na bir kez yazılması, bitişin kendiliğinden yazılması ve üretim girişine aktarılan adet denenir.
   Köprü susunca hiçbir makine "çalışıyor" görünmemelidir. Örnek veri açıkken hiçbir kayıt yazılmamalıdır. Bağlantı formunda önerilen IP,
   makineye girilecek değerler ve aynı IP'nin iki makineye verilememesi de denenir (r473).
8. **Uzun listeler eksiksiz mi?** (`liste.js`) Listelerin önce yalnız ilk 100 satırı çizilir (r471). Aramanın, sayacın, toplam satırının,
   CSV'nin ve kayda gitmenin çizilmemiş kayıtları da kapsadığı, kaydırınca hepsinin geldiği denetlenir. `surum.json` ile `index.html`'deki
   sürüm numarası da burada karşılaştırılır: **yeni sürümde ikisi birlikte artırılır**, yoksa "Yeni sürüm yayınlandı" bildirimi yanılır.
9. **Görünüm tek dilde mi?** (`tasarim.js`, r472) Yazı boyutu, köşe, gölge ve renkler yalnız `index.html`'in başındaki `:root` değişkenlerinden
   gelmeli (kâğıda basılan çıktılar hariç). Bir sayfada en çok bir mavi (ana) düğme olmalı; düğmelerde emoji değil çizgi simge kullanılmalı;
   para işaretli tutar tam sayı ya da iki haneli yazılmalı. Yalnız stil kuralları için: `node test/tasarim.js`.
10. **Listeler sade ve telefonda okunur mu?** (`telefon.js`, r474) Tarihin ekranda yazdığı gibi arandığı, liste yeniden çizilince kaydırma yerinin
   korunduğu, "Görünüm" ve "İndir" menülerinin çalıştığı, satırın sağ tık menüsünde sayfa düğmelerinin bulunduğu denenir. 390 × 844 telefon
   ekranında ilk bakışta en az 6 fatura tutarıyla görünmeli, seçim çubuğu ekranda kalmalı, hiçbir liste sağdan taşmamalı. Hiçbir sayfada
   2026-12-07 biçiminde tarih kalmamalı: ekrana yazılan tarih `kvTarihTR` ile çevrilir.
11. **Geri dönünce kaldığı yer duruyor mu?** (`gezinme.js`, r476) Bilgisayarda ve telefonda sayfa kaydırılır, başka sayfaya geçilir ve Geri'ye basılır:
   kaydırma, tablo kutusunun yeri, arama, süzgeç ve açık kayıt aynı olmalı. Menüden açılan sayfa baştan başlamalı. Açık form varken Geri yalnız formu
   kapatır. Bilgisayarda üst çubuk her sayfada menünün hemen altında kalmalı, gidilen kayıt çubuğun altında kalmamalı.
12. **Açık sayfalar şeridi ve kısayollar çalışıyor mu?** (`serit.js`, r477) Şeritten dönülen sayfa bırakıldığı gibi açılmalı; ×, orta tık, Alt+W ve sağ tık
   kapatmalı; onuncu sayfada en uzun süredir bakılmayan düşmeli. Alt+1…9, Alt+N, / ve ? denenir; yazı yazarken ve pencere açıkken çalışmamalı.
   İzinli olmayan sayfa şeritte görünmemeli, başka kullanıcı girince şerit boş başlamalı. Üst çubukta arama yapmak sayfayı kaydırmamalı.
13. **Geniş ekranda kayıt listenin sağında açılıyor mu?** (`yanyana.js`, r478) Satıra tıklanınca kayıt sağda açılmalı, liste yerinden oynamamalı. Başka satır, ‹ ›,
   ↑ ↓ kaydı değiştirmeli; ×, Esc ve aynı satır kapatmalı. Daralan listede gizlenen sütunların değeri kaydın altında yazmalı. Çift tık düzenlemeyi açmalı.
   Canlı veri gelince, Geri'ye basınca ve kayda gidince doğru kayıt açık olmalı; canlı veriden sonra oklar çalışmaya devam etmeli. Dar pencerede kayıt eskisi gibi satırın altında açılmalı. Bütün tablo listelerinde,
   farklı yazı tipleriyle de denenir: liste sağa taşmamalı.
14. **Program cihazdaki son verilerle açılıyor mu?** (`kopya.js`, r479) Yayındaki adres ve bulut veritabanı taklit edilir (`bulut.js`; istekler dışarı çıkmaz).
   Kopya yalnız "beni hatırla" ile giren yöneticide durmalı. Çıkışta, rol, parola ya da hesap değişince, kullanıcı silinince ve atölye modunda silinmeli.
   Program önce cihazdaki veriyle, sonra güncel veriyle çizilmeli. Güncel veri gelene kadar 60'tan fazla sayfa gezilirken hiçbir yazma isteği gitmemeli,
   kayıt formu açılmamalı. Kendiliğinden çalışan işler (kur gibi) güncel veriden sonra çalışmalı. Bağlantı yokken son veriler saatiyle görünmeli.
15. **Yavaş internette program açılıyor mu?** (`program.js`, r480) `sw.js`, küçük bir taklit programla ve yavaşlatılabilen yerel bir sunucuyla denenir:
    yanıt ya da dosya 1,5 saniyede gelmezse, sunucu hata verirse ya da internet yoksa cihazdaki son sürüm açılmalı, yenisi arkada inip sonraki
    açılışta gelmeli, yarım inen dosya saklanmamalı.
16. **Gece modu okunuyor mu?** (`gece.js`, r483) Üst çubuktaki düğme koyu renklere geçirir. Menüdeki her sayfada yazının zeminiyle karşıtlığı
    ölçülür; 4,5'in altında kalan yazı hatadır (pasif düğme ve bilerek soluk yazılanlar hariç). Önizleme kâğıdı ve yazıcı çıktısı beyaz kalmalı.
17. **Üretim ve duruş grafikleri doğru mu?** (`grafik.js`, r484) Üretim Kayıtları'nda her günün, haftanın ve ayın çubuğu Özet'teki üretimle (adet ve ₺) aynı olmalı;
   ara operasyon ve birkaç günlük kayıtla da denenir. Süzülen listenin adedi ve firesi grafiğin toplamıyla tutmalı. Çubuğa tıklayınca liste o döneme
   süzülmeli, yeniden tıklayınca önceki seçime dönmeli. Ürün rengi süzgeçle değişmemeli, tutar yetkisi olmayan ₺ görmemeli. Duruş Kayıtları'nda toplam
   süre kayıtlarla aynı olmalı. Klavye ve telefonda iki dokunuş da denenir.
18. **Kâr Durumu doğru mu?** (`kardurumu.js`, r485–r492) Tamamlanan her ay ve bu ayın bugüne kadarı Özet'in kazanç ve vergi hesabıyla aynı olmalı ("Güncel" =
   Özet › Genel toplam). Kartlar, listeler ve ay ay tablo ekranda göründüğü gibi toplanınca son rakamı vermeli, her rakam kendi hesap sayfasında geçmeli.
   Yalnız gerçekleşen rakamlar vardır: "tahmin", "plana göre" gibi sözler ne sayfada ne hesap pencerelerinde geçmeli; (i) balonları dışında cümle ve hüküm
   ("zarardayız" gibi) olmamalı. Bugün kesilen fatura Güncel'e ve bu aya hemen girmeli, geçen ayı değiştirmemeli. Amortisman varken (makine kartından ve
   Sabit Kıymet kartından denenir) elde kalan = net kâr + amortisman olmalı. Karışık alış faturasında (r490) her kalem kendi türüyle bir kez sayılmalı:
   gider + yatırım = faturanın tamamı, muhasebeyle fark oluşmamalı. "Kasa, alacak, borç"ta (r491) KDV'li her belge toplamı yalnız KDV hariç tutarı kadar
    değiştirmeli (alış, makine, satış, tevkifatlı alış, alış ve satış iadesi; bu ay ve geçen ay), ay dönünce toplam aynı kalmalı. Alış iadesi (r492) borcu
    Cari Hesap'taki kadar azaltmalı. Telefonda net kâr, elde kalan ve toplam yana kaydırmadan görünmeli; GitHub'daki
   yazı tipi daha geniştir, orada takılırsa tablo gerçekten dardır. Grafik fareyle, klavyeyle ve dokunarak denenir. Maliyet yetkisi olmayan sayfayı
   görmemeli, Kasa & Banka'yı görmeyen kasa bölümlerini görmemeli. Geçmişi bir ay olan, ekside başlayan, yalnız bu ayı olan ve hiç kaydı olmayan
   işletmeyle de denenir. Yalnız Hesap Defteri'ne yazılan harcama ve oradaki Virgo borcu rakamları değiştirmemeli; Giderler'e girilen ortak harcaması
   kârdan düşmeli.
19. **Ana Sayfa doğru mu?** (`anasayfa.js`, r493) Sayfada tutar yazmamalı; bekleyen iş sayıları Özet'le aynı olmalı, penceredeki tutarlar gizli açılmalı. Arama kutusu tek
   olmalı: Ana Sayfa'da ortada, başka sayfada üst çubukta. Simgelerde kaldır, ekle, başa döndür, ok tuşu, Delete, Esc, fare ve parmakla taşıma denenir. Yetkisiz simge, kart ve
   Atölye görünmemeli. Atölye'de sıra Üretim Planı'yla aynı, kalan adet doğru olmalı. Düzen yalnız kişinin kendi kaydına yazılmalı ve başka cihazda aynı gelmeli. Boş adres
   ve `#ozet` Ana Sayfa'yı, `#/ozet` Özet'i açmalı; yenileyince sayfa değişmemeli. Özet'i görmeyen Operatör kendi sayfasıyla açmalı.
   Geri en fazla Ana Sayfa'ya kadar gitmeli (menüden, logodan, bağlantıyla, 60 sayfa gezdikten sonra); logo Ana Sayfa'yı açmalı (r495).
   Atölye panosunda (r496) sayılar Özet'le, çubuklar üretim kayıtlarıyla aynı olmalı; birkaç günlük kayıt günlere bölünmeli. Makine penceresi, gecikme, duruş ve yetki denenir.
   Düzenlemede sayı ve makine kaldırılır, eklenir, taşınır (fare, ok tuşu, telefonda yalnız tutamaktan), başa döndürülür; bozuk kayıt sayfayı bozmamalı.
20. **Aylık Kapasite doğru mu?** (`kapasite.js`, r497) Net kâr, KDV ve elde kalan burada ayrıca elle hesaplanır ve ekrandaki tabloyla karşılaştırılır. Tablonun son
   satırları toplanınca elde kalan çıkmalı: net kâr + amortisman + KDV'den kalan. Adet başı gider € fiyatlı üründe de ₺ sayılmalı, KDV'si indirilecek KDV'ye girmeli.
   Amortisman Özet ve Kâr Durumu'yla aynı olmalı. Geçen aydan devreden KDV yalnız içinde bulunulan ayda eklenmeli, başka ayda eklenmediği satırda yazmalı.
21. **İki cihaz birbirinin kaydını siliyor mu?** (`ikicihaz.js`, r498) Aynı taklit buluta bağlı iki pencere aynı anda stok hareketi, puantaj ve işlem geçmişi yazar:
   bütün satırlar kalmalı, stok adedi iki hareketi de saymalı. Yanıtı kaybolan istek iki kez sayılmamalı, kart yazılamazsa hareket de kalmamalı. Canlı bağlantı
   kopup gelince ve uykudan uyanınca kaçan değişiklikler gelmeli, yalnız değişen belgeler indirilmeli. Tek senaryo: `SENARYO=<ad> node test/ikicihaz.js`.
22. **₺ ve $ sipariş doğru faturalanıyor mu?** (`doviz.js`, r498) Aynı siparişin ₺, $ ve € hâli; listede, hızlı faturada (üç para biriminde), editörde, irsaliyede, iadede ve
   kaydedilen faturada (belge, € ve ₺ karşılığı) denenir.
23. **Maaş kendi yılının değerleriyle mi?** (`maas.js`, r498) 2027 asgari ücretlinin brütü ve işveren maliyeti açıklanan tabloyla aynı olmalı; Tanımlar'da 2027'yi değiştirmek
   2026 bordrosunu değiştirmemeli, eski sürümün tek kutusuna yazılmış tutar doğru yıla sayılmalı, SGK primi tavanı aşmamalı.
24. **Aynı belge numarası iki kez veriliyor mu?** (`numara.js`, r499) Birbirinin kaydını görmeyen iki cihaz aynı anda sipariş, fatura, iş emri, lot, muhasebe fişi ve cari kartı
   açar: hepsi ayrı numara almalı. Bir mal kabulün her satırı ayrı lot almalı. Kaydedilemeyen ve silinen belgenin numarası yeniden kullanılmalı, elle yazılan numara korunmalı,
   Tanımlar'da geri alınan sayaç dolu numarayı atlamalı. Tek senaryo: `SENARYO=<ad> node test/numara.js`.
25. **Arama her yere bakıyor mu?** (`arama.js`, r500) Faturanın, teklifin, muhasebe fişinin satırında ya da plaka gibi bir alanda yazan şey aranınca o belge bulunmalı ve
   nerede bulunduğu yazmalı. Sonuca tıklanınca sayfa değişmeden kayıt sağda açılmalı: satır işaretli, toplam doğru, muhasebe fişi denk. Aranan her türden bir kayıt açılır,
   "Sayfasında aç" onu bulmalıdır. Maliyet, maaş ve yetkisi olmayan sayfanın kaydı çıkmamalı. Telefonda tablolar kesilmemeli, Geri önce kaydı kapatmalı.
26. **Kim hangi hesapla giriyor?** (`hesap.js`, r501) Giriş yapan kişinin Supabase hesabı kendi kaydına yazılmalı (haftada bir), işlem geçmişine yazılmamalı. Kullanıcılar
   ekranı hesabı görülmeyen kişiyi, farklı rollerin ortak kullandığı hesabı ve rolü seçilmemiş kullanıcıyı söylemeli. "çıkış" yalnız o cihazın oturumunu kapatmalı.
   r502: sunucu yetkisi kurulu değilken giriş değişmemeli; yönetici görülen hesapları tek onayla kişilere bağlamalı, herkes bağlanınca kurulum betiği verilmeli.

**Sunucu yetkisi** (`test/yetki/`, r502) ayrı denenir; boş bir PostgreSQL gerekir (`PGHOST`, `PGUSER`, `PGPASSWORD`), gerçek veriye bağlanmaz. Kendi veritabanlarını
(`ozerp_yetki_test`, `ozerp_yetki_uu`) silip yeniden açar. Hepsi birden: `cd test && npm run yetki`.
- `sql.js` `supabase/yetki.sql`'i Supabase taklidiyle kurar: eksik varken hiçbir şey değiştirmeden duruyor mu, birisi kayıt yaparken çalışınca ikisi de tamamlanıyor mu,
  her rol yalnız kendi alanlarını mı görüyor, neyi ekleyip değiştirip silebiliyor, geri alınca kurallar ve veri birebir eski hâline dönüyor mu. SQL'deki kurallar programdaki
  varsayılan yetkilerle (`alan.js`) karşılaştırılır.
- `uctan-uca.js` programı gerçek Supabase kütüphanesiyle, sekiz cihazda sekiz rolle açar. Betik **sayfalar açıkken** kurulur: herkes yeniledikten sonra parolasız içeride mi,
  ortak tablet, bağlanmamış hesap, yeni çalışan, rolü değişen ve hesabı kaldırılan kişi ne görüyor, geri alınca herkes giriyor mu.
- `sayfa.js` (PostgreSQL gerekmez) her sayfayı yalnız o sayfayı gören bir rolle iki kez açar: tam veriyle ve sunucunun o role göndereceği veriyle. Yazılar aynı olmalı.
  Sayfanın kayıtlarından bir kısmı sağdaki panelde de (r500) açılıp aynı yolla karşılaştırılır.
  Yeni bir sayfa para ya da satış bilgisi gösteriyorsa burada fark çıkar.

**Köprü programı** (`node test/kopru.js`, yaklaşık 15 sn) ayrı denenir: taklit bir Fanuc kontrolü, sinyal modülü ve OzERP (`kopru-taklit.js`) ile okuma,
parça sayımı, gece yarısı, internet kesintisi, yanlış anahtar ve menü denenir. Rastgele üretilen üçer günlük senaryolarda köprünün saydığı adet ve
süreler, saniye saniye tutulan ayrı bir hesapla karşılaştırılır. `node test/kopru-taklit.js` tek başına taklit bir Fanuc açar.
GitHub'da aynı test `--kur` ile çalışır: köprü hizmet olarak kurulur, kapatılınca yeniden başladığına bakılır, kaldırılır. Linux'ta her push'ta (`test.yml`),
Windows ve Mac'te yalnız köprü dosyaları değişince (`kopru.yml`). GitHub boş Mac bulamazsa çalışma başarısız sayılmaz, "Mac denemesi yapılamadı" uyarısı yazar
(`kopru-mac.sh`); köprüyü yayınlamadan önce bu uyarıya bakın. Mac'te test gerçekten başarısız olursa çalışma da başarısız olur.
`--kur`'u kendi bilgisayarınızda çalıştırmayın; kurulu köprüyü kaldırır.

GitHub'da her push'ta ve pull request'te kendiliğinden çalışır (Actions › Test). Başarısız olursa her sekmenin ekran görüntüsü indirilebilir.

## Bilgisayarda çalıştırma

```bash
cd test && npm install && npx playwright install chromium && cd ..
node test/calistir.js
```

- Tam test yaklaşık yedi dakika sürer. `--parca 1/3`, `--parca 2/3` ve `--parca 3/3` ayrı pencerelerde aynı anda çalıştırılırsa aynı denetimler daha kısa sürede biter.

- `node test/sunucu.js` komutu programı örnek veriyle http://localhost:8095/ adresinde açar (elle bakmak için). Ekranın üstünde TEST ORTAMI yazar.
- Bir hesabı **bilerek** değiştirdiyseniz `node test/calistir.js --guncelle` beklenen değerleri yeniden yazar. Kaydetmeden önce
  `git diff test/beklenen.json` ile neyin değiştiğine bakın. Fark beklediğiniz gibi değilse hata vardır.

## Örnek veri (`ornek-veri.js`)

3 makine, 9 personel, 4 müşteri, 2 tedarikçi, 3 mamul ve 3 hammadde. Kasım 2025'ten bugüne günlük üretim, haftalık sevk ve fatura,
tahsilat, alış, gider, maaş, KDV ve geçici vergi ödemeleri, bir makine kredisi, duruşlar, stok hareketleri ve kalite ölçümleri var.
Testlerin yakalaması için bilerek konmuş durumlar dosyanın başında yazılıdır. Örnekler: Müşteri A hep geç öder, CNC Torna 2 sık arızalanır,
Kasım elektriği olağandışı yüksektir, Ø40 çubuk temin süresinden önce biter.

## Mali müşavirin doğruladığı örnekler (`musavir.json`)

`beklenen.json` programın bugünkü sonucunu saklar. Program baştan yanlış hesaplıyorsa test bunu göremez.
Bunu yakalamak için mali müşavirin kendi hesapladığı sonuçlar `musavir.json`'a elle yazılır. `--guncelle` bu dosyaya dokunmaz.
Program tolerans dışında farklı bir sonuç verirse test başarısız olur.

```json
[
  {
    "ad": "Ocak 2026 bordrosu, net 40.000 ₺",
    "kaynak": "Müşavir bordrosu, 01/2026",
    "ifade": "personelAyBordroTL({ netMaasTL: 40000, iseGiris: '2024-01-01' }, '2026-01')",
    "beklenen": { "brut": 0, "maliyet": 0 },
    "tolerans": 1
  }
]
```

`beklenen` alanına müşavirin bordrodaki brüt ve işveren maliyetini yazın. Yalnız yazılan alanlar karşılaştırılır.
Aynı yolla KDV beyannamesi (`muhKdvDonem('2026-11').odenecek`), muhtasar ya da geçici vergi tutarı da eklenebilir.
Bunlar örnek veri üzerinde hesaplanır. Müşavirden, örnek verideki ay için elle hesap istenir ya da gerçek bir bordronun girdileri
`ifade`'ye yazılır.
