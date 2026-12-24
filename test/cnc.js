// CNC Canlı İzleme denemesi (r468): gerçek makine ve gerçek Supabase olmadan. Sayfaya sahte bir Supabase istemcisi konur (tablolar bellekte),
// köprünün yazacağı satırlar verilir; ekranın okuduğu, hesapladığı ve Duruş Kayıtları'na yazdığı denenir. Tabloların kendisi: supabase/cnc.sql
'use strict';
const fs = require('fs'), path = require('path');

const GUN = '2026-12-08'; // calistir.js'deki sabit saatin günü (10:00)
const z = (saat, gun) => new Date((gun || GUN) + 'T' + saat + ':00+03:00').toISOString();
const olay = (sira, makine, durum, bas, bit, ek, gun) => Object.assign({ sira, makine_id: makine, durum, bas: z(bas, gun), bit: bit === '24:00' ? new Date(new Date(z('00:00', gun)).getTime() + 864e5).toISOString() : z(bit, gun), program: '', alarm: '', adet: 0, bekleme_sn: 0 }, ek);
const canli = (makine, durum, bas, ek) => Object.assign({ makine_id: makine, kopru: 'atolye', durum, durum_bas: bas, program: '', sayac: null, hedef: null, adet: 0, bekleme_sn: 0, cevrim_sn: null, alarm: '', onceki: null, an: bas, guncelleme: bas }, ek);

// Sahte istemci: supabase-js'nin sayfada kullanılan kısmı (from().select().gt()…, channel().on().subscribe())
function sahteKur(){
  const S = window.__cncSahte = { tablo: { cnc_kopru: [], cnc_canli: [], cnc_olay: [] }, istek: [], dinle: [], hata: null };
  S.sb = {
    from: ad => ({ select: () => {
      const f = [], i = { ad, f };
      const q = { then: (iyi, kotu) => { S.istek.push(i); const h = S.hata; return Promise.resolve(h ? { data: null, error: h } : { error: null, data: S.tablo[ad].filter(r => f.every(k => k(r))).sort((a, b) => (a.sira || 0) - (b.sira || 0)).slice(0, i.limit || 1000).map(r => Object.assign({}, r)) }).then(iyi, kotu); } };
      [['gt', (a, b) => a > b], ['gte', (a, b) => a >= b], ['lt', (a, b) => a < b]].forEach(([op, k]) => { q[op] = (alan, d) => { i[alan + ' ' + op] = d; f.push(r => k(r[alan], d)); return q; }; });
      q.order = () => q; q.limit = n => { i.limit = n; return q; };
      return q;
    } }),
    channel: () => { const k = { on: (_, sec, fn) => { S.dinle.push({ tablo: sec.table, fn }); return k; }, subscribe: () => k }; return k; },
    removeChannel: () => { S.dinle = []; }
  };
  // Köprü yazdı: tablo değişir, canlı kanaldan haber gider
  S.yaz = (tablo, satir) => { const an = tablo === 'cnc_canli' ? 'makine_id' : 'id', l = S.tablo[tablo]; const i = l.findIndex(r => tablo !== 'cnc_olay' && r[an] === satir[an]); if (i < 0) l.push(satir); else l[i] = satir; S.dinle.filter(d => d.tablo === tablo).forEach(d => d.fn({ new: Object.assign({}, satir) })); };
}

