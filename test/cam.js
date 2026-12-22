// CNC programı (CAM) sekmesinin testi — calistir.js 6. adımda çağırır.
// Ölçüsü bilinen CAD parçaları (test/cam/*.step, OpenCascade ile üretildi) ve elle yazılmış DXF ekrandan yüklenir;
// okunan ölçüler, NC metni ve benzetim sonucu denetlenir. Sonra doğru program bilerek bozulur: benzetim her birini yakalamalı.
'use strict';
const path = require('path');

// 60 mm boyunda mil: Ø25 (1×45° pah) → R3 → Ø40; dikey çizilmiş, dosyada birim yanlışlıkla "metre"
function milDxf(){
  const c = [], cizgi = (x0, y0, x1, y1) => c.push('0', 'LINE', '8', 'KENAR', '10', x0, '20', y0, '11', x1, '21', y1);
  for (const s of [1, -1]){
    cizgi(100, 260, 100 + s * 11.5, 260); cizgi(100 + s * 11.5, 260, 100 + s * 12.5, 259); cizgi(100 + s * 12.5, 259, 100 + s * 12.5, 233);
    c.push('0', 'ARC', '8', 'KENAR', '10', 100 + s * 15.5, '20', 233, '40', 3, '50', s > 0 ? 180 : 270, '51', s > 0 ? 270 : 0);
    cizgi(100 + s * 15.5, 230, 100 + s * 20, 230); cizgi(100 + s * 20, 230, 100 + s * 20, 200); cizgi(100, 200, 100 + s * 20, 200);
  }
  return ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'].concat(c, ['0', 'ENDSEC', '0', 'EOF']).join('\n');
}

