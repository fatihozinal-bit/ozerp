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
  // 1–9. adımlar genel takımlarla sınanır; taretteki takım listesi (r470) 10. adımda geri konur
  await H('window.__taret = CAM_AYAR.takimlar, CAM_AYAR.takimlar = [], 0');

  // 1) STEP torna: uzayda eğik duran, kanallı ve kademeli delikli burç
  esit('yeni programın malzemesi 316Ti', await H('camBos("torna").malzeme'), 'Paslanmaz 316Ti / 1.4571'); await H('CAM.malzeme = "C45 / 1.0503", 0');
  await yukle(dosya('burc_egik.step'));
  esit('burç işlem türü', await H('CAM.is'), 'torna');
  esit('burç dış profil', await satir('dis'), '48/0 50/-1 50/-15 46/-15 46/-19 50/-19 50/-30 60/-30 60/-50');
  esit('burç iç profil', await satir('ic'), '26/0 24/-1 24/-25 20/-25 20/-50');
  esit('burç operasyonları', await H('CAM.son.ops.map(function(o){ return o.k; }).join(" ")'), 'alin diskaba punta matkap ickaba icfinis disfinis kanal kesme');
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

  // 9) kanallar, resimdeki operasyon adları, 316Ti ve süre hesabı (r469)
  esit('malzeme yazısı doğru satıra gider', await H('["AISI 316Ti", "1.4571", "X6CrNiMoTi17-12-2", "316L", "AISI 316", "1.4301", "C45", "Ç1040 / C45", ""].map(function(m){ var b = camMalzBul(m); return b ? b.ad : null; })'), ['Paslanmaz 316Ti / 1.4571', 'Paslanmaz 316Ti / 1.4571', 'Paslanmaz 316Ti / 1.4571', 'Paslanmaz 304 / 316', 'Paslanmaz 304 / 316', 'Paslanmaz 304 / 316', 'C45 / 1.0503', 'C45 / 1.0503', null]);
  // soket: içte 45° kilit kanalı, O-ring kanalı ve 1,3 mm segman kanalı; dışta 1,85 mm segman kanalı ve bir yanı eğimli 7 mm kanal
  const S = t => t.split(' ').map(x => { const m = /^(?:(G[23])R([\d.]+):)?([\d.]+)\/([\d.]+)$/.exec(x); return { d: +m[3], z: +m[4], t: m[1] || 'G1', r: m[2] ? +m[2] : '', k: '', kv: '' }; });
  const elle = o => H('(function(){ CAM.kirli = false; CAM_D = null; CAM = Object.assign(camBos("torna"), { ad: "Soket" }, ' + JSON.stringify(o) + '); camHepsi(); return 0; })()');
  const soket = { dis: S('44/0 46/1 46/12 43.5/12 43.5/13.85 46/13.85 46/20 50/22 50/45 40/45 40/47.5 G2R1:42/48.5 50/52 50/70'), ic: S('30/0 28/1 28/8 32/10 32/14 28/16 28/22 32.2/22 32.2/25.6 28/25.6 28/32 29.4/32 29.4/33.3 28/33.3 28/40 20/44 20/70'), disler: [{ ic: '', d: 46, p: 1.5, z0: 0, z1: 10, kanal: true }] };
  await elle(soket); esit('soket benzetimi', await sonuc(), { hata: [], uyari: [] });
  esit('soketin bütün kanalları operasyonda', await H('CAM.son.oyuk.map(function(u){ return [u.op && u.op.k, u.op && u.op.w, u.yer].join(" "); })'), ['kanal 1.5 Z-12 … -13.85, dip Ø43.5, 1.85 × 1.25 mm', 'kanal 2.5 Z-45 … -52, dip Ø40, 7 × 5 mm', 'ickanal 3 Z-8 … -16, dip Ø32, 8 × 2 mm', 'ickanal 3 Z-22 … -25.6, dip Ø32.2, 3.6 × 2.1 mm', 'ickanal 1 Z-32 … -33.3, dip Ø29.4, 1.3 × 0.7 mm']);
  const yazi = () => p.evaluate(() => Array.from(document.querySelectorAll('#camResim .cam-et text')).map(e => e.textContent.trim()).sort());
  esit('resimdeki yazılar', await yazi(), ['1 Alın', '10 Kanal 1,85×1,25', '11 Diş açma M46×1,5', '12 Kesme', '2 Dış kaba', '3 Delme', '4 İç kaba', '5 İç yüzey finiş', '6 İç kanal 3,6×2,1', '6 İç kanal 8×2', '7 İç kanal 1,3×0,7', '8 Dış yüzey finiş', '9 Kanal 7×5'].sort());
  // yazı kutuları birbirine binmez, resmin dışına taşmaz
  esit('yazılar üst üste binmez', await p.evaluate(() => { const s = document.querySelector('#camResim svg').getBoundingClientRect(), k = Array.from(document.querySelectorAll('#camResim .cam-et-kutu')).map(e => e.getBoundingClientRect()); let kotu = 0; k.forEach((a, i) => { if (a.left < s.left - 1 || a.right > s.right + 1 || a.top < s.top - 1 || a.bottom > s.bottom + 1) kotu++; k.slice(i + 1).forEach(b => { if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) kotu++; }); });
    Array.from(document.querySelectorAll('#camResim .cam-et-cizgi')).forEach((c, i) => { const m = c.getScreenCTM(), L = c.getTotalLength(); for (let t = 0; t <= 40; t++){ const q = c.getPointAtLength(L * t / 40).matrixTransform(m); if (k.some((b, j) => j !== i && q.x > b.left && q.x < b.right && q.y > b.top && q.y < b.bottom)){ kotu++; break; } } }); return kotu; }), 0);
  // kanal programı bozulunca benzetim yakalar: 0,5 mm derin dalma ve kanalın hiç işlenmemesi
  const snc = await H('CAM.nc'), dip = /G1 X43\.5\nZ-13\.675/; n++; if (!dip.test(snc)) l.push('1,85 mm kanalın duvar finişi NC metninde yok'); else { const h = await H('camTornaSim(' + JSON.stringify(snc.replace(dip, 'G1 X43.\nZ-13.675')) + ', CAM.son.p).hata'); if (!h.some(x => /fazla talaş/.test(x))) l.push('derin kanal yakalanmadı'); }
  await H('CAM.ez["ickanal|||"] = { ac: false }, camHesapla(), 0'); esit('geniş kater kapatılınca kanalları dar kater alır', [await sonuc(), await H('CAM.son.oyuk.filter(function(u){ return u.ic; }).map(function(u){ return u.op.w; })')], [{ hata: [], uyari: [] }, [1, 1, 1]]);
  await H('CAM.ez["ickanal|||1"] = { ac: false }, camHesapla(), 0'); n++; if (!(await sonuc()).uyari.some(x => /İçte işlenmeden kalan yer/.test(x))) l.push('kapatılan iç kanal için kalan malzeme uyarısı çıkmadı'); await H('CAM.ez = {}, camYenile(true), 0');
  // süre: gruplar toplamı çevrime eşit; delme süresi elle hesapla aynı; tezgâh ayarı süreye işler
  esit('süre tablosu çevrime eşit', await H('(function(){ var s = CAM.son.sim, t = s.gruplar.reduce(function(a, g){ return a + g.top; }, 0); return [Math.abs(t - s.sure) < 1e-9, Math.abs(s.kesme + s.hizli + s.degisim - s.sure) < 1e-9, s.gruplar.every(function(g){ return g.op && g.kes > 0; }), s.gruplar.length]; })()'), [true, true, true, 12]);
  esit('delme süresi', await H('(function(){ var g = CAM.son.sim.gruplar.find(function(x){ return x.k === "matkap"; }), S = Number(/G97 S(\\d+)/.exec(CAM.nc)[1]), z = Number(/G74 Z-([\\d.]+)/.exec(CAM.nc)[1]); return Math.abs(g.kes - (z + 2) / (S * g.op.f)) < 0.05; })()'), true);
  esit('takım değişimi, düzeltme ve bağlama süreye girer', await H('(function(){ var a = CAM.son.sim.sure, n = CAM.son.sim.gruplar.reduce(function(t, g){ return t + g.deg; }, 0); CAM.ayar = { tdeg: 8 }; camHesapla(); var b = CAM.son.sim.sure; CAM.ayar = { tdeg: 8, duzelt: 110, verim: 50 }; CAM.yukle = 30; CAM.adet = 10; CAM.kurulum = 45; camHesapla(); var c = CAM.son.sim.sure, o = camSureOzet(); CAM.ayar = null; CAM.yukle = CAM.adet = CAM.kurulum = ""; camYenile(true); return [n, Math.abs(b - a - n * 0.1) < 1e-9, Math.abs(c - 1.1 * b) < 1e-9, Math.abs(o.birim - c - 0.5) < 1e-9, Math.abs(o.parti - 45 - 10 * o.birim / 0.5) < 1e-6]; })()'), [10, true, true, true, true]);
  esit('süre tablosu ekranda', await p.evaluate(() => [document.querySelectorAll('#camSureTablo tbody tr').length, document.querySelectorAll('#camSureTablo .cam-serit > div').length, document.querySelectorAll('#camOps tbody .cam-dk').length]), [12, 12, 13]);
  // tek operasyon seçimi ve adım adım ilerleme
  await p.evaluate(() => document.querySelector('#camLejant .cam-lej:nth-child(12)').click()); esit('seçilen operasyonun yolu', await p.evaluate(() => [Array.from(document.querySelectorAll('#camResim .cam-kes')).map(e => e.getAttribute('class')), document.querySelector('#camResim .cam-et-su text').textContent.trim()]), [['cam-kes cam-a-dis'], '11 Diş açma M46×1,5']);
  await p.evaluate(() => document.querySelector('#camLejant .cam-lej').click()); await H('CAM.adim = CAM.son.sim.hareket.findIndex(function(h){ return CAM.son.sim.gruplar[h.g].k === "icfinis"; }) + 1, camAdimCiz(), 0');
  esit('adımda işlenen operasyon yazar', [await p.evaluate(() => document.querySelector('#camAdimYazi b').textContent), await p.evaluate(() => document.querySelectorAll('#camResim .cam-et.cam-et-bitti').length)], ['5İç yüzey finiş', 4]); await H('CAM.adim = null, 0');
  // işlenemeyen yerler susulmaz: alın kanalı, 0,8 mm kanal ve arka taraf listelenir
  await elle({ dis: S('20/0 20/3 26/3 26/0 40/0 40/20 38/20 38/20.8 40/20.8 40/40 30/40 30/60'), ic: [], disler: [] });
  esit('programa girmeyenler', await p.evaluate(() => Array.from(document.querySelectorAll('#camOps .cam-atla li b')).map(e => e.textContent)), ['Alın kanalı', 'Kanal', 'Arka taraf']); esit('girmeyenler resimde', (await yazi()).filter(x => /^(Girmedi|2\. )/.test(x)), ['2. bağlamada', 'Girmedi: Alın kanalı', 'Girmedi: Kanal']);
  // freze: aynı ad, sıra ve süre listesi
  await H('CAM.kirli = false, 0'); await yukle(dosya('plaka.step')); esit('freze yazıları', await yazi(), ['1 Punta', '2 Delme Ø6,6', '3 Delme Ø8,5', '4 Delik frezeleme Ø11', '5 Delik frezeleme Ø30', '6 Kontur dış 100×60']);
  esit('freze süresi', await H('(function(){ var s = CAM.son.sim, g = s.gruplar[1], S = Number(/T2 M6[\\s\\S]*? S(\\d+) M3/.exec(CAM.nc)[1]); return [s.gruplar.length, s.gruplar.every(function(x){ return x.op && x.kes > 0; }), Math.abs(s.gruplar.reduce(function(a, x){ return a + x.top; }, 0) - s.sure) < 1e-9, Math.abs(g.kes - g.op.adet * (g.op.derin + 3) / Math.round(S * g.op.f)) < 1e-6]; })()'), [6, true, true, true]);

  // 10) taretteki takımlar, U matkap, G dişi, çubuk çekme ve çubuk döngüsü (r470). G1/2" soket, Ø27 çubuk, 1 m'den 25 adet
  await H('CAM_AYAR.takimlar = window.__taret, 0'); const pens = { pensAc: 'M69', pensKapa: 'M68' }; // M kodları örnek: gerçek kodu kullanıcı girer
  const g12 = { ic: 'ic', g: '1/2', d: 20.955, p: 1.8143, z0: 0, z1: 36, kanal: false }, boru = { ham: 27, hamOto: false, alinPay: 0.5, disari: '60', cubukAdet: '25', dis: S('25/0 26/0.5 26/34'), ic: S('21/0 18.63/1.2 18.63/34'), disler: [g12], ayar: pens };
  const uyr = async () => (await sonuc()).uyari.filter(x => !/Taretteki takım listesi/.test(x)), acik = () => H('CAM.son.ops.filter(function(o){ return o.ac; }).map(function(o){ return o.k + ":T" + o.t; }).join(" ")');
  await elle(boru); esit('G1/2" soket benzetimi', [(await sonuc()).hata, await uyr()], [[], []]);
  esit('soket taretteki takımlarla işlenir', await acik(), 'alin:T1 matkap:T3 icfinis:T5 disfinis:T1 icdis:T6 kesme:T7 cek:T8');
  const cnc = await H('CAM.nc'), var_ = (ad, metin, parca) => { n++; if (!metin.includes(parca)) l.push(ad + ': NC metninde yok: ' + JSON.stringify(parca)); };
  var_('ana program', cnc, 'M98 P6001\nM98 P00247001\nM30\n\nO6001(SOKET - PARCA)'); var_('U matkap gagalamadan iner', cnc, 'G97 S2250 M3\nG0 X0 Z5. M8\nG0 Z2.\nG1 Z-37. F0.08\nG0 Z5.');
  var_('G1/2" diş', cnc, 'G76 P020055 Q50 R0.03\nG76 X20.955 Z-36. P1162 Q411 F1.8143'); var_('iç finiş dişin bittiği yeri geçer', cnc, 'X18.63 Z-1.2\nZ-36.5\n');
  var_('çubuk çekme', cnc, 'T0808\nM5\nG4 X1.\nG0 X0 Z5.\nG0 Z-33.\nG98 G1 Z-51. F2000\nM69 (PENS AC)\nG4 X1.\nG1 Z-14.5 F2000\nM68 (PENS KAPA)\nG4 X1.\nG1 Z3.5 F2000\nG99\nG28 U0 W0\nM98 P6001\nM99');
  // elle hesap: S2250, F0,08, 39 mm yol → 13 sn; çekme yolu 18 + 36,5 + 18 mm / 2000 mm/dk + 3 sn bekleme
  esit('U matkap ve çekme süresi', await H('(function(){ var g = CAM.son.sim.gruplar, b = function(k){ return g.find(function(x){ return x.k === k; }); }; return [Math.round(b("matkap").kes * 600) / 10, Math.round(b("cek").bek * 600) / 10]; })()'), [13, 5.2]);
  esit('çubuk hesabı', await H('(function(){ var c = CAM.son.p.cubuk; return [c.boy, c.birim, c.oto, c.sigar, c.artik]; })()'), [1000, 36.5, 26, 27, 87.5]);
  const sure1 = await H('CAM.son.sim.sure'); await H('CAM.cubukAdet = "10", camHesapla(), 0'); esit('süre bir parçanın süresidir', Math.abs(await H('CAM.son.sim.sure') - sure1) < 1e-9, true); await H('CAM.cubukAdet = "25", camHesapla(), 0');
  for (const [ad, m, re] of [['yanlış çekme boyu', cnc.replace('G1 Z-14.5 F2000', 'G1 Z-24.5 F2000'), /26\.5 mm çekiliyor, 36\.5/], ['mil dönerken pens', cnc.replace(/\nM5(?=\n)/g, ''), /dönerken pens/], ['çubuğa hızlı dalma', cnc.replace('G0 Z-33.', 'G0 Z-45.'), /çekici hızlı/], ['tutmadan pens açma', cnc.replace('G98 G1 Z-51.', 'G98 G1 Z-34.'), /tutmadan pens/],
    ['pens kapanmıyor', cnc.replace('M68 (PENS KAPA)\n', ''), /pens açık kalıyor/], ['G99 unutuldu', cnc.replace('G99\nG28 U0 W0\nM98', 'G28 U0 W0\nM98').replace('G97 G99', 'G97'), /öncesinde G99 yok/], ['alt program yok', cnc.replace('\nO7001', '\nO7003'), /pens açılıp kapanmıyor/], ['çubuktan uzun döngü', cnc.replace('P00247001', 'P00307001'), /en çok 27 parça/]]){
    n++; const h = await H('camTornaSim(' + JSON.stringify(m) + ', CAM.son.p).hata'); if (m === cnc || !h.some(x => re.test(x))) l.push('bozuk çubuk programı yakalanmadı (' + ad + '): ' + JSON.stringify(h));
  }
  const dene = async (ad, ek, hata) => { await elle(Object.assign({}, boru, ek)); n++; const h = (await sonuc()).hata; if (hata ? !h.some(x => hata.test(x)) : h.length) l.push(ad + ': ' + JSON.stringify(h)); return H('CAM.nc'); };
  var_('pens kodu girilmeden durur', await dene('pens kodu yok', { ayar: null }, /pens açma M kodu girilmedi/), 'M0 (PENS AC KODU GIRILMEDI)');
  await dene('sığmayan adet', { cubukAdet: '30' }, /30 adet çıkmaz.*en çok 27/); await dene('kısa bağlama', { disari: '45' }, /45 mm dışarıda.*En az 53 mm/); await dene('M99 ile çubuk çekme', { ayar: Object.assign({ bitis: 'M99' }, pens) }, /M30 olmalı/);
  var_('L biçimi', await dene('L biçimi', { ayar: Object.assign({ tekrar: 'L' }, pens) }), 'M98 P7001 L24'); var_('B sistemi', await dene('B sistemi', { ayar: Object.assign({ sistem: 'B' }, pens) }), 'G94 G1 Z-51. F2000'); var_('numara çakışmaz', await dene('6000 sırası', { no: '6500' }), 'M98 P4500\nM98 P00245500\nM30');
  await dene('G3/4" soket', { ham: 33, dis: S('31/0 32/0.5 32/34'), ic: S('26.5/0 24.12/1.2 24.12/34'), disler: [Object.assign({}, g12, { g: '3/4', d: 26.441 })] }); esit('G3/4" soket Ø23 U matkapla delinir', await H('CAM.son.ops.find(function(o){ return o.k === "matkap"; }).cap'), 23);
  await dene('kalın çubuk', { ham: 30 }); esit('talaş çoksa dış kaba açılır', /diskaba:T1/.test(await acik()), true);
  // ölçülen çevrim: karşılaştırma ve tek düğmeyle eşitleme; takım listesi makineye kaydedilir
  await elle(Object.assign({}, boru, { olculen: '110', makineId: await H('state.makineler[0].id') })); const tik = s => p.evaluate(x => document.querySelector(x).click(), s);
  esit('tezgâhla karşılaştırma', await p.evaluate(() => /tezgâhta 1 dk 50 sn: hesap .* kısa/.test(document.querySelector('#panel-cam').textContent)), true);
  await tik('[data-camis="duzelt"]'); esit('hesap tezgâha eşitlenir', [Math.abs(await H('CAM.son.sim.sure * 60') - 110) < 0.6, await p.evaluate(() => /tezgâhta 1 dk 50 sn: aynı/.test(document.querySelector('#panel-cam').textContent))], [true, true]);
  await p.evaluate(() => { const e = document.querySelector('[data-cam="takim.2.t"]'); e.value = '11'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); await H('camYenile(true), 0');
  esit('taretteki T numarası programa geçer', [/matkap:T11/.test(await acik()), /\nT1111\n/.test(await H('CAM.nc'))], [true, true]);
  esit('liste kaydedilmeden uyarır', (await sonuc()).uyari.some(x => /Taretteki takım listesi/.test(x)), true); await tik('#camTaret [data-camis="ayarkaydet"]');
  await p.waitForFunction(() => window.__ozerp.hesapla('camTaretKayitli()'), null, { timeout: 5000 }).catch(() => {}); await H('camYenile(true), 0');
  esit('liste makineye kaydedilir', [await sonuc(), await H('state.makineler[0].camAyar.torna.takimlar[2].t'), await H('camAyarAl().pensAc')], [{ hata: [], uyari: [] }, 11, 'M69']);
  // eski kayıt: hesap değişmiş olsa da kayıttaki metin korunur, sorulmadan değiştirilmez
  await p.evaluate(() => document.querySelector('[data-camis="kaydet"]').click()); await p.waitForFunction(() => (window.__ozerp.state().cncProgramlari || []).some(r => r.ad === 'Soket'), null, { timeout: 5000 }).catch(() => {});
  esit('eski kaydın metni korunur', await H('(function(){ var r = state.cncProgramlari.find(function(x){ return x.ad === "Soket"; }), a = r.nc; camAc(r.id); var ayni = [CAM.nc === a, !!CAM.elle, CAM.olculen, CAM.cubukAdet]; r.nc = a.replace("F0.08", "F0.05"); CAM.kirli = false; camAc(r.id); return ayni.concat([CAM.nc === r.nc, !!CAM.kayitMetni]); })()'), [true, false, '110', '25', true, true]);
  await tik('[data-camis="olustur"]'); esit('yeniden oluşturunca yeni metin gelir', [await H('/F0\\.08/.test(CAM.nc)'), await H('!!CAM.kayitMetni')], [true, false]);
  return { l, n };
};
