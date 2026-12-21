# Sunucu tarafı yetki (r463)

Rol yetkileri (Kullanıcılar › Rol yetkileri) önceden yalnız programın ekranlarında uygulanıyordu. Supabase'e giriş yapabilen
herkes, programı atlayarak veritabanındaki bütün kayıtları (maaşlar, kasa, muhasebe dahil) okuyup değiştirebilirdi.
`yetki.sql` aynı kuralları veritabanına taşır.

## Kurulum (bir kez, yaklaşık 5 dakika)

1. **Programın r463 ya da sonraki sürümü yayında olsun.** Herkes sayfayı bir kez yenilesin (sol altta `sürüm: … r463`).
2. **Her kullanıcıya e-postasını yazın.** Programda Sistem › Kullanıcılar › Düzenle › *E-posta*: kişinin Supabase'e giriş yaptığı
   adres (Supabase › Authentication › Users'taki adres). Kendi adresiniz için Kullanıcılar ekranındaki *Benim kaydıma yaz* düğmesini kullanın.
   E-postası girilmeyen kişi kurulumdan sonra hiçbir kayıt göremez.
3. **Betiği çalıştırın.** Kullanıcılar ekranında *Sunucu yetkisi › Betiği kopyala* (ya da bu klasördeki `yetki.sql`),
   Supabase › SQL Editor › New query'ye yapıştırın, *Run*. Yöneticinin e-postası girili değilse betik hiçbir şeyi değiştirmeden durur
   ve bunu söyler. Betiği tekrar çalıştırmak zararsızdır.
4. **Herkes sayfayı yenilesin.** Kullanıcılar ekranında *Sunucu yetkisi: Açık* yazar. Bir operatör hesabıyla girip
   Kasa & Banka, Giderler ve maaşların görünmediğine bakın.

## Neler değişir

- **Giriş:** Uygulama parolası kalkar. Kişi yalnız Supabase hesabıyla girer; hesap, Kullanıcılar'daki aynı e-postalı kişiye bağlanır.
  Rolü oradan okunur. E-postası hiçbir kullanıcıda olmayan kişi "Kullanıcı tanımlı değil" ekranını görür.
- **Yeni çalışan:** Kullanıcılar'da e-postasıyla ekleyin, sonra Supabase › Authentication › Users › *Invite user* ile aynı adrese
  davet gönderin. Kişi şifresini kendisi belirler.
- **Okuma:** Her kayıt bir alandadır. Rol yalnız okuyabildiği alanların kayıtlarını alır:

  | Alan | İçindekiler | Kim okur |
  |---|---|---|
  | genel | üretim, stok, iş emri, sipariş, kalite, bakım, cari kartlar, personel (ad, görev, vardiya, beceriler), ayarlar | herkes |
  | satis | teklifler, fiyat listesi, müşteri görüşmeleri, satış faturaları, tahsilatlar, satış iadeleri | üretim dışında en az bir sayfası olan rol |
  | para | kasa / banka, gider, ödeme, çek, muhasebe, bordro, personelin maaşı, telefonu ve doğum tarihi, ortaklar hesabı, kredi, sabit kıymet, maliyet hesapları | *maliyet* işaretli rol ya da para sayfası (kasa, muhasebe, İK, Tanımlar…) olan rol |
  | yonetici | sınıflandırılamayan eski işlem geçmişi | yalnız Yönetici |

  Bir rolün ekranında zaten görünmeyen bilgi sunucudan da gelmez. Her sayfa için bu, `test/yetki/sayfa.js` ile denenir.
- **Yazma:** Rolün *ekler / düzenler / siler* işaretleri sunucuda da geçerlidir. Kullanıcıları, rolleri, rol yetkilerini, modülleri,
  dönem kilidini ve onay limitlerini yalnız Yönetici değiştirir. Herkes kendi kaydında rolü ve e-postası dışındaki alanları (ör. favoriler) değiştirebilir.
- **Maaş, telefon ve doğum tarihi** personel kaydından ayrı belgeye (`personelOzel`) taşınır. Program ikisini birleştirip eskisi gibi gösterir.
  Bunları ekranda yalnız Tanımlar › Personel ve İK & İzin (yıllık izin hakkı) gösterir; ikisi de para sayfasıdır.
- **Belge akışı** (teklif → sipariş → iş emri → irsaliye → fatura → tahsilat) yalnız rolün açabildiği sayfaların belgelerini gösterir.
  Örneğin operatör iş emrinde teklifi, faturayı ve tahsilat tutarını görmez. Bu, sunucu yetkisi kurulmasa da böyledir.
- **İşlem geçmişini** sunucu yazar: "kim" ve "ne zaman" oturumdan gelir, değiştirilemez. Maaş ve para kayıtlarının geçmişini
  yalnız o alanı okuyan görür.

## Bilinen sınırlar

- **Sipariş fiyatları** *genel* alandadır. Stok (siparişe ayrılan miktar), üretim planı ve iş emirleri açık siparişleri okur;
  bu yüzden operatör de siparişin birim fiyatını programı atlayarak okuyabilir. Teklifler ve fiyat listesi ise *satis* alanındadır.
- Bir rol, alanının içindeki ama kendi ekranında olmayan kayıtları programı atlayarak okuyabilir. Örnek: Kalite rolü satış faturalarını okuyabilir.
- *Maliyet* işaretli roller (varsayılan olarak Planlama ve Muhasebe) para alanının tamamını okur: maaşlar ve ortaklar hesabı dahil.
  Ortaklar hesabı ayrı alana alınmadı: Takvim, Vergi & SGK Ödemeleri ve Beyan rehberi, ortakların cebinden ödenen vergiyi
  bu kayıtlardan bulup "ödendi" sayar. Bunları gören her rol (maliyet işaretli roller dahil) okumak zorundadır.
- Rolü değişen kişinin açık sayfasında eski kayıtlar sayfayı yenileyene kadar durur. Sunucu yeni kurala hemen uyar.
- Gece yedeği `service_role` anahtarıyla her şeyi okur. Bu anahtarı kimseyle paylaşmayın.

## Yedek ve geri yükleme

- **Gece yedeği** (gizli `ozerp-yedek` deposu, her gece 03:30) `service_role` anahtarıyla okur; yetki kurallarına takılmaz.
  Maaş ve telefon yedekte `personelOzel` belgelerindedir.
- **Geri yükleme** (Sistem › Veri & Yedek › *Taşıma dosyası yükle*) sunucu yetkisi açıkken yalnız Yönetici'ye açıktır.
  Kurulumdan önceki bir yedek yüklenirse kullanıcıların bugünkü e-postaları korunur (yoksa kimse giremezdi);
  yedekteki maaş ve telefon yine `personelOzel`'e ayrılır.
- Kurulumdan önceki yedekteki **işlem geçmişi** yüklenince yalnız yöneticiye görünür. Herkese dağıtmak için yükledikten sonra
  `yetki.sql`'i yeniden çalıştırın (zararsızdır, program onaydan önce bunu hatırlatır).
- Yetki geri alındıysa (ya da program klasör modundaysa) gece yedeğindeki `personelOzel` belgeleri yüklerken personel kaydına katılır.

## Geri alma

`yetki-geri-al.sql` dosyasını aynı yolla çalıştırın. Maaş, telefon ve doğum tarihi personel kaydına döner; program eski girişe (kullanıcı seçimi ve uygulama
parolası) kendiliğinden geçer. Silinen parolalar geri gelmez. Geri aldıktan **hemen sonra** yönetici olarak girip parolanızı belirleyin.
Yönetici parolası olmadığı sürece listedeki herkes parolasız bir hesabı seçip kendine parola belirleyebilir.

## Testler

`test/yetki/` altında üç test bulunur. Hepsi boş bir PostgreSQL üzerinde Supabase taklidiyle çalışır; gerçek veriye dokunmaz.
Ayrıntılar `test/README.md` dosyasında.
