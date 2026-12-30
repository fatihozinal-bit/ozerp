// r497: maaş hesabı yıl yıl: 2026 bordrosu 2026'nın, 2027 bordrosu 2027'nin asgari ücreti ve vergi dilimleriyle; bir yılın değerini yazmak diğerini değiştirmez.
// Beklenen 2027 rakamları açıklanan asgari ücret tablosundan: brüt 42.966, net 36.521,10, işverene 53.170,43 (teşviksiz), 51.022,13 (5 puan imalat teşviki).
// Tek başına: node test/maas.js
'use strict';
const { baslat } = require('./sunucu');
const { ornekVeri } = require('./ornek-veri');

async function maasDene(tarayici){
  const l = [], hatalar = []; let n = 0;
  const yuv = v => typeof v === 'number' ? Math.round(v * 100) / 100 : Array.isArray(v) ? v.map(yuv) : v;
  const tut = (ad, x, y) => { n++; if (JSON.stringify(yuv(x)) !== JSON.stringify(yuv(y))) l.push(ad + ': beklenen ' + JSON.stringify(yuv(y)) + ', bulunan ' + JSON.stringify(yuv(x))); };
  async function ac(saat, sirket){
    const veri = ornekVeri(); if (sirket) Object.keys(veri).filter(k => /^config\//.test(k)).forEach(k => { veri[k] = Object.assign({}, veri[k], { data: Object.assign({}, veri[k].data, { sirket: Object.assign({}, veri[k].data.sirket, sirket) }) }); });
    const s = await baslat(veri, 0), ctx = await tarayici.newContext({ viewport: { width: 1400, height: 1000 }, timezoneId: 'Europe/Istanbul', locale: 'tr-TR', serviceWorkers: 'block' });
    await ctx.route(u => u.hostname !== '127.0.0.1', r => r.fulfill({ status: 200, body: '' }));
    const p = await ctx.newPage(); await p.clock.setFixedTime(new Date(saat));
    p.on('pageerror', e => hatalar.push('sayfa hatası: ' + e.message)); p.on('console', m => { if (m.type() === 'error') hatalar.push('konsol: ' + m.text().slice(0, 300)); });
    await p.goto('http://127.0.0.1:' + s.port + '/'); await p.waitForFunction(() => window.__ozerp && window.__ozerp.state().config && document.querySelector('#anaSimge .ana-s'), null, { timeout: 30000 }); await p.waitForTimeout(400);
    return { p, H: e => p.evaluate(e => window.__ozerp.hesapla(e), e), git: async t => { await p.evaluate(t => document.querySelector('.navbtn[data-tab="' + t + '"]').click(), t); await p.waitForTimeout(250); }, kapat: async () => { await ctx.close(); s.sunucu.close(); } };
  }
  const yil = (A, y) => A.H('(function(){ var y = KV_MODEL.yilParam(kvParam(), ' + y + '); return [y.asgari, y.dil[0], y.dil[3], y.destek, y.tavan]; })()');
  const ay = (A, a) => A.H("(function(){ var b = personelAyBordroTL(state.personel.find(function(x){ return x.id === 'p1'; }), '" + a + "'); return [b.brut, b.maliyet]; })()");
  const D26 = [33030, 190000, 5300000, 0, 297270], D27 = [42966, 240000, 6700000, 0, 386694];
  const isler = [
    async function hesap(){
      const A = await ac('2027-01-15T10:00:00+03:00');
      tut('2026 değerleri', await yil(A, 2026), D26); tut('2027 değerleri', await yil(A, 2027), D27);
      tut('2028 son bilinen yıldan tahmin', await yil(A, 2028), [53707.5, 300000, 8375000, 0, 483367.5]);
      tut('2027 asgari ücretlinin brütü ve maliyeti', await A.H('(function(){ var yp = KV_MODEL.yilParam(kvParam(), 2027); return [false, true].map(function(t){ var b = KV_MODEL.bordro(36521.10, 0, 1, yp, t); return [Math.round(b.brut), Math.round(b.maliyet * 10) / 10]; }); })()'), [[42966, 53170.4], [42966, 51022.1]]);
      const t = 297270;
      tut('SGK tavanı üstünde prim (kart hesabı)', await A.H('(function(){ var b = KV_MODEL.bordroBrut(400000, 0, 1, KV_MODEL.yilParam(kvParam(), 2026), false); return [b.sgkIsci, b.issizIsci, b.isvSgk, b.isvIssiz]; })()'), [t * 0.14, t * 0.01, t * 0.2175, t * 0.02]);
      tut('SGK tavanı üstünde prim (kişi kişi bordro)', await A.H("(function(){ var s = { brut: 400000, gun: 30 }; bkIsveren(s, bkBaglam('2026-11')); return [s.isvBrut, s.isvIssiz]; })()"), [t * 0.2175, t * 0.02]);
      tut('netten brüte, brütten nete aynı', await A.H('(function(){ var yp = KV_MODEL.yilParam(kvParam(), 2026); return [30000, 90000, 320000].map(function(x){ return Math.round(KV_MODEL.bordroBrut(KV_MODEL.bordro(x, 0, 1, yp, false).brut, 0, 1, yp, false).net); }); })()'), [30000, 90000, 320000]);
      tut('2027 bordrosunda tahmin notu', await A.H("bordroOtoHesap('2027-01').uyari.filter(function(x){ return /2027 gelir vergisi dilimleri henüz tahmini/.test(x); }).length + ',' + bordroOtoHesap('2026-12').uyari.filter(function(x){ return /tahmini/.test(x); }).length"), '1,0');
      await A.kapat();
    },
    async function tanimlar(){
      const A = await ac('2026-12-30T10:00:00+03:00'), { p, H } = A, kas = await ay(A, '2026-11'), oca = await ay(A, '2027-01');
      await A.git('tanimlar');
      const yaz = (k, v) => p.evaluate(([k, v]) => { const i = document.querySelector('[data-sirketyil="' + k + '"]'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, [k, String(v)]);
      const kaydet = async () => { await p.evaluate(() => { document.activeElement.blur(); document.getElementById('tanimKaydetBtn').click(); }); await p.waitForFunction(() => document.getElementById('tanimKaydetBtn').disabled, null, { timeout: 5000 }); await p.waitForTimeout(300); };
      const kutu = k => p.evaluate(k => { const i = document.querySelector('[data-sirketyil="' + k + '"]'); return [Number(i.value), i.nextElementSibling.textContent]; }, k), elle = () => H('state.config.sirket.yillar');
      tut('tabloda 2027', [await kutu('2027|asgariBrut'), await kutu('2027|dilimler|0'), await kutu('2027|destek')], [[42966, 'resmî'], [240000, 'tahmin'], [2270, 'resmî']]);
      await yaz('2027|asgariBrut', 43000); await kaydet();
      tut('yalnız değişen yıl kaydedilir', await elle(), { 2027: { asgariBrut: 43000 } }); tut('tablo yeniden çizilir', await kutu('2027|asgariBrut'), [43000, 'elle yazıldı']);
      tut('2027 değişince 2026 aynı', [await yil(A, 2026), await ay(A, '2026-11')], [D26, kas]); tut('2027 bordrosu değişir', JSON.stringify(await ay(A, '2027-01')) !== JSON.stringify(oca), true);
      await yaz('2027|dilimler|0', 245000); await kaydet();
      tut('dilimler birlikte kaydedilir', await elle(), { 2027: { asgariBrut: 43000, dilimler: [245000, 500000, 1900000, 6700000] } });
      tut('yayımlanan dilim yazılınca tahmin notu kalkar', await H("bordroOtoHesap('2027-01').uyari.some(function(x){ return /tahmini/.test(x); })"), false);
      await yaz('2027|asgariBrut', ''); await yaz('2027|dilimler|0', ''); await kaydet();
      tut('boşaltınca programın değeri gelir', [await elle(), await yil(A, 2027), await ay(A, '2027-01')], [{}, D27, oca]);
      await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(250);
      tut('telefonda tablo taşmaz', await p.evaluate(() => { const t = document.getElementById('sirketYilTablo'), k = t.parentElement; return [t.classList.contains('mk'), t.scrollWidth <= k.clientWidth + 1, [...t.querySelectorAll('input')].every(i => i.scrollWidth <= i.clientWidth + 1)]; }), [false, true, true]);
      await A.kapat();
    },
    // önceki sürümde tek kutuya yazılmış değerler
    async function eskiKayit2027(){
      const A = await ac('2027-01-15T10:00:00+03:00', { asgariBrut: 42966, asgariDestek: 2270, asgariDestekVar: true, asgariDestekSonYil: 2027 });
      tut('eski kutuda 2027 tutarı: 2026 bozulmaz', await yil(A, 2026), [33030, 190000, 5300000, 1270, 297270]); tut('eski kutuda 2027 tutarı: 2027 doğru', await yil(A, 2027), [42966, 240000, 6700000, 2270, 386694]);
      tut('açıklanmayan yılda destek yok', (await yil(A, 2028))[3], 0); await A.kapat();
    },
    async function eskiKayit2026(){
      const A = await ac('2026-12-08T10:00:00+03:00', { asgariBrut: 33500 }); tut('eski kutudaki başka tutar yalnız 2026\'ya sayılır', [(await yil(A, 2026))[0], (await yil(A, 2027))[0]], [33500, 42966]); await A.kapat();
    }
  ];
  await Promise.all(isler.map(async f => { try { await f(); } catch (e){ l.push(f.name + ' çalışamadı: ' + String(e && e.message || e).slice(0, 400)); } }));
  return { l: l.concat(Array.from(new Set(hatalar))), n };
}
module.exports = { maasDene };
if (require.main === module) (async () => { const { chromium } = require('playwright'); const b = await chromium.launch(), t = Date.now(), s = await maasDene(b); console.log(s.n + ' denetim, ' + s.l.length + ' hata, ' + (Date.now() - t) + ' ms\n' + s.l.join('\n')); await b.close(); process.exit(s.l.length ? 1 : 0); })();
