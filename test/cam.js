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
  return { l, n };
};
