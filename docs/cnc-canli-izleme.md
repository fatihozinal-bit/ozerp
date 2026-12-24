# CNC canlı izleme (r468, ayrı makine ağı r473)

Hareketler › Üretim › **CNC Canlı İzleme** sayfası: hangi makine çalışıyor, hangisi ne kadardır duruyor, kaç parça saydı, alarmı ne.

## Bugünkü durum

| Parça | Durum |
|---|---|
| Ekran (`index.html`, modül `m27_cnc.js`) | Hazır. Bağlı makine yokken örnek veriyle gösterilebilir |
| Veri tabloları (`supabase/cnc.sql`) | Hazır, yerel PostgreSQL 16'da denendi. Canlı Supabase'de **henüz çalıştırılmadı** |
| Köprü programı (`kopru/ozerp-kopru.js`) | Hazır (1.1): Fanuc'u ve sinyal modülünü okur. Taklit kontrolle, iki ayrı ağı olan sanal bir atölyede denendi; **gerçek makinede henüz denenmedi** |

## Yol

CNC → makine ağı → köprü bilgisayarı → internet → Supabase (`cnc_*` tabloları) → OzERP

- **Köprü** atölyede sürekli açık duran bir bilgisayarda çalışan küçük bir programdır. Makineleri saniyede bir okur, internete yalnız dışarı doğru
  HTTPS ile çıkar. Makineye program, ofset ya da komut göndermez. İnternet kesilirse biriktirir, gelince gönderir.
- **Makineler internete ve ofis ağına bağlı değildir.** Kendi ağlarında dururlar (aşağıda, Ağ düzeni); modemde port yönlendirme yapılmaz.
- **Makine verisi `docs` tablosuna yazılmaz.** Oradaki her değişiklik açık bütün ekranları yeniden çizdirir.
- **Duruş nedeni** kullanıcı seçince Duruş Kayıtları'na yazılır ve OEE'ye girer. Makine dururken girilen kaydın bitişi, makine yeniden parça
  işlemeye başlayınca kendiliğinden yazılır.
- **Üretim adedi kendiliğinden kaydedilmez.** "Üretim girişine aktar" düğmesi formu makinenin saydığı adetle doldurur, kaydı kullanıcı ekler
  (M1 fazlası ve fire orada düşülür).

## Kurulum sırası

1. Bağlantılar'da her makinede **Düzenle**'ye basılır: kontrol ünitesi ve yöntem girilir, önerilen IP adresiyle kaydedilir. Makinenin ekranına
   girilecek değerler aynı pencerede yazar.
