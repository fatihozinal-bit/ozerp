# OzERP otomatik testleri

Program, gerçek veriye hiç dokunmadan örnek bir fason atölyenin 13 aylık kayıtlarıyla açılır. Saat 08.12.2026 10:00'da (İstanbul) sabittir.
Test altı şeye bakar:

1. **Hesaplar değişti mi?** `olcumler.js`'deki her ölçüm (Özet kartları, dönem şeridi ve çalışma günü, ay sonu tahmini, kasa, KDV, vergi borçları, gelir tablosu,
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
6. **Akıcı arayüz çalışıyor mu? (r462)** Test sunucusunda ilk yönetici hesabı açılıp giriş yapılır. Açılan sayfalar üst çubuktaki şeritte sekme olmalı.
   Şeritten ve Geri ile dönülen sayfa kaldığı yerden, menüden açılan sayfa en baştan açılmalı. Konum yolu ("Hareketler › Faturalar") doğru olmalı.
   Masaüstünde üst çubuk kaydırınca menünün altında kalmalı. Alt+1, Alt+W, ? penceresi, şeritte sağ tık ve Görünüm › Rahat da denenir.

GitHub'da her push'ta ve pull request'te kendiliğinden çalışır (Actions › Test). Başarısız olursa her sekmenin ekran görüntüsü indirilebilir.

## Bilgisayarda çalıştırma

```bash
cd test && npm install && npx playwright install chromium && cd ..
node test/calistir.js
```

- `node test/sunucu.js` komutu programı örnek veriyle http://localhost:8095/ adresinde açar (elle bakmak için). Ekranın üstünde TEST ORTAMI yazar.
- Bir hesabı **bilerek** değiştirdiyseniz `node test/calistir.js --guncelle` beklenen değerleri yeniden yazar. Kaydetmeden önce
  `git diff test/beklenen.json` ile neyin değiştiğine bakın. Fark beklediğiniz gibi değilse hata vardır.

## Sunucu yetkisi testleri (`yetki/`)

`supabase/yetki.sql` (rol yetkilerinin veritabanında uygulanması, bkz. `supabase/README.md`) için üç test vardır.
İlk ikisi bir PostgreSQL'e bağlanır ve orada `ozerp_yetki_test` / `ozerp_yetki_uu` veritabanlarını silip yeniden açar.
Supabase'in rolleri ve `auth.jwt()` için `yetki/supabase-taklit.sql` yüklenir.

```bash
PGHOST=localhost PGUSER=postgres node test/yetki/sql.js        # kurallar: her rol neyi okur, neyi yazar; veri taşıma; geri alma
PGHOST=localhost PGUSER=postgres node test/yetki/uctan-uca.js  # program tarayıcıda Supabase moduyla, rollerle
node test/yetki/sayfa.js                                       # her sayfa süzülmüş veriyle aynı mı (PostgreSQL gerekmez)
```

- **`sql.js`**: betik iki kez kurulur, eski veri taşınır (maaş / telefon, parola izleri, işlem geçmişi), her rolün gördüğü belgeler
  `yetki/alan.js`'deki JavaScript eşiyle karşılaştırılır, yazma kuralları ve geri alma denenir.
- **`uctan-uca.js`**: Supabase'in REST, giriş ve canlı bildirim uçları küçük bir taklitle yanıtlanır, arkasında gerçek PostgreSQL vardır.
  Önce betik kurulmadan, sonra kurulup Operatör, Muhasebe, Kalite ve Yönetici olarak açılır. Denenenler: maaş, telefon, teklif ve gider operatöre gelmez,
  geçmiş satırını sunucu yazar, reddedilen yazma hata olarak döner, e-postası olmayan kişi "tanımlı değil" ekranını görür,
  kurulumdan önceki yedek geri yüklenince e-postalar korunur ve maaşlar yine ayrılır.
- **`sayfa.js`**: her sayfa için yalnız o sayfayı gören bir rol, tam veriyle ve sunucunun ona göndereceği veriyle açılır, sayfa yazısı
  karşılaştırılır. Yeni bir sayfa para bilgisi gösteriyorsa burada fark çıkar. Örnek veriye teklif, iş emri, fiyat listesi, görüşme,
  personel telefonu ve ortakların ödediği vergi eklenir; Ortaklar hesabı (Hesap Defteri) Özet'te denenir.

GitHub'da üçü de Actions › Test içindeki `yetki` işinde çalışır.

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
