# CNC canlı izleme (r465)

Hareketler › Üretim › **CNC Canlı İzleme** sayfası: hangi makine çalışıyor, hangisi ne kadardır duruyor, kaç parça saydı, alarmı ne.

## Bugünkü durum

| Parça | Durum |
|---|---|
| Ekran (`index.html`, modül `m26_cnc.js`) | Hazır. Bağlı makine yokken örnek veriyle gösterilebilir |
| Veri tabloları (`supabase/cnc.sql`) | Hazır, yerel PostgreSQL 16'da denendi. Canlı Supabase'de **henüz çalıştırılmadı** |
| Köprü programı | **Henüz yazılmadı.** Makinelerin kontrol ünitelerine göre yazılacak (aşağıdaki sözleşmeye göre) |

## Yol

CNC → atölye ağı → köprü bilgisayarı → Supabase (`cnc_*` tabloları) → OzERP

- **Köprü** atölyede sürekli açık duran küçük bir bilgisayardır. Makineleri saniyede bir okur, internete yalnız dışarı doğru HTTPS ile çıkar.
  Makineye program, ofset ya da komut göndermez. İnternet kesilirse biriktirir, gelince gönderir.
- **Makineler internete açılmaz.** Atölye ağında kalırlar; modemde port yönlendirme yapılmaz.
- **Makine verisi `docs` tablosuna yazılmaz.** Oradaki her değişiklik açık bütün ekranları yeniden çizdirir.
- **Duruş nedeni** kullanıcı seçince Duruş Kayıtları'na yazılır ve OEE'ye girer. Makine dururken girilen kaydın bitişi, makine yeniden parça
  işlemeye başlayınca kendiliğinden yazılır.
- **Üretim adedi kendiliğinden kaydedilmez.** "Üretim girişine aktar" düğmesi formu makinenin saydığı adetle doldurur, kaydı kullanıcı ekler
  (M1 fazlası ve fire orada düşülür).

## Kurulum sırası

1. CNC Canlı İzleme › Bağlantılar'da her makinenin kontrol ünitesi, bağlantı yöntemi ve IP adresi girilir.
2. Makineler ağ kablosuyla atölye dağıtıcısına bağlanır. Her birine sabit IP verilir.
3. `supabase/cnc.sql` Supabase › SQL Editor'de bir kez çalıştırılır (geri almak: `supabase/cnc-geri-al.sql`, toplanmış geçmişi siler).
4. Köprü anahtarı üretilir: `select cnc_ozel.anahtar_uret('atolye');` Anahtar bir kez görünür, yalnız köprü bilgisayarına yazılır.
   Yeniden üretilirse eskisi geçersiz olur.
5. Köprü bir makineyle denenir. Ekrandaki durum, program ve sayaç makinenin ekranıyla karşılaştırılır; tutuyorsa diğerleri eklenir.

## Kontrol ünitesine göre bağlantı

| Kontrol | Yol | Gereken |
|---|---|---|
| Fanuc (Doosan / DN tornaların çoğu) | FOCAS2, TCP 8193 | Ethernet ve FOCAS açık. 0i-D/F, 16i/18i-B, 30i/31i/32i/35i'de standart; 0i-C ve 21i-B gibi eskilerde bakılmalı, yoksa ücretli seçenek |
| Siemens 828D / 840D sl | OPC UA, TCP 4840 | OPC UA lisansı (6FC5800-0AP67-0YB0) |
| Haas NGC | MTConnect, TCP 8082 | Ağ kablosu |
| Mazak Smooth, Okuma OSP-P | MTConnect | Üreticinin MTConnect yazılımı |
| Heidenhain | DNC, TCP 19000 | TNC 640'ta seçenek 18 (DNC) ya da 56 (OPC UA); iTNC 530'da ek seçenek gerekmez |
| Ağ girişi olmayan makine | Dijital giriş modülü | Lamba ya da çevrim sinyali. Program ve alarm metni gelmez |