module.exports = async function cam(p){
  const l = [], H = e => p.evaluate(x => window.__ozerp.hesapla(x), e); let n = 0;
  const esit = (ad, bul, bek) => { n++; if (JSON.stringify(bul) !== JSON.stringify(bek)) l.push(ad + ': beklenen ' + JSON.stringify(bek) + ', bulunan ' + JSON.stringify(bul)); };
  const yukle = async f => { await H('CAM.dosyaAd = "", 0'); await p.setInputFiles('#camDosya', f); await p.waitForFunction(() => window.__ozerp.hesapla('CAM.dosyaAd'), null, { timeout: 10000 }); };
  const dosya = ad => path.join(__dirname, 'cam', ad), satir = ad => H('CAM.' + ad + '.map(function(r){ return (r.t === "G1" ? "" : r.t + " R" + r.r + " ") + r.d + "/" + r.z; }).join(" ")');
  const sonuc = () => H('({ hata: CAM.son.hata, uyari: CAM.son.uyari })');
  await p.evaluate(() => document.querySelector('.navbtn[data-tab="cam"]').click());
  await p.waitForSelector('#camDosya', { state: 'attached' });

  // 1) STEP torna: uzayda eğik duran, kanallı ve kademeli delikli burç
  await yukle(dosya('burc_egik.step'));
  esit('burç işlem türü', await H('CAM.is'), 'torna');
  esit('burç dış profil', await satir('dis'), '48/0 50/-1 50/-15 46/-15 46/-19 50/-19 50/-30 60/-30 60/-50');
  esit('burç iç profil', await satir('ic'), '26/0 24/-1 24/-25 20/-25 20/-50');
  esit('burç operasyonları', await H('CAM.son.ops.map(function(o){ return o.k; }).join(" ")'), 'alin diskaba matkap ickaba icfinis disfinis kanal kesme');
  esit('burç benzetimi', await sonuc(), { hata: [], uyari: [] });
  const nc = await H('CAM.nc');
  for (const s of ['G71 U2. R0.5', 'G71 P100 Q200 U0.5 W0.1 F0.25', 'N100 G0 X46.', 'G74 Z-59.7 Q8000 F0.23', 'G71 P300 Q400 U-0.4 W0.1 F0.15', 'G41 G0 Z2.', 'G42 G0 Z2.', 'G75 X46. Z-19. P1500 Q2400 F0.06', 'G0 X69. Z-53. M8', 'M30'])
    { n++; if (!nc.split('\n').includes(s)) l.push('burç NC metninde "' + s + '" satırı yok'); }

  // 2) bozulan program yakalanmalı
  const boz = [['ölçü değişti', 'X50. Z-1.', 'X49.5 Z-1.', /fazla talaş/], ['noktasız ölçü', 'X50. Z-1.', 'X50 Z-1.', /noktasız/], ['malzemeye hızlı dalma', 'G0 Z2.', 'G0 Z2.\nG0 X30. Z-20.', /malzemenin içinden/],
    ['iç finiş payı işareti', 'U-0.4', 'U0.4', /işareti ters/], ['fener dönmüyor', 'G96 S180 M3', 'G96 S180', /fener mili/], ['ilerleme yok', ' F0.2\n', '\n', /ilerleme/], ['çevrim satırı silindi', 'N200 ', '', /bulunamadı/], ['delik büyük', 'X24. Z-1.', 'X24.4 Z-1.', /Delik profilden büyük/], ['program sonu', 'M30', '', /Program sonu/], ['telafi kapanmadı', /G40 G0/g, 'G0', /G40/]];
  for (const [ad, a, b, re] of boz){
    const m = nc.replace(a, () => b); n++; if (m === nc){ l.push('bozma "' + ad + '": metinde aranan yer yok'); continue; }
    const h = await H('camTornaSim(' + JSON.stringify(m) + ', CAM.son.p).hata'); if (!h.some(x => re.test(x))) l.push('bozuk program yakalanmadı (' + ad + '): ' + JSON.stringify(h));
  }
  // 3) tezgâh ayarları: her seçenekte benzetim temiz
  for (const a of [{ sistem: 'B' }, { telafi: 'icinde' }, { matkap: 'G83' }, { matkap: 'uzun' }, { guvenli: 'XZ' }]){
    await H('CAM.ayar = ' + JSON.stringify(a) + ', camHesapla(), 0'); esit('tezgâh ayarı ' + JSON.stringify(a), (await sonuc()).hata, []);
  }
  // 4) diş, küre ve DXF
  await H('CAM.ayar = null, CAM.disler = [{ ic: "", d: 50, p: 1.5, z0: 0, z1: 13, kanal: true }], camHesapla(), 0');
  n++; if (!/G76 P020060 Q50 R0\.03\nG76 X48\.16 Z-13\. P920 Q376 F1\.5/.test(await H('CAM.nc'))) l.push('M50×1,5 diş satırları (G76) yanlış');
  await yukle(dosya('kure_sade.step'));
  n++; if (!/^0\/0 G3 R8 16\/-8 /.test(await satir('dis'))) l.push('küre uçlu mil: G3 R8 ile başlamalı (' + await satir('dis') + ')');
  esit('küre uçlu mil benzetimi', await sonuc(), { hata: [], uyari: [] });
  await yukle({ name: 'mil.dxf', mimeType: 'application/dxf', buffer: Buffer.from(milDxf()) });
  esit('DXF mil dış profil', await satir('dis'), '23/0 25/-1 25/-27 G2 R3 31/-30 40/-30 40/-60'); esit('DXF mil benzetimi', (await sonuc()).hata, []);
  // yanlış ölçüyle program üretilmez: sayı olmayan kutu, dış çaptan büyük delik
  await H('CAM.dis[1].d = "2x5", camHesapla(), 0'); esit('sayı olmayan ölçü', await H('[CAM.nc, CAM.son.hata.length]'), ['', 1]);
  await H('CAM.dis[1].d = 25, CAM.ic = [{ d: 26, z: 0, t: "G1" }, { d: 26, z: -10, t: "G1" }], camHesapla(), 0'); n++; if (!(await sonuc()).hata.some(x => /dışına taşıyor/.test(x))) l.push('dış çaptan büyük delik yakalanmadı');
  // 5) freze plakası
  await yukle(dosya('plaka.step'));
  esit('plaka', await H('[CAM.is, CAM.kalinlik, CAM.geo.kontur.length, CAM.geo.delik.length]'), ['freze', 20, 1, 7]); esit('plaka benzetimi', (await sonuc()).hata, []);
  n++; if (!(await H('camFrezeSim(CAM.nc.replace("G43 Z50. H1", "Z50."), CAM.son.p).hata')).some(x => /G43/.test(x))) l.push('freze: G43 eksikliği yakalanmadı');
  // 6) kayıt: onaylı programın metni değişince durum Taslak'a döner; kayıtlı program aynen açılır
  await p.evaluate(() => { const y = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }; y('camAd', 'Test plaka'); y('camDurum', 'Onaylı'); document.querySelector('[data-camis="kaydet"]').click(); });
  const kayitli = d => p.waitForFunction(d => (window.__ozerp.state().cncProgramlari || []).some(r => r.ad === 'Test plaka' && r.durum === d), d, { timeout: 5000 }).then(() => true, () => false);
  n++; if (!await kayitli('Onaylı')) l.push('program kaydedilmedi');
  const ilk = await H('CAM.nc');
  await H('CAM.geo.delik[0].d = 9, camHesapla(), 0'); await p.evaluate(() => document.querySelector('[data-camis="kaydet"]').click());
  n++; if (!await kayitli('Taslak')) l.push('metni değişen onaylı program Taslak\'a dönmedi');
  const ikinci = await H('CAM.nc'); n++; if (ilk === ikinci) l.push('delik çapı değişince NC metni değişmedi');
  await H('camAc(state.cncProgramlari[0].id), 0'); esit('kayıtlı program açılınca metin', await H('CAM.nc') === ikinci && !await H('CAM.elle'), true);

  // 7) resimden okuma (r466): servis yerine sabit yanıt; ölçü tablosuna çevirme, denetimler ve onay kapısı sınanır (okuma doğruluğu değil)
  const N = (cap, z, ek) => Object.assign({ cap, z, bagla: 'dogru', yay_r: 0, kose: 'yok', kose_mm: 0, dayanak: 'yazili' }, ek), pah = { kose: 'pah45', kose_mm: 1 };
  const bosFreze = { kalinlik: 0, kontur: { dikdortgen: false, x: 0, y: 0, genislik: 0, yukseklik: 0, kose_r: 0 }, delikler: [] }, olcu = l => l.map(yazi => ({ yazi, konu: '' }));
  const burc = { tur: 'torna', parca_adi: 'Burç', malzeme: 'C45', birim: 'mm', olculer: olcu(['Ø60', 'Ø50 h7', 'Ø46', 'Ø24 H8', 'Ø20', '50', '30', '15', '4', '25', '1x45°']), freze: bosFreze, sorular: [],
    torna: { boy: 50, disler: [], dis: [N(50, 0, pah), N(50, -15), N(46, -15), N(46, -19, { dayanak: 'hesap' }), N(50, -19, { dayanak: 'hesap' }), N(50, -30), N(60, -30), N(60, -50)], ic: [N(24, 0, pah), N(24, -25), N(20, -25), N(20, -50)] } };
  const servis = o => H('camOkuIstek = function(g){ window.__giden = g; return Promise.resolve({ okunan: ' + JSON.stringify(o) + ' }); }, 0'), cevir = (o, metin) => H('camOkuCevir(' + JSON.stringify(o) + ', ' + JSON.stringify(metin || '') + ')');
  const resim = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 4000; c.height = 2800; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 4000, 2800); return c.toDataURL('image/png').split(',')[1]; });
  const eskiId = await H('CAM.id'), oku = async () => { await p.evaluate(() => document.querySelector('[data-camis="oku"]').click()); await p.waitForFunction(() => !window.__ozerp.hesapla('CAM_D.okuyor') && window.__ozerp.hesapla('!!(CAM.okuma || CAM_D.hata)'), null, { timeout: 10000 }); };
  await servis(burc); await yukle({ name: 'burc foto.png', mimeType: 'image/png', buffer: Buffer.from(resim, 'base64') }); await H('CAM.kirli = false, 0'); await oku();
  esit('gönderilen görüntü sayısı', await p.evaluate(() => window.__giden.resimler.length), 5);
  esit('resimden dış profil', await satir('dis'), '48/0 50/-1 50/-15 46/-15 46/-19 50/-19 50/-30 60/-30 60/-50'); esit('resimden iç profil', await satir('ic'), '26/0 24/-1 24/-25 20/-25 20/-50');
  esit('okunan parça yeni programdır', [!!eskiId, await H('CAM.id'), await H('CAM.ad'), await H('CAM.durum')], [true, '', 'burc foto', 'Taslak']);
  n++; if (!/OLCULER RESIMDEN OKUNDU/.test(await H('CAM.nc')) || !await H('camOnaysiz()')) l.push('onaylanmamış okuma işaretlenmedi');
  // engelin kırmızı uyarısı hata kaydına da düşer: yalnız bu beklenen kayıt çıkarılır
  esit('onaysız indirmede uyarı', await H('errorLog.splice(0).filter(function(x){ var bek = /Önce okunan ölçüleri/.test(JSON.stringify(x)); if (!bek) errorLog.push(x); return bek; }).length'), 1);
  await p.evaluate(() => document.querySelector('[data-camonay]').click()); const govde = t => t.split('\n').filter(s => !/^[(O%]/.test(s)).join('\n');
  esit('onaylanınca program STEP ile aynı', [govde(await H('CAM.nc')) === govde(nc), await H('camOnaysiz()')], [true, false]);
  const soru = async (ad, o, re, metin) => { n++; const s = (await cevir(o, metin)).sorular; if (!s.some(x => re.test(x))) l.push('okuma denetimi yakalamadı (' + ad + '): ' + JSON.stringify(s)); }, degis = fn => { const o = JSON.parse(JSON.stringify(burc)); fn(o); return o; };
  esit('temiz okumada soru yok', (await cevir(burc)).sorular, []);
  await soru('tam boy tutmuyor', degis(o => { o.torna.boy = 52; }), /tam boy 52/); await soru('yazılmayan çap', degis(o => { o.torna.dis[2].cap = o.torna.dis[3].cap = 44; }), /Ø44 çizimde yazılı/);
  await soru('tahmin', degis(o => { o.torna.dis[5].dayanak = 'tahmin'; }), /1 nokta.*tahmin/); await soru('PDF metninde yok', burc, /"Ø46" ölçüsü PDF metninde/, '60 50 h7 24 H8 20 30 15 4 25 1x45°');
  esit('inç çizim', (await cevir(degis(o => { o.birim = 'inc'; }))).dis.slice(-1)[0], { d: 1524, z: -1270, t: 'G1', r: '', k: '', kv: '', o: '' });
  await servis(degis(o => { o.tur = 'okunamadi'; o.sorular = ['Bulanık.']; })); await H('CAM.kirli = false, 0'); await p.evaluate(() => document.querySelector('[data-camis="oku"]').click()); await p.waitForFunction(() => window.__ozerp.hesapla('CAM_D.hata'), null, { timeout: 10000 });
  esit('okunamayan resim eski ölçüleri bozmaz', [/Bulanık/.test(await H('CAM_D.hata')), await H('CAM.dis.length')], [true, 9]);

  // 8) CAD'den çıkmış PDF (r467): çizgi ve yazılar bu bilgisayarda okunur; her dosya başka bir PDF üreticisinden
  const pdf = async ad => { await H('CAM.kirli = false, 0'); await p.setInputFiles('#camDosya', dosya(ad)); await p.waitForFunction(a => window.__ozerp.hesapla('CAM_D.ad') === a, ad, { timeout: 10000 }); await p.evaluate(() => document.querySelector('[data-camis="pdfoku"]').click()); await p.waitForFunction(() => !window.__ozerp.hesapla('CAM_D.okuyor') && window.__ozerp.hesapla('!!(CAM_D.v || CAM_D.hata)'), null, { timeout: 20000 }); };
  const say = ad => H('CAM.' + ad + '.filter(function(r){ return r.o === "ölçüldü"; }).length'), olcekSec = async v => { await p.selectOption('[data-cam="dosya.olcek"]', v); await p.waitForTimeout(100); };
  await pdf('burc.pdf');
  esit('PDF hatasız okunur', await H('CAM_D.hata'), '');
  esit('PDF burç dış profil', await satir('dis'), '48/0 50/-1 50/-15 46/-15 46/-19 50/-19 50/-30 60/-30 60/-50'); esit('PDF burç iç profil (kesitten)', await satir('ic'), '26/0 24/-1 24/-25 20/-25 20/-50');
  esit('PDF okuma onay bekler', [await H('!!CAM.okuma && !CAM.okuma.onay'), await say('dis'), await H('CAM.okuma.sorular')], [true, 0, []]);
  await p.evaluate(() => document.querySelector('[data-camonay]').click());
  esit('PDF programı STEP ile aynı', [govde(await H('CAM.nc')) === govde(nc), await H('CAM.okuma.onay')], [true, true]);
  await pdf('mil.pdf'); // 1:2 ölçekli; omuz (30/-95) çizimde yazmıyor
  esit('PDF mil', [await H('CAM_D.v && camOlcekAd(CAM_D.v.olcekAd)'), await satir('dis'), await H('CAM.dis.filter(function(r){ return r.o === "ölçüldü"; }).map(function(r){ return r.d + "/" + r.z; })'), await H('CAM.disler.length')], ['1:2', '16/0 20/-2 20/-30 18/-30 18/-33 30/-33 30/-95 G2 R5 40/-100 40/-180 25/-180 25/-248 21/-250', ['30/-95'], 1]);
  esit('PDF ölçülen satır işaretlenir', await p.evaluate(() => document.querySelectorAll('#panel-cam .cam-ölçüldü').length), 1);
  await pdf('kademe.pdf'); // oklar parça kenarlarının üstüne biniyor: kenar, uzatma çizgisi sanılmamalı. Yazı Ø34 / Ø14, çizim 34,5 / 14,5: çelişki söylenmeli
  esit('PDF kademeli parça', [await satir('dis'), await satir('ic'), await say('dis'), await H('CAM.okuma.sorular.filter(function(s){ return /^"Ø(34" yazan .* 34,5|14" yazan .* 14,5) mm/.test(s); }).length')], ['14.5/0 14.5/-26 34.5/-26 34.5/-38 41/-38 41/-44 34/-44 34/-67 44/-67 44/-74', '5/0 5/-74', 4, 2]);
  await pdf('kucuk_mil.pdf'); // Ø8,5'in yazısı yok, ölçülür; öbür satırlar yazılı ölçülerden çıkar: her satırın dayanağı doğru işaretlenmeli
  esit('PDF satır dayanakları', [await satir('dis'), await H('CAM.dis.map(function(r){ return r.o; })')], ['8/0 8/-6 18/-6 18/-26 8.5/-26 8.5/-29 6.5/-30', ['', 'hesap', 'hesap', '', 'ölçüldü', 'hesap', 'hesap']]);
  await pdf('flans.pdf'); // delikler Ø120 çemberde, 60° arayla: yerleri açıdan hesaplanır
  esit('PDF flanş', [await H('CAM.is'), await H('CAM.kalinlik'), await H('CAM.geo.kontur.length'), await H('CAM.geo.delik.map(function(d){ return d.d + "@" + d.x + "," + d.y; }).sort()')], ['freze', 20, 1, ['11@-30,-51.962', '11@-30,51.962', '11@-60,0', '11@30,-51.962', '11@30,51.962', '11@60,0', '50@0,0']]);
  await olcekSec('1'); esit('yanlış ölçek seçilince uyarır, onay düşer', [await H('CAM.okuma.onay'), await H('/1:1; .* 1:2 gösteriyor/.test(CAM.okuma.sorular[0])')], [false, true]);
  await olcekSec(''); esit('ölçek otomatiğe dönünce', [await H('CAM.kalinlik'), await H('CAM.okuma.sorular.some(function(s){ return /ölçek/i.test(s); })')], [20, false]);
  const once = await H('CAM.geo.delik.length');
  await pdf('tarama.pdf'); esit('taranmış PDF geri çevrilir, eski ölçüler durur', [/taranmış bir resim/.test(await H('CAM_D.hata')), await H('CAM.geo.delik.length')], [true, once]);
  await pdf('yazisiz.pdf'); esit('yazısı çizgiye çevrilmiş PDF geri çevrilir', [/okunabilen ölçü yok/.test(await H('CAM_D.hata')), await H('CAM.geo.delik.length')], [true, once]);
  return { l, n };
};