async function cncDene(p){
  const l = [], h = ifade => p.evaluate(x => { const d = window.__ozerp.hesapla(x); return d === undefined ? null : JSON.parse(JSON.stringify(d)); }, ifade);
  const bekle = async (ifade, ad, ms) => { for (let i = 0; i < (ms || 3000) / 50; i++){ if (await p.evaluate(x => !!window.__ozerp.hesapla(x), ifade)) return true; await p.waitForTimeout(50); } l.push(ad + ' (' + ifade + ')'); return false; };
  const esit = (bulunan, beklenen, ad) => { if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  const tikla = (sec) => p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sec);
  const kart = () => p.$$eval('#cncKartlar .cnc-kart', a => a.map(k => k.querySelector('.cnc-ad').textContent + ' · ' + (k.querySelector('.cnc-rozet') || { textContent: 'bağlı değil' }).textContent + ' · ' + (k.querySelector('.cnc-sure b') || { textContent: '' }).textContent));
  const saatAt = async (saat) => p.clock.setFixedTime(new Date(GUN + 'T' + saat + '+03:00'));
  const durus = id => h('(state.duruslar.filter(function(x){ return x.id === "' + id + '"; }).map(function(x){ return [x.neden, x.baslangic, x.bitis, x.sureDk, x.planli, x.tarih, x.makineId]; }))');

  // 1) Örnek veri (test ortamında kendiliğinden açılır): her makine için kart, seçilen neden kayda yazılmaz
  await tikla('.navbtn[data-tab="cnc"]'); await p.waitForTimeout(200);
  const makine = await h('cncMakineler().length'), kayit0 = await h('state.duruslar.length');
  esit([(await kart()).length, await h('!!CNC.ornek'), await p.$eval('.cnc-serit', e => /ÖRNEK VERİ/.test(e.textContent))], [makine, true, true], 'örnek veri kartları ve uyarısı');
  await tikla('#cncKartlar [data-cncis="neden"]'); await p.waitForTimeout(150);
  esit(await tikla('[data-cncnedensec="Arıza"]'), true, 'örnek veride neden penceresi');
  await p.waitForTimeout(200);
  esit([await h('state.duruslar.length'), await h('Object.keys(CNC.ornek.neden).length')], [kayit0, 1], 'örnek veride kayıt yazılmamalı');

  // 2) Köprünün verisi. m1: ayar → çalışma → alarm + bekleme + parça saymayan deneme + ayar (tek duruş) → çalışıyor; m2: dün akşamdan beri açık bırakılmış; m3: alarmda
  await p.evaluate(sahteKur);
  await h('kayitGuncelle("stok", "s1", { rota: [{ operasyon: "Operasyon 1", makineId: "m1", cevrimDk: 1.5, programNo: "O1001 / O1002" }, { operasyon: "Operasyon 2", makineId: "m2", cevrimDk: 1, programNo: "O1001" }] }), 0');
  await h('kayitEkle("duruslar", { makineId: "m1", tarih: "' + GUN + '", baslangic: "08:02", bitis: "08:20", sureDk: 18, neden: "Ayar / setup", planli: false, aciklama: "Operatör ekranından" }), 0');
  await p.evaluate(t => Object.assign(window.__cncSahte.tablo, t), {
    cnc_kopru: [{ id: 'atolye', son: z('09:59'), surum: '1.0', hata: '' }],
    cnc_canli: [canli('m1', 'calisiyor', z('09:18'), { program: 'O1001', sayac: 155, hedef: 300, adet: 28, cevrim_sn: 95.4 }), canli('m2', 'bekliyor', z('17:30', '2026-12-07')), canli('m3', 'alarm', z('09:40'), { program: 'O7777', alarm: '2041 Y EKSENİ AŞIRI YÜK', sayac: 50 })],
    cnc_olay: [olay(1, 'm2', 'bekliyor', '17:30', '24:00', {}, '2026-12-07'), olay(2, 'm1', 'kapali', '00:00', '08:00'), olay(3, 'm1', 'ayar', '08:00', '08:20'), olay(4, 'm3', 'kapali', '00:00', '08:00'), olay(5, 'm1', 'calisiyor', '08:20', '09:00', { program: 'O1001', adet: 27 }),
      olay(6, 'm1', 'alarm', '09:00', '09:06', { alarm: '1006 TAKIM ÖMRÜ DOLDU' }), olay(7, 'm1', 'bekliyor', '09:06', '09:10'), olay(8, 'm1', 'calisiyor', '09:10', '09:12', { program: 'O1001' }), olay(9, 'm1', 'ayar', '09:12', '09:18'), olay(10, 'm3', 'calisiyor', '08:00', '09:40', { program: 'O7777', adet: 50 })]
  });
  await h('cncDur(), cncOrnekAc(false), CNC.kurulu = null, cncSb = window.__cncSahte.sb, cncBasla(), 0');
  if (!await bekle('CNC.kurulu && Object.keys(CNC.canli).length === 3', 'köprü verisi okunmadı')) return l;
  esit(await kart(), ['CNC Torna 1 · Çalışıyor · 42 dk', 'CNC Torna 2 · Duruyor · 16 sa 30 dk', 'Dik işlem merkezi · Alarm · 20 dk'], 'kartlar');
  const gunler = '(function(){ var v = cncVeri(); return ["m1", "m2", "m3"].map(function(id){ var g = cncGunu(v, id, "' + GUN + '"); return { oran: g.o.oran && Math.round(g.o.oran * 1000) / 1000, acikDk: g.o.acik / 60000, adet: g.o.adet, durus: g.d.map(function(d){ return cncSaat(d.bas) + "-" + cncSaat(d.bit) + (d.suruyor ? " sürüyor" : "") + (d.mesaiDisi ? " mesai dışı" : "") + (d.kayit ? " " + d.kayit.neden : ""); }) }; }); })()';
  esit(await h(gunler), [{ oran: 0.7, acikDk: 120, adet: 55, durus: ['08:00-08:20 Ayar / setup', '09:00-09:18'] }, { oran: null, acikDk: 0, adet: 0, durus: ['00:00-10:00 sürüyor mesai dışı'] }, { oran: 0.833, acikDk: 120, adet: 50, durus: ['09:40-10:00 sürüyor'] }], 'günün toplamları ve duruşları');
  esit(await p.$$eval('#cncKartlar .cnc-is', a => a.map(e => e.textContent.replace(/ ürüne bağlı değil.*/, ' eşleşmedi'))), ['Gövde A Operasyon 1 · O1001', 'Program O7777 eşleşmedi'], 'program → ürün (aynı no ikinci makinede başka operasyon)');
  esit(await p.$$eval('.cnc-cz-yol', a => a.length), 3, 'çizelge satırları');
  // CNC Programı sayfasında ürünü seçilerek kaydedilen program: rotada karşılığı olmayan no bununla eşleşir, rotadaki eşleşme değişmez
  await h('kayitGuncelle("stok", "s2", { rota: [{ operasyon: "Operasyon 1", makineId: "m3", cevrimDk: 2 }] }), 0');
  const cam0 = await h('state.cncProgramlari.length'); // CAM denemesi (cam.js) aynı sayfada kayıt bırakır
  await h('[{ programNo: 7777, makineId: "m3", stokId: "s2" }, { programNo: 1001, makineId: "m1", stokId: "s3" }].forEach(function(r){ kayitEkle("cncProgramlari", Object.assign({ ad: "Deneme", durum: "Onaylı" }, r)); }), 0');
  await bekle('state.cncProgramlari.length === ' + (cam0 + 2) + ' && (cncCiz(), true)', 'CNC programı kaydı');
  esit(await p.$$eval('#cncKartlar .cnc-is', a => a.map(e => e.textContent.trim())), ['Gövde A Operasyon 1 · O1001', await h('state.stok.find(function(x){ return x.id === "s2"; }).ad') + ' Operasyon 1 · O7777'], 'CNC Programı sayfasındaki ürünle eşleşme');

  // 3) Neden: süren duruşta bitiş boş; değiştirilince aynı kayıt; makine çalışınca bitiş kendiliğinden yazılır
  const N = 'cnc-m3-20261208-0940';
  await tikla('#cncKartlar [data-cncdurus="' + N + '"]'); await p.waitForTimeout(150);
  esit(await p.$eval('.cnc-nedenler button', e => e.dataset.cncnedensec + ' ' + e.className), 'Arıza oneri', 'alarmda ilk öneri arıza');
  await tikla('[data-cncnedensec="Arıza"]');
  await bekle('state.duruslar.some(function(x){ return x.id === "' + N + '"; })', 'neden kaydı yazılmadı');
  await p.waitForTimeout(200); await tikla('[data-cncis="neden"][data-cncdurus="' + N + '"]'); await p.waitForTimeout(150); await tikla('[data-cncnedensec="Takım değişimi"]');
  await bekle('state.duruslar.some(function(x){ return x.id === "' + N + '" && x.neden === "Takım değişimi"; })', 'neden değişmedi');
  esit(await durus(N), [['Takım değişimi', '09:40', '', 0, false, GUN, 'm3']], 'süren duruşun kaydı');
  await tikla('#cncDurusGovde [data-cncdurus="cnc-m1-20261208-0900"]'); await p.waitForTimeout(150); await tikla('[data-cncnedensec="Planlı bakım"]');
  await bekle('state.duruslar.some(function(x){ return x.id === "cnc-m1-20261208-0900"; })', 'bitmiş duruşun nedeni yazılmadı');
  esit(await durus('cnc-m1-20261208-0900'), [['Planlı bakım', '09:00', '09:18', 18, true, GUN, 'm1']], 'bitmiş duruşun kaydı');
  const once = await h('window.__cncSahte.istek.length');
  await p.evaluate(([o, c]) => { window.__cncSahte.yaz('cnc_olay', o); window.__cncSahte.yaz('cnc_canli', c); }, [olay(11, 'm3', 'alarm', '09:40', '09:58', { alarm: '2041 Y EKSENİ AŞIRI YÜK' }), canli('m3', 'calisiyor', z('09:58'), { program: 'O7777', sayac: 51, adet: 1 })]);
  await bekle('CNC.canli.m3.durum === "calisiyor"', 'canlı değişiklik ekrana gelmedi');
  esit(await p.evaluate(n => window.__cncSahte.istek.slice(n).filter(i => i.ad === 'cnc_olay').map(i => i['sira gt']), once), [10], 'yalnız yeni aralıklar okunmalı');
  await bekle('state.duruslar.some(function(x){ return x.id === "' + N + '" && x.bitis; })', 'duruşun bitişi kendiliğinden yazılmadı', 9000);
  esit([await durus(N), await h('state.duruslar.length')], [[['Takım değişimi', '09:40', '09:58', 18, false, GUN, 'm3']], kayit0 + 3], 'bitişi yazılan kayıt ve toplam kayıt sayısı');

  // 4) Üretim girişine aktarma: sayılan adet, o gün aynı iş için girilen düşülerek forma yazılır (kaydı kullanıcı ekler)
  const aktar = async () => { await tikla('.navbtn[data-tab="cnc"]'); await p.waitForTimeout(150); await tikla('#cncKartlar [data-cncmakine="m1"]'); await p.waitForTimeout(150); await tikla('[data-cncaktar="0"]'); await p.waitForTimeout(300); return p.evaluate(() => ['uMakine', 'uUrun', 'uOperasyon', 'uTarih', 'uBaslangic', 'uBitis', 'uSayac'].map(k => document.getElementById(k).value)); };
  esit(await aktar(), ['m1', 's1', 'Operasyon 1', GUN, '08:20', '10:00', '55'], 'üretim girişi formu');
  await bekle('!CNC.acik && window.__cncSahte.dinle.length === 0', 'sayfadan çıkınca canlı kanal kapanmalı');
  await h('kayitEkle("uretim", { tarih: "' + GUN + '", makineId: "m1", urunId: "s1", operasyon: "Operasyon 1", adet: 25, fireAdet: 1, sayacAdet: 27, bitisSaat: "09:00" }), 0'); await p.waitForTimeout(200);
  esit(await aktar(), ['m1', 's1', 'Operasyon 1', GUN, '09:00', '10:00', '28'], 'ikinci aktarmada girilen düşülmeli');

  // 5) Köprü susunca "çalışıyor" yazmamalı; sinyal gelince düzelmeli. Bilgisayarın saati 10 dk ileri olsa da süreler sunucu saatine göre
  await tikla('.navbtn[data-tab="cnc"]'); await p.waitForTimeout(200);
  await saatAt('10:04:00'); await h('cncCiz(), 0');
  esit((await kart()).map(k => k.split(' · ')[1]), ['Veri gelmiyor', 'Veri gelmiyor', 'Veri gelmiyor'], 'köprü susunca');
  esit(await p.$eval('.cnc-kopru', e => e.className + ' ' + e.textContent), 'cnc-kopru kotu Köprüden 5 dk 0 sn süredir sinyal yok', 'köprü durumu');
  await p.evaluate(s => window.__cncSahte.yaz('cnc_kopru', { id: 'atolye', son: s, surum: '1.0', hata: '' }), z('10:04'));
  esit((await kart()).map(k => k.split(' · ')[1]), ['Çalışıyor', 'Duruyor', 'Çalışıyor'], 'sinyal gelince');
  // (10 ölçü sonra). Saat sonradan düzeltilirse (10:05) ekran yanlış saatte kalmamalı
  const sinyal = (n, son) => p.evaluate(([s, k]) => { for (let i = 0; i < k; i++) window.__cncSahte.yaz('cnc_kopru', { id: 'atolye', son: s, surum: '1.0', hata: '' }); }, [z(son || '10:04'), n]);
  await saatAt('10:14:00'); await sinyal(10);
  esit((await kart())[0], 'CNC Torna 1 · Çalışıyor · 46 dk', 'bilgisayarın saati ileriyken');
  await saatAt('09:24:00'); await sinyal(1);
  esit((await kart())[0], 'CNC Torna 1 · Çalışıyor · 46 dk', 'bilgisayarın saati geriyken');
  await saatAt('10:04:00'); await sinyal(10);
  esit((await kart())[0], 'CNC Torna 1 · Çalışıyor · 46 dk', 'geri kalan saat düzeltilince');
  await saatAt('10:00:00'); await sinyal(10, '10:00');

  // 6) Parça bağlama: bir dakikadan kısa bekleme çalışmayı bölmez, süresi "Duruyor"a yazılır. Beklerken ekran "duruyor" der, az önce biten çalışma kaybolmaz
  const m1 = async () => [(await kart())[0]].concat(await h('(function(){ var g = cncGunu(cncVeri(), "m1", "' + GUN + '"); return [g.o.calisiyor / 60000, g.o.bekliyor / 60000, g.o.adet, g.p.length]; })()'));
  const yaz = (tablo, satir) => p.evaluate(([t, s]) => window.__cncSahte.yaz(t, s), [tablo, satir]), bekliyor = ek => canli('m1', 'bekliyor', z('09:59'), Object.assign({ program: 'O1001', sayac: 156, hedef: 300 }, ek));
  esit(await m1(), ['CNC Torna 1 · Çalışıyor · 42 dk', 84, 4, 55, 8], 'beklemeden önce');
  await yaz('cnc_canli', bekliyor({ onceki: { bas: z('09:18'), program: 'O1001', adet: 29, bekleme: 300 } })); await bekle('CNC.canli.m1.durum === "bekliyor"', 'bekleme ekrana gelmedi');
  esit(await m1(), ['CNC Torna 1 · Duruyor · 1 dk 0 sn', 78, 10, 56, 9], 'parça bağlanırken');
  await yaz('cnc_canli', canli('m1', 'calisiyor', z('09:18'), { program: 'O1001', sayac: 156, hedef: 300, adet: 29, bekleme_sn: 360 })); await bekle('CNC.canli.m1.durum === "calisiyor"', 'yeniden çalışma ekrana gelmedi');
  esit(await m1(), ['CNC Torna 1 · Çalışıyor · 42 dk', 78, 10, 56, 8], 'parça bağlandıktan sonra çalışma kaldığı yerden sürer');
  await yaz('cnc_canli', bekliyor({ onceki: { bas: z('09:18'), program: 'O1001', adet: 29, bekleme: 300 } })); await bekle('CNC.canli.m1.onceki', 'ikinci bekleme');
  await yaz('cnc_olay', olay(12, 'm1', 'calisiyor', '09:18', '09:59', { program: 'O1001', adet: 29, bekleme_sn: 300 })); await yaz('cnc_canli', bekliyor()); await bekle('!CNC.canli.m1.onceki', 'uzayan bekleme');
  esit(await m1(), ['CNC Torna 1 · Duruyor · 1 dk 0 sn', 78, 10, 56, 9], 'bekleme uzayınca çalışma aralığı tablodan gelir');
  await tikla('#cncKartlar [data-cncmakine="m1"]'); await p.waitForTimeout(150);
  esit(await p.$$eval('.cnc-detay table:last-of-type tr', a => a.map(r => r.textContent).filter(x => /kısa bekleme/.test(x))), ['09:18 – 09:5941 dkÇalışıyor · 29 parça · arada 5 dk kısa bekleme'], 'ayrıntıda kısa bekleme'); await tikla('#formIptal');

  // 7) Tablolar kurulmamışsa ya da okunamıyorsa: açıklama, hata kaydı yok
  const bosalt = 'CNC.kurulu = null, CNC.hata = "", CNC.canli = {}, CNC.kopru = {}, CNC.olay = {}, CNC.kayma = 0, CNC.farklar = [], cncOku(), 0';
  await p.evaluate(() => { window.__cncSahte.hata = { code: 'PGRST205', message: 'Could not find the table' }; }); await h(bosalt); await bekle('CNC.kurulu === false', 'tablo yok durumu');
  esit(await p.$eval('#cncKartlar', e => e.textContent.slice(0, 24)), 'Henüz bağlı makine yokMa', 'tablolar kurulmamış');
  await p.evaluate(() => { window.__cncSahte.hata = { message: 'TypeError: Failed to fetch' }; }); await h(bosalt); await bekle('!!CNC.hata', 'okuma hatası');
  esit(await p.$eval('#cncKartlar', e => /^Makine verisi okunamadı/.test(e.textContent)), true, 'okuma hatası açıklaması');

  // 8) Bağlantılar: adımlar, makine tablosu, kurulum betiği, köprü programı
  await tikla('[data-cncgor="baglanti"]');
  esit([await p.$$eval('.cnc-adim', a => a.length), await p.$$eval('#cncGorBag [data-cncduzenle].btn', a => a.length), await bekle('/create table if not exists public.cnc_canli/.test(CNC.dosya["supabase/cnc.sql"]) && CNC_KOPRU.every(function(y){ return CNC.dosya[y]; })', 'kurulum dosyaları alınamadı')], [5, makine, true], 'bağlantılar bölümü');
  const [inen] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), tikla('[data-cncindir]')]), zip = fs.readFileSync(await inen.path()), icinde = [];
  for (let o = 0; zip.readUInt32LE(o) === 0x04034b50;){ const ad = zip.readUInt16LE(o + 26), boy = zip.readUInt32LE(o + 18), isim = zip.toString('utf8', o + 30, o += 30 + ad); icinde.push([isim, zip.subarray(o, o += boy).equals(fs.readFileSync(path.join(__dirname, '..', 'kopru', isim)))]); }
  esit([inen.suggestedFilename(), icinde], ['ozerp-kopru.zip', [['ozerp-kopru.js', true], ['Windows-kopru.bat', true], ['BENIOKU.txt', true]]], 'indirilen köprü programı depodakiyle aynı');
  await tikla('#cncGorBag [data-cncduzenle="m1"]'); await p.waitForTimeout(150);
  const formaYaz = (ad, d) => p.evaluate(([a, v]) => { const f = [...document.querySelectorAll('#formFields .field')].find(x => x.textContent.startsWith(a)), e = f.querySelector('input,select'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [ad, d]);
  // Makineler ayrı ağdadır: adres önerilir (addaki numara, yoksa sıra), makinenin ekranına girilecek değerler formda yazar, aynı adres iki makineye verilemez
  const kutu = () => p.$eval('.cnc-gir', e => e.textContent), onerilen = l => h('(function(){ var e = state.makineler; state.makineler = ' + JSON.stringify(l) + '; var r = cncIpOnerileri(); state.makineler = e; return r; })()');
  esit([await h('cncIpOnerileri()'), await p.$eval('#formFields [data-ffkey="2"]', e => e.value), await kutu()], [{ m1: '192.168.50.101', m2: '192.168.50.102', m3: '192.168.50.103' }, '192.168.50.101', ''], 'önerilen adresler');
  esit([await onerilen([{ id: 'a', ad: '101' }, { id: 'b', ad: 'Yeni torna' }, { id: 'c', ad: 'NP20 102 (2020)' }, { id: 'd', ad: 'Testere', cncYontem: 'yok' }, { id: 'e', ad: '105', durum: 'Pasif' }, { id: 'f', ad: '103', cncIp: '10.0.7.104' }]), await onerilen([{ id: 'a', ad: '102' }, { id: 'b', ad: '102 yedek' }])],
    [{ a: '10.0.7.101', c: '10.0.7.102', b: '10.0.7.103' }, { a: '192.168.50.102', b: '192.168.50.101' }], 'addaki numara ve var olan ağ');
  esit(await onerilen([{ id: 'a', ad: '102', cncIp: '192.168.1.40' }, { id: 'b', ad: '101' }]), { a: '192.168.50.102', b: '192.168.50.101' }, 'ofis ağından kalma adres öneriyi kaydırmamalı');
  await formaYaz('Bağlantı yöntemi', 'focas'); esit([/IP ADDRESS192\.168\.50\.101SUBNET MASK255\.255\.255\.0ROUTER IP ADDRESSboş/.test(await kutu()), /PORT NUMBER \(TCP\)8193PORT NUMBER \(UDP\)0TIME INTERVAL0/.test(await kutu())], [true, true], 'makineye girilecek değerler');
  await formaYaz('IP adresi', '192.168.1.40'); esit(await kutu(), '192.168.1.x çoğu modemin kendi ağıdır. Makineler ayrı ağda durur; bu adres 192.168.50.101 olmalı.', 'ofis ağının adresi uyarılmalı');
  await formaYaz('IP adresi', '192.168.300.7'); await tikla('#formKaydet'); await p.waitForTimeout(150);
  esit([await h('makineById("m1").cncIp || ""'), await h('errorLog.splice(0).length')], ['', 1], 'hatalı IP uyarılmalı, kaydedilmemeli');
  esit(await kutu(), '', 'hatalı IP makineye girilecek diye yazılmamalı'); await formaYaz('IP adresi', '192.168.50.101');
  const girisGorunur = () => p.evaluate(() => [...document.querySelectorAll('#formFields .field')].find(x => x.textContent.startsWith('Sinyal modülündeki')).offsetHeight > 0), once2 = await girisGorunur();
  await formaYaz('Bağlantı yöntemi', 'io'); esit([once2, await girisGorunur(), /^Sinyal modülüne girileceklerIP adresi192\.168\.50\.101/.test(await kutu())], [false, true, true], 'giriş numarası yalnız sinyal modülünde sorulmalı');
  await formaYaz('Sinyal modülündeki', '0'); await tikla('#formKaydet'); await p.waitForTimeout(150);
  esit([await h('makineById("m1").cncIp || ""'), await h('errorLog.splice(0).length')], ['', 1], 'hatalı giriş numarası uyarılmalı'); await formaYaz('Sinyal modülündeki', '4'); await tikla('#formKaydet');
  await bekle('makineById("m1").cncIp === "192.168.50.101" && makineById("m1").cncYontem === "io" && makineById("m1").cncGiris === "4" && makineById("m1").ad === "CNC Torna 1"', 'bağlantı bilgisi kaydı');
  await tikla('#cncGorBag [data-cncduzenle="m2"]'); await p.waitForTimeout(150); await formaYaz('Bağlantı yöntemi', 'focas'); await formaYaz('IP adresi', '192.168.50.101'); await tikla('#formKaydet'); await p.waitForTimeout(150);
  esit([await h('makineById("m2").cncIp || ""'), await h('errorLog.splice(0).map(function(x){ return /CNC Torna 1 için yazılmış/.test(x.msg || x.mesaj || JSON.stringify(x)); })')], ['', [true]], 'aynı IP iki makineye verilmemeli');
  await formaYaz('Bağlantı yöntemi', 'io'); await formaYaz('Sinyal modülündeki', '7'); await tikla('#formKaydet'); await bekle('makineById("m2").cncIp === "192.168.50.101" && makineById("m2").cncGiris === "7"', 'bir sinyal modülü iki makineye bakabilmeli');
  await h('cncDur(), cncSb = null, CNC.gorunum = "canli", cncOrnekAc(true), 0');
  return l;
}

module.exports = { cncDene };