Kaynaklar: [FOCAS](https://docs.machinemetrics.com/docs/machine-connectivity/focas-connectivity-guide) ·
[Siemens lisansı](https://www.jc-electronics.com/6fc5800-0ap67-0yb0) ·
[Haas](https://docs.machinemetrics.com/docs/machine-connectivity/haas-connectivity-guide) ·
[Okuma](https://okuma.com/mtconnect) · [Mazak / MTConnect](https://docs.machinemetrics.com/docs/machine-connectivity/mtconnect-connectivity-guide) ·
[Heidenhain](https://docs.machinemetrics.com/docs/machine-connectivity/heidenhain-connectivity-guide)

## Köprünün uyacağı sözleşme

İki çağrı vardır. İkisi de `POST <supabase adresi>/rest/v1/rpc/<ad>`, başlıklar `apikey` ve `Authorization: Bearer` (herkese açık anon anahtar);
köprünün kendi anahtarı gövdededir.

**`cnc_ayar { p_anahtar }`** → `{ kopru, simdi, makineler: [{ id, ad, kontrol, yontem, ip, port }] }`. Açılışta ve 5 dakikada bir okunur:
IP, ERP'den değiştirilince köprüye dokunmak gerekmez. `port` boşsa yöntemin kendi portu.

**`cnc_yaz { p_anahtar, p_paket }`** → `{ simdi, atlanan }`

```json
{
  "surum": "1.0",
  "hata": "",
  "canli": [{ "makine": "<id>", "durum": "calisiyor", "bas": "2026-12-22T06:18:00Z", "program": "O1001", "sayac": 128, "hedef": 300, "adet": 23, "cevrim": 88.2, "alarm": "" }],
  "olay": [{ "id": "<id>-<başlangıç>", "makine": "<id>", "durum": "bekliyor", "bas": "2026-12-22T06:06:00Z", "bit": "2026-12-22T06:18:00Z", "program": "", "alarm": "", "adet": 0 }]
}
```

- `canli` yalnız değişen makineler için gönderilir: durum, program, sayaç, çevrim ya da alarm değişince.
- `olay` yalnız **biten** aralık için ve onu bitiren yeni durumla **aynı pakette** gönderilir.
- `canli.bas` durumun gerçek başlangıcıdır. `canli.adet` o durumda, gece yarısından beri sayılan parçadır.
- **Gece yarısı** (İstanbul): süren aralık 00:00'da `olay` olarak kapatılır, `canli.adet` sıfırlanır, `canli.bas` değişmez.
- Değişiklik yoksa 30 saniyede bir boş paket (`{ "surum": "1.0" }`) gönderilir. 90 saniye sinyal gelmezse ekran "Veri gelmiyor" yazar.
- Gönderilemeyen paketler diskte sırayla bekler. Aynı paketi yeniden göndermek zararsızdır (`olay.id` tekildir). 400 dönen paket kaydedilip atlanır.
- Köprü saatini `simdi` ile düzeltir; 2 dakikadan ileri tarihli kayıt alınmaz.
- Köprünün kendi sorunu (ör. "CNC-3 ağda yok") `hata` alanına yazılır, ekranda görünür.
- Makine saniyede birden sık okunmaz ve makine başına tek bağlantı açılır: Fanuc'ta gömülü Ethernet kontrolün kendi işlemcisini kullanır,
  aynı anda en çok 5 bağlantı kabul eder.
- Fanuc'u okuyan FOCAS kütüphanesi FANUC'a aittir: bu depoya konmaz (depo herkese açık), yalnız köprü bilgisayarına kurulur.

| durum | Ne zaman | Fanuc'ta (pilot makinede doğrulanacak) |
|---|---|---|
| `alarm` | Alarm ya da acil stop | `cnc_statinfo` alarm / emergency |
| `calisiyor` | Program otomatikte ilerliyor | MEM, run = START / MSTR |
| `ayar` | Elle, MDI, düzenleme | MDI, JOG, HANDLE, EDIT |
| `bekliyor` | Otomatikte ama ilerlemiyor | MEM, run = STOP / HOLD / RESET |
| `kapali` | Makineye 30 saniye ulaşılamıyor | bağlantı yok |

Öncelik yukarıdan aşağıyadır. "Kapalı" ile "ağ kablosu çıktı" ayırt edilemez. Parça sayacı 6711 parametresidir;
hedef adet (6713) ve çevrim süresi (6757 / 6758) pilot makinede doğrulanacak.

## Ekrandaki kurallar

- Duruş: 5 dakika ve üzeri. Art arda gelen alarm, bekleme ve ayar tek duruştur. 3 dakikadan kısa, parça saymayan çalıştırma deneme sayılır, duruşu bölmez.
- Mesai dışı: gece yarısına değen, 3 saatten uzun ve alarmsız duruş (makine gece açık bırakılmış). Neden istenmez, çalışma oranına katılmaz.
- Çalışma oranı = çalıştığı süre ÷ (açık olduğu süre − mesai dışı).
- Operatör ekranından ya da elle girilmiş duruş kaydı aynı duruşu kapsıyorsa neden yeniden sorulmaz.
- Program → ürün: Ürün Ağacı & Rota'daki **CNC program no** ve satırın makinesi. Eşleşme belirsizse ürün yazılmaz.
- Sayfa Operatör, Planlama ve Kalite rollerinde açıktır; Bağlantılar bölümünü yalnız Yönetici görür. Rol yetkileri elle değiştirilmişse
  sayfa Kullanıcılar › Rol yetkileri'nden açılır.

## Sınırlar

- Makine geçmişi (`cnc_olay`) OzERP'nin yedeğine girmez. Duruş nedenleri ve üretim kayıtları girer.
- `cnc_olay` kendiliğinden silinmez. Kaba tahmin: makine başına günde 150 aralıkla 6 makine yılda 50–100 MB.
- Sinyal modülüyle bağlanan makinede yalnız çalışıyor / duruyor ve adet vardır.