2. Makineler ve köprü bilgisayarının kablolu girişi makinelerin dağıtıcısına (switch) bağlanır; değerler makinelere ve bilgisayara girilir.
3. Köprü bilgisayarına (Windows ya da Mac) [Node.js](https://nodejs.org) LTS kurulur. OzERP › CNC Canlı İzleme › Bağlantılar'dan
   **Köprü programını indir** ile gelen zip açılır, `BENIOKU.txt`'deki gibi çalıştırılır.
4. Menüden **Makineleri bul**, sonra **Bir makineyi dene** (ağ girişi olmayan makinede **Sinyal modülü dene**). Yazılan durum, program ve sayaç
   makinenin ekranıyla karşılaştırılır. Bu adım OzERP'ye bir şey göndermez; tablolar kurulmadan da yapılabilir.
5. `supabase/cnc.sql` Supabase › SQL Editor'de bir kez çalıştırılır (geri almak: `supabase/cnc-geri-al.sql`, toplanmış geçmişi siler).
   Sonuçta köprü anahtarı bir kez görünür. Kaybolursa `select cnc_ozel.anahtar_uret('atolye');` yenisini üretir, eskisi geçersiz olur.
6. Menüden **Bu bilgisayara kur**: anahtarı sorar, makineleri okuyup gösterir, sonra kendini hizmet olarak kurar.

| | Kurulduğu yer | Kim başlatır |
|---|---|---|
| Windows | `C:\ProgramData\OzERP Kopru` | Görev Zamanlayıcı, "OzERP Kopru": açılışta; kapanırsa bir dakika içinde yeniden |
| Mac | `/Library/Application Support/OzERP Kopru` | launchd, `com.ozerp.kopru`; bilgisayar prizdeyken uyumaz |
| Linux | `/opt/ozerp-kopru` | systemd, `ozerp-kopru` |

Klasördeki `kopru.log` ne olduğunu yazar, `durum.json` gönderilmemiş veriyi saklar, `ayar.json`'da köprü anahtarı vardır (yalnız yönetici okur).
Windows'ta uyku modu kapatılmalıdır.

## Kontrol ünitesine göre bağlantı

| Kontrol | Yol | Gereken | Köprü |
|---|---|---|---|
| Fanuc (Doosan / DN tornaların çoğu) | FOCAS2, TCP 8193 | Ethernet ve FOCAS açık. 0i-D/F, 16i/18i-B, 30i/31i/32i/35i'de standart; 0i Mate-D'de ana karta bağlı (aşağıda); 0i-C ve 21i-B'de bakılmalı | okur |
| Ağ girişi olmayan makine | Dijital giriş modülü (Modbus TCP) | Lamba ya da çevrim sinyali. Program ve alarm metni gelmez | okur |
| Siemens 828D / 840D sl | OPC UA, TCP 4840 | OPC UA lisansı (6FC5800-0AP67-0YB0) | yok |
| Haas NGC | MTConnect, TCP 8082 | Ağ kablosu | yok |
| Mazak Smooth, Okuma OSP-P | MTConnect | Üreticinin MTConnect yazılımı | yok |
| Heidenhain | DNC, TCP 19000 | TNC 640'ta seçenek 18 (DNC) ya da 56 (OPC UA); iTNC 530'da ek seçenek gerekmez | yok |

Kaynaklar: [FOCAS](https://docs.machinemetrics.com/docs/machine-connectivity/focas-connectivity-guide) ·
[Siemens lisansı](https://www.jc-electronics.com/6fc5800-0ap67-0yb0) ·
[Haas](https://docs.machinemetrics.com/docs/machine-connectivity/haas-connectivity-guide) ·
[Okuma](https://okuma.com/mtconnect) · [Mazak / MTConnect](https://docs.machinemetrics.com/docs/machine-connectivity/mtconnect-connectivity-guide) ·
[Heidenhain](https://docs.machinemetrics.com/docs/machine-connectivity/heidenhain-connectivity-guide)

FANUC'un FOCAS kütüphanesi gerekmez: köprü aynı bağlantıyı kendisi kurar ve yalnız yedi okuma işlevi kullanır (`FANUC_OKU`).

### Fanuc'ta ağ girişi var mı?

0i-F, 0i-D ve 30i serilerinde vardır. **0i Mate-D'de (0i Mate-TD / MD) ana karta bağlıdır.** SYSTEM tuşu, sonra ekranın altındaki SYSTEM ile açılan
SYSTEM CONFIG/HARD sayfasında MAIN BOARD satırının ilk numarasına bakılır:

| MAIN BOARD | Kart | Ağ soketi (CD38A) |
|---|---|---|
| 0043C | 0i Mate, A5U: 2011 ortasından sonraki, USB'li (kart yuvasının altında küçük bir kapak daha vardır) | Beklenir: kılavuz soketin yalnız A5'te takılı olmadığını yazar |
| 0042C | 0i Mate, A5: USB'siz | Takılı değil, sinyal modülüyle bağlanır |

Soket ekranın arkasında, kontrolün kendisindedir (arkadan bakınca sol altta); elektrik panosunda değildir. Panodaki Fanuc kartlarında görülen küçük
soketler (JD1A / JD1B) I/O Link'tir, ağ kablosu takılmaz. Ekranda EMBED tuşunun çıkması tek başına yetmez, tuş yazılımdan gelir.
EMBED › COMMON sayfasında MAC ADDRESS doluysa soket vardır; boşsa karar verilmez (PCMCIA seçiliyken boş kalabilir), kontrolün arkasına bakılır.

Ağ sayfası: SYSTEM tuşu › sağdaki devam tuşu › EMBED › COMMON. AVAILABLE DEVICE yalnız o an seçili aygıtı gösterir. PCMCIA yazıyorsa (OPRT) › EMB/PCM ›
EXECUTE ile çevrilir. PCMCIA, kart yuvasına takılan ağ kartıdır; Fanuc bunu yalnız geçici bağlantı için verir, köprü için kullanılmaz.

**EMBED sayfasına girilecekler** (önce eski değerlerin fotoğrafı çekilir; değer yazılıp INPUT'a basılır; sonunda kontrol kapatılıp açılır):

| Sayfa | Alan | Değer |
|---|---|---|
| COMMON | IP ADDRESS | Her makineye ayrı, ör. 192.168.50.101 (ağ düzeni aşağıda) |
| COMMON | SUBNET MASK | 255.255.255.0 |
| COMMON | ROUTER IP ADDRESS | boş. Doluysa boşluk yazıp INPUT ile silinir: başka ağın adresi kalırsa kontrol "Router IP address is wrong" (E-0B04) verebilir |
| COMMON | DHCP CLIENT (varsa) | 0: açıkken IP elle girilemez (E-0B18) |
| FOCAS2 | PORT NUMBER (TCP) | 8193 |
| FOCAS2 | PORT NUMBER (UDP), TIME INTERVAL | 0 |

Kaynak: [Fanuc 0i-D / 0i Mate-D bakım kılavuzu B-64305EN/03](https://www.drivesul.com.br/template/imagens/manuais/manuais-fanuc/fanuc-series-0i-model-d/B-64305EN03%20-Series%200i-Model%20D%20-Maintenance%20Manual.pdf), bölüm 7 ve sondaki 03-04 eki (sayfa 2–6);
[Fanuc 0i-F işletme ve bakım el kitabı B-64607EN/01](https://www.drivesul.com.br/template/imagens/manuais/manuais-fanuc/fanuc-series-0i-model-f/FANUC%20Series%200i%20MODEL%20F%20-%20OPERATION%20AND%20MAINTENANCE%20HANDBOOK.pdf), bölüm 6.1 (CD38A'nın yeri: ekranın arkası) ve 11.4–11.6.

### Ağ düzeni

Makineler ayrı bir ağdadır, ofis ağına ve internete karışmaz. Fanuc da bunu ister: aynı ağdaki başka cihazlar kontrolü yavaşlatabilir, yanlış girilen bir
IP bütün ağı bozabilir.

```
101 ─┐
102 ─┤
103 ─┼─ dağıtıcı (switch) ─── [kablolu] köprü bilgisayarı [kablosuz] ─── modem ─── internet ─── OzERP
104 ─┤   192.168.50.x                                         ofis ağı
105 ─┘   modeme bağlı DEĞİL
```

| | IP | Maske | Ağ geçidi, DNS |
|---|---|---|---|
| Köprü bilgisayarı, kablolu giriş | 192.168.50.10 | 255.255.255.0 | boş |
| Makineler, sinyal modülü | 192.168.50.101, .102, .103 … (sonu makinenin numarası) | 255.255.255.0 | boş |

- **Dağıtıcıdan modeme kablo çekilmez.** İki ağa birden bağlı tek cihaz köprü bilgisayarıdır; Windows ve Mac bir ağdan ötekine kendiliğinden geçiş vermez
  (Windows'ta "İnternet bağlantısı paylaşımı" açılmaz).
- Bilgisayarın kablosuz ağı da 192.168.50 ile başlıyorsa makine ağı için başka bir sayı seçilir (ör. 192.168.60). OzERP öneriyi ilk kaydedilen IP'ye göre değiştirir.
- Makinede ofis ağından kalma bir IP varsa ayrı ağın değerleri girilir; eski değerlerin önce fotoğrafı çekilir. OzERP'ye çoğu modemin kendi ağından
  bir adres (192.168.0, .1 ya da .2 ile başlayan) yazılırsa form uyarır.
- **Bilgisayarın kablolu girişine IP verme:** Windows'ta Windows tuşu + R, `ncpa.cpl`, Ethernet'e sağ tık › Özellikler › İnternet Protokolü Sürüm 4 (TCP/IPv4) ›
  Özellikler › Aşağıdaki IP adresini kullan. Mac'te Sistem Ayarları › Ağ › Ethernet › Ayrıntılar › TCP/IP › IPv4'ü elle ayarla. Bu girişte "internet yok"
  yazması doğrudur.
- **Kablo takılınca kablosuz ağ kapanıyorsa:** Windows, internete çıkan kablolu ağ varken kablosuza kendiliğinden bağlanmaz; makine ağının interneti
  olmadığı için bunun olmaması beklenir, ama gerçek bilgisayarda denenmedi. Olursa bilgisayara ikinci bir kablolu giriş (USB ağ kartı) takılır ve internet oradan alınır.
  ([Microsoft: Windows Connection Manager](https://learn.microsoft.com/en-us/windows-hardware/drivers/mobilebroadband/understanding-and-configuring-windows-connection-manager))
- Köprü bunları denetler: **Makineleri bul** ve **Bu bilgisayara kur** ağların ayrı olup olmadığını, kablolu ile kablosuz girişin aynı ağda kaldığını yazar.
  Bilgisayar makine ağından düşerse (kablo çıktı,
  dağıtıcı kapandı, IP silindi) OzERP'de "köprü bilgisayarı 192.168.50.x ağında değil" uyarısı çıkar.

### Ağ kablosu (elektrikçi için)

1. Makinenin ana şalteri kapatılır, enerjinin kesildiğine bakılır. Elektrik panosuna girmek gerekmez; servo sürücüde enerji kesildikten sonra da bir süre
   yüksek gerilim kalır.
2. Ekranın arkasına ulaşılır (kumanda paneli menteşeliyse kapı gibi açılır, değilse arka kapağı sökülür), kablo yalnız CD38A'ya takılır. Sağ alttaki pile ve öteki kablolara dokunulmaz: pil çıkarsa program, ofset ve parametreler silinebilir.
3. Kablo zırhlı (STP) ve düzdür, Cat5e ya da üstü, dağıtıcıya kadar en çok 100 m. Panel hareketliyse o bölümde hareketli kullanıma uygun kablo seçilir
   (en çok 50 m).
4. Motor ve güç kablolarından ayrı yoldan geçirilir.
5. Kontrolün yanında kelepçeyle sabitlenir. Kelepçe hem soketin çekilmesini önler hem kablonun zırhını topraklar.
6. Dağıtıcı (switch) toz ve yağ buharı almayan, kapalı bir yere konur ve topraklanır.
7. Makine açılınca EMBED › COM STS sayfasında BAUDRATE'e bakılır: hız yazıyorsa kablo tamamdır, `--------` yazıyorsa dağıtıcıya bağlı değildir.

Kaynak: [Fanuc 0i-D / 0i Mate-D bağlantı kılavuzu B-64303EN/03](https://www.drivesul.com.br/template/imagens/manuais/manuais-fanuc/fanuc-series-0i-model-d/B-64303EN03%20-%20Series%200i%20_%200i%20Mate%20Model%20D%20-%20Connection%20Manual%28Hardware%29.pdf), bölüm 5.4 ve 9.4; bakım kılavuzu, bölüm 2.8 ve 7.6; 0i-F el kitabı, bölüm 11.6.1.

### Kablo döşemeden ilk deneme

Bir dizüstü bilgisayar düz bir ağ kablosuyla doğrudan makineye takılır (arada dağıtıcı gerekmez). Bilgisayarın kablolu girişine 192.168.50.10 / 255.255.255.0
verilir, makineye yukarıdaki değerler girilir, köprüde **Bir makineyi dene** seçilir. Okunanlar makinenin ekranıyla aynıysa kalıcı kablo çekilir. Bu deneme
için Supabase tabloları ve internet gerekmez.

### Sinyal modülü bağlantısı (elektrikçi için)

Makinenin enerjisi kesikken yapılır, emniyet devrelerine dokunulmaz.

1. Modül: Modbus TCP, 24 V DC dijital giriş, girişleri işlev 02 (read discrete inputs) ile veren; ör.
   [Moxa ioLogik E1210](https://www.moxa.com/getmedia/68772fd1-d7e9-451b-8cb7-18560ee302ab/moxa-iologik-e1200-series-manual-v16.1.pdf)
   (16 giriş). Makine başına üç giriş yeter, bir modül birkaç makineye bakabilir. Makine ağında sabit IP verilir.
2. Her makinenin üç sinyali art arda girişlere bağlanır:
   1. **Çalışıyor:** ikaz lambasının yeşili (çevrim sürerken yanan sinyal).
   2. **Alarm:** ikaz lambasının kırmızısı.
   3. **Parça:** her parçada bir kez, en az 0,2 saniye gelen sinyal (parça yakalayıcı, iş sonu lambası ya da boş bir M kodunun rölesi).
3. Üçüncü giriş boş kalırsa her çevrimin sonu bir parça sayılır. Çubuk sürücüyle aralıksız çalışan makinede yeşil lamba sönmez, orada üçüncü giriş şarttır.
4. Köprü menüsünden **Sinyal modülü dene**: lamba yanınca ekranda AÇIK yazmalıdır.
5. OzERP › Bağlantılar'da yöntem "Sinyal modülü", modülün IP'si ve makinenin ilk girişi yazılır (birinci makine 1, ikinci 4, üçüncü 7…).

## Köprünün kuralları

| durum | Ne zaman | Fanuc'ta | Sinyal modülünde |
|---|---|---|---|
| `alarm` | Alarm ya da acil stop | alarm ya da EMG | alarm lambası yanıyor / yanıp sönüyor |
| `calisiyor` | Program otomatikte ilerliyor | MEM / DNC, START ya da MSTR | çalışma lambası / çevrim sinyali |
| `ayar` | Elle, MDI, düzenleme | öteki kipler | — |
| `bekliyor` | Otomatikte ama ilerlemiyor | MEM / DNC, STOP / HOLD / RESET | sinyal yok |
| `kapali` | 30 saniye ulaşılamıyor | bağlantı yok | bağlantı yok |

- **Parça:** sayaç (6711 parametresi, okunamıyorsa #3901) arttıkça sayılır. Bir saniyede olamayacak kadar büyük sıçrama ve sıfırlama üretim sayılmaz:
  sayaç elle değiştirilmiştir. Sayacı kullanılmayan makinede her program sonu bir parça sayılır (üçüncü çevrimde
  anlaşılır, ilk ikisi de eklenir) ve ekranda sayaç yazmaz.
- **Kısa bekleme:** parça sayılan çalışmadan sonra 1 dakikaya kadar bekleme (parça bağlama) çalışmayı bölmez. Süresi aralığın `bekleme`sinde
  birikir, günün toplamında "Duruyor"a yazılır.
- **Çevrim süresi:** iki parça arasında makinenin çalıştığı süre; parça bağlama girmez.
- **Program:** ana programın O numarası (alt program çalışırken de).
- **Gece yarısı** (İstanbul) süren aralık bölünür, sayım yeni günde sıfırdan başlar. Tam 00:00'da biten parça önceki güne yazılmaz, yeni güne geçer.
- **Köprü 1 dakikadan uzun durduysa** arası "kayıt yok" kalır; o sürede sayaç ilerlediyse aynı gün içinde sayılır.
- **Tek köprü:** program ikinci bir bilgisayara da kurulursa, ilkinin son sinyalinden 2 dakika geçene kadar beklemede kalır.
- Kontrolün pili ya da fanı uyarı verirse durum alarm sayılmaz, köprünün mesajı olarak görünür.
- Makine başına tek bağlantı açılır, saniyede bir okunur: Fanuc'ta gömülü Ethernet kontrolün kendi işlemcisini kullanır, aynı anda en çok
  5 bağlantı kabul eder.

Makinenin kapanması ile makineye giden kablonun çıkması ayırt edilemez, ikisi de "Kapalı" yazar. Köprü bilgisayarının kendi kablosu çıkarsa ya da
dağıtıcı kapanırsa bütün makineler "Kapalı" görünür ve üstte nedeni yazar. Durum tablosu pilot makinede ekrana bakarak doğrulanacak.

## Köprü ile OzERP arasındaki sözleşme

İki çağrı vardır. İkisi de `POST <supabase adresi>/rest/v1/rpc/<ad>`, başlıklar `apikey` ve aynı değerle `Authorization: Bearer` (herkese açık
anahtar); köprünün kendi anahtarı gövdededir. `p_kurulum` / `kurulum` her kurulumun rastgele kimliğidir (tek köprü kuralı için).

**`cnc_ayar { p_anahtar, p_kurulum }`** → `{ kopru, simdi, makineler: [{ id, ad, kontrol, yontem, ip, port, giris }] }`. Açılışta ve 5 dakikada bir
okunur: IP, ERP'den değiştirilince köprüye dokunmak gerekmez. `port` boşsa yöntemin kendi portu; `giris` sinyal modülündeki ilk giriştir.

**`cnc_yaz { p_anahtar, p_paket }`** → `{ simdi, atlanan }`

```json
{
  "surum": "1.1",
  "kurulum": "<kurulum kimliği>",
  "hata": "",
  "canli": [{ "makine": "<id>", "an": "2026-12-22T06:41:12Z", "durum": "calisiyor", "bas": "2026-12-22T06:18:00Z", "program": "O1001",
              "sayac": 128, "hedef": 300, "adet": 23, "bekleme": 210, "cevrim": 88.2, "alarm": "", "onceki": null }],
  "olay": [{ "id": "<id>-<başlangıç>", "makine": "<id>", "durum": "bekliyor", "bas": "2026-12-22T06:06:00Z", "bit": "2026-12-22T06:18:00Z",
             "program": "", "alarm": "", "adet": 0, "bekleme": 0 }]
}
```

- `canli` yalnız değişen makineler için gönderilir. `an` okunduğu andır: daha eski bir satır yenisinin üstüne yazılmaz.
- `olay` yalnız **biten** aralık için ve onu bitiren yeni durumla **aynı pakette** gönderilir.
- `canli.bas` durumun gerçek başlangıcıdır. `canli.adet` ve `canli.bekleme` o durumda, gece yarısından beridir. `bekleme` saniyedir.
- `canli.onceki` `{ bas, program, adet, bekleme }`: makine parça bağlamak için durdu, biten çalışma henüz aralık olarak yazılmadı (kısa bekleme kuralı).
- Değişiklik yoksa 30 saniyede bir boş paket gönderilir. 90 saniye sinyal gelmezse ekran "Veri gelmiyor" yazar.
- Gönderilemeyen paketler diskte sırayla bekler. Aynı paketi yeniden göndermek zararsızdır (`olay.id` tekildir).
  400 dönen paket `atlanan.jsonl`'a yazılıp atlanır. 409: köprü başka bir bilgisayarda çalışıyor.
- Köprü saatini `simdi` ile düzeltir; 2 dakikadan ileri tarihli kayıt alınmaz.
- Köprünün kendi sorunu (ör. "103: 192.168.50.103:502 yanıt yok") `hata` alanına yazılır, ekranda görünür. Birkaç makinede aynıysa bir kez, adlarıyla yazılır.

## Ekrandaki kurallar

- Duruş: 5 dakika ve üzeri. Art arda gelen alarm, bekleme ve ayar tek duruştur. 3 dakikadan kısa, parça saymayan çalıştırma deneme sayılır, duruşu bölmez.
- Mesai dışı: gece yarısına değen, 3 saatten uzun ve alarmsız duruş (makine gece açık bırakılmış). Neden istenmez, çalışma oranına katılmaz.
- Çalışma oranı = çalıştığı süre ÷ (açık olduğu süre − mesai dışı).
- Operatör ekranından ya da elle girilmiş duruş kaydı aynı duruşu kapsıyorsa neden yeniden sorulmaz.
- Program → ürün: Ürün Ağacı & Rota'daki **CNC program no** ve satırın makinesi; orada yoksa **CNC Programı (CAM)** sayfasında ürünü seçilerek
  kaydedilmiş aynı numaralı program. Eşleşme belirsizse ürün yazılmaz.
- Sayfa Operatör, Planlama ve Kalite rollerinde açıktır; Bağlantılar bölümünü yalnız Yönetici görür. Rol yetkileri elle değiştirilmişse
  sayfa Kullanıcılar › Rol yetkileri'nden açılır.

## Sınırlar

- Makine geçmişi (`cnc_olay`) OzERP'nin yedeğine girmez. Duruş nedenleri ve üretim kayıtları girer.
- `cnc_olay` kendiliğinden silinmez. Kaba tahmin: makine başına günde 150 aralıkla 6 makine yılda 50–100 MB.
- Sinyal modülüyle bağlanan makinede yalnız çalışıyor / duruyor / alarm ve adet vardır.
- Köprü kendini güncellemez: yeni sürüm indirilip menüden yeniden kurulur (anahtar ve bekleyen veri korunur).
- Test: `node test/kopru.js` taklit kontrol, taklit modül ve taklit OzERP ile çalışır; `--kur` ayrıca bilgisayara kurup kaldırır (yalnız GitHub'da).
