# Sunucu tarafı yetki (r462)

Rol yetkileri (Kullanıcılar › Rol yetkileri) önceden yalnız programın ekranlarında uygulanıyordu. Supabase'e giriş yapabilen
herkes, programı atlayarak veritabanındaki bütün kayıtları (maaşlar, kasa, muhasebe dahil) okuyup değiştirebilirdi.
`yetki.sql` aynı kuralları veritabanına taşır.

## Kurulum (bir kez, yaklaşık 5 dakika)

1. **Programın r462 ya da sonraki sürümü yayında olsun.** Herkes sayfayı bir kez yenilesin (sol altta `sürüm: … r462`).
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
  | genel | üretim, stok, iş emri, kalite, bakım, cari kartlar, teklif ve sipariş, personel (maaşsız), ayarlar | herkes |
  | satis | satış faturaları, tahsilatlar, satış iadeleri | üretim dışında en az bir sayfası olan rol |
  | para | kasa / banka, gider, ödeme, çek, muhasebe, bordro, maaşlar, ortaklar hesabı, kredi, sabit kıymet, maliyet hesapları | *maliyet* işaretli rol ya da para sayfası (kasa, muhasebe, İK, Tanımlar…) olan rol |
  | yonetici | sınıflandırılamayan eski işlem geçmişi | yalnız Yönetici |

  Bir rolün ekranında zaten görünmeyen bilgi sunucudan da gelmez. Her sayfa için bu, `test/yetki/sayfa.js` ile denenir.
- **Yazma:** Rolün *ekler / düzenler / siler* işaretleri sunucuda da geçerlidir. Kullanıcıları, rolleri, rol yetkilerini, modülleri,
  dönem kilidini ve onay limitlerini yalnız Yönetici değiştirir. Herkes kendi kaydında rolü ve e-postası dışındaki alanları (ör. favoriler) değiştirebilir.
- **Maaşlar** personel kaydından ayrı belgeye (`personelUcret`) taşınır. Program ikisini birleştirip eskisi gibi gösterir.
- **İşlem geçmişini** sunucu yazar: "kim" ve "ne zaman" oturumdan gelir, değiştirilemez. Maaş ve para kayıtlarının geçmişini
  yalnız o alanı okuyan görür.

## Bilinen sınırlar

- Teklif ve sipariş fiyatları, personelin telefonu ve doğum tarihi *genel* alandadır. Bunları ekranında görmeyen rol de
  programı atlayarak okuyabilir.
- Bir rol, alanının içindeki ama kendi ekranında olmayan kayıtları programı atlayarak okuyabilir. Örnek: Kalite rolü satış faturalarını okuyabilir.
- *Maliyet* işaretli roller para alanının tamamını (ortaklar hesabı dahil) okur.
- Rolü değişen kişinin açık sayfasında eski kayıtlar sayfayı yenileyene kadar durur. Sunucu yeni kurala hemen uyar.
- Gece yedeği `service_role` anahtarıyla her şeyi okur. Bu anahtarı kimseyle paylaşmayın.

## Geri alma

`yetki-geri-al.sql` dosyasını aynı yolla çalıştırın. Maaşlar personel kaydına döner; program eski girişe (kullanıcı seçimi ve uygulama
parolası) kendiliğinden geçer. Silinen parolalar geri gelmez. Geri aldıktan **hemen sonra** yönetici olarak girip parolanızı belirleyin.
Yönetici parolası olmadığı sürece listedeki herkes parolasız bir hesabı seçip kendine parola belirleyebilir.

## Testler

`test/yetki/` altında üç test bulunur. Hepsi boş bir PostgreSQL üzerinde Supabase taklidiyle çalışır; gerçek veriye dokunmaz.
Ayrıntılar `test/README.md` dosyasında.
