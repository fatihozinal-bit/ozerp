# Sunucu yetkisi (r502)

Rol yetkilerini (Kullanıcılar › Rol yetkileri) veritabanında da uygular: her hesap yalnız bağlı olduğu kişinin rolüne açık kayıtları
alır, yetkisi olmayan kayıt ekleme, değiştirme ve silme sunucuda da reddedilir. **Giriş değişmez:** herkes yine kendi Supabase hesabıyla, sonra
"Kim kullanıyor?" ekranından kendi adı ve parolasıyla girer. Kurulana kadar program eskisi gibi çalışır.

| Dosya | Ne yapar |
|---|---|
| `yetki.sql` | Kurar. Eksik bir şey varsa hiçbir şeyi değiştirmeden durur ve eksikleri yazar. |
| `yetki-geri-al.sql` | Bir dakikada eski hâline döndürür. Kayıt kaybolmaz, parolalar değişmez. |

## Kurulum

1. **Programın r502 ya da sonraki sürümü yayında olsun**, herkes bir kez girsin (sol altta `sürüm: … r502`). Giriş yapan kişinin hesabı
   Kullanıcılar ekranında kendi satırında kendiliğinden görünür.
2. **Hesapları bağlayın.** Kullanıcılar ekranının altında *Sunucu yetkisi: kapalı* bölümünde *Hepsini bağla*: hangi hesabın kimin yetkisini
   alacağı listelenir, onaylayın. Hiç girmemiş kişinin e-postasını *Düzenle* ile yazın. Bir hesabı birkaç kişi kullanıyorsa (atölye tableti)
   hesap hepsine bağlanır ve hepsinin yetkisini birden alır; farklı rollerdekilere ayrı hesap açmak daha doğrudur.
3. **Betiği çalıştırın.** Herkes bağlanınca aynı yerde *Betiği kopyala* çıkar. Supabase › SQL Editor › New query'ye yapıştırıp *Run*.
   Editör silme / değiştirme içeriyor diye sorarsa onaylayın. Birkaç saniye sürer; o sırada kayıt yapan kişi bekler, kaydı kaybolmaz.
   - "Kurulum yapılmadı, hiçbir şey değişmedi" yazarsa altındaki eksikleri tamamlayıp yeniden çalıştırın.
   - İşten ayrılan gibi girmesini istemediğiniz hesap ya da kullanıcı varsa betiğin başındaki `ozerp.disarida` satırına virgülle yazın.
   - Bitince çıkan tabloda her hesabın kimlere bağlı olduğu ve neyi gördüğü yazar.
4. **Deneyin.** Yönetici olmayan biri (ör. operatör) kendi cihazında sayfayı yenileyip girsin ve bir kayıt eklesin. Giremezse hemen
   `yetki-geri-al.sql`'i çalıştırın; herkes eski düzende devam eder.

## Kim neyi alır

Her kayıt bir alandadır; hesap yalnız kendi alanlarının kayıtlarını alır:

| Alan | İçindekiler | Kim |
|---|---|---|
| genel | üretim, stok, iş emri, sipariş, kalite, bakım, cari kartlar, personel listesi (ad, görev, vardiya), ayarlar | herkes |
| satis | teklifler, fiyat listesi, müşteri görüşmeleri, satış faturaları, tahsilatlar, satış iadeleri | üretim dışında en az bir sayfası olan rol |
| para | kasa / banka, gider, ödeme, çek, muhasebe, bordro, maaş, telefon, doğum tarihi, ortaklar hesabı, kredi, sabit kıymet, maliyet hesapları, para ayarları, kapasite planının giderleri | *Maliyet / kâr görür* işaretli rol ya da para sayfası (kasa, muhasebe, İK, Tanımlar…) olan rol |
| yonetici | ayrılamayan eski kayıtlar | yalnız Yönetici |

- Rolün ekranında görünen hiçbir şey eksilmez: her sayfa tam veriyle ve süzülmüş veriyle açılıp karşılaştırılır (`test/yetki/sayfa.js`).
- *Ekler / Düzenler / Siler* işaretleri sunucuda da geçerlidir. Kullanıcıları, rolleri, rol yetkilerini, modülleri, dönem kilidini ve onay
  sınırlarını yalnız Yönetici değiştirir; herkes kendi kaydında yalnız kişisel bilgilerini (parola, favoriler, ana sayfa) değiştirir.
- Maaş, telefon ve doğum tarihi personel kaydından (`personelOzel`), para ile ilgili ayarlar genel ayarlardan (`configOzel`) ayrı belgeye taşınır;
  program ikisini birleştirip eskisi gibi gösterir.
- İşlem geçmişini sunucu yazar: "kim" ve "ne zaman" oturumdan gelir. Para kayıtlarının geçmişini yalnız para alanını alan görür.
- Rolü, yetkisi ya da hesap bağlantısı değişen kişinin açık sayfası kendiliğinden yenilenir.

## Sonradan

- **Yeni çalışan:** Supabase › Authentication › Users › *Invite user* ile davet edin; Kullanıcılar › *Yeni kullanıcı*'da aynı e-postayı yazın.
- **İşten ayrılan:** Kullanıcılar'dan silin (ya da *Düzenle*'de hesabını kaldırın), Supabase'de hesabını da silin.
- **Bağlı olmayan hesap** kayıt göremez; giriş yapan kişi ne yapacağını söyleyen bir ekran görür. Yönetici bu hesapları Kullanıcılar'da görür.
- Son yöneticinin hesabı kaldırılamaz ve silinemez.
- Hesapları yalnız siz açın: Supabase › Authentication › Sign In / Providers'ta *Allow new users to sign up* kapalı olsun.
- `service_role` anahtarı (gece yedeği) bütün kayıtları okur; kimseyle paylaşmayın.

## Bilinmesi gerekenler

- Sipariş tutarları, stok kartı fiyatları ve kapasite planındaki satış fiyatı *genel* alandadır: üretim planı, stok ve Özet bu kayıtlarla hesaplar.
- Bir rol, alanının içindeki her kaydı alır; ekranında sayfası olmayanlar dahil (ör. Kalite rolü satış faturalarını da alır).
- *Maliyet / kâr görür* işaretli roller (varsayılan Planlama ve Muhasebe) maaşlar ve ortaklar hesabı dahil para alanının tamamını alır.
  İstemiyorsanız kurulumdan önce ya da sonra o rolün işaretini kaldırın.

## Testler

`test/yetki/` altındaki üç test boş bir PostgreSQL ve Supabase taklidiyle çalışır, gerçek veriye bağlanmaz (`test/README.md`).
