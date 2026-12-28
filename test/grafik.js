// r484: Üretim Kayıtları ve Duruş Kayıtları'ndaki grafik — çubuklar Özet'le ve listeyle aynı toplamı vermeli; listedeki arama ve seçimler grafiğe
// uygulanmalı; çubuğa tıklayınca liste o döneme süzülmeli, yeniden tıklayınca önceki seçime dönmeli; tutar yetkisi olmayan ₺ görmemeli;
// telefonda bölüm kapalı başlamalı.
'use strict';

async function grafikDene(p){
  const l = [], bekle = ms => p.waitForTimeout(ms), E = x => p.evaluate(x => window.__ozerp.hesapla(x), x); let n = 0;
  const tut = (ad, bulunan, beklenen) => { n++; if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  const yakin = (ad, a, b) => { n++; if (!(Math.abs(a - b) <= 0.01)) l.push(ad + ': beklenen ' + b + ', bulunan ' + a); };
  const tikla = sec => p.evaluate(s => document.querySelector(s).click(), sec), git = async s => { await tikla('.navbtn[data-tab="' + s + '"]'); await bekle(200); };
  // S grafiğinin i'nci çubuğunda fare olayı
  const fare = (ad, tur, i, tip) => p.evaluate(([ad, tur, i, tip]) => {
    const S = window.__ozerp.hesapla('SG.' + ad), svg = S.kap.querySelector('svg'), r = svg.getBoundingClientRect(), G = S.geo;
    const o = { bubbles: true, cancelable: true, clientX: r.left + (G.pl + (i + 0.5) * G.adim) * r.width / G.W, clientY: r.top + r.height / 2, pointerType: tip || 'mouse' };
    svg.querySelector('.sg-hit').dispatchEvent(tur === 'click' ? new MouseEvent('click', o) : new PointerEvent(tur, o));
  }, [ad, tur, i, tip]);
  const bas = async (ad, i, tip) => { await fare(ad, 'pointerdown', i, tip); await fare(ad, 'click', i, tip); await bekle(80); };
  const suz = (liste, lf) => E('(function(){ var a = tgAyar(' + JSON.stringify(liste) + '), lf = ' + JSON.stringify(lf) + '; if (lf) a.lf = lf; else delete a.lf; tgAyarYaz(' + JSON.stringify(liste) + ', a); listeAraclariniUygula(); })(), 0');
  const ara = (liste, q) => E('LISTE_FILTRE.' + liste + ' = ' + JSON.stringify(q) + ', filtreUygula(byId("' + liste + '"), byId("' + liste + '")._lfArac), 0');
  const kov = ad => E('SG.' + ad + '.V.kov.map(function(k){ return { bas: k.bas, bit: k.bit, top: k.top, tl: k.tl, n: k.n, ic: k.ic, uzun: k.uzun }; })');
  const mod = m => tikla('[data-kayitgrafik="' + m + '"]');
  const gorunenYazi = sec => p.evaluate(s => document.querySelector(s).innerText, sec);

  // ---------- Üretim Kayıtları ----------
  await git('kayitlar');
  if (!await p.$('#kayitGrafik svg')) return { l: ['Üretim Kayıtları: grafik çizilmedi'], n: 1 };
  const ozet = { gun: 'function(g){ return g; }', hafta: 'ozetHaftaBasi', ay: 'function(g){ return g.slice(0, 7) + "-01"; }' };
  const ozetle = async ne => { for (const m of ['gun', 'hafta', 'ay']){ // her çubuk Özet'teki üretimle aynı (adet ve ₺ karşılığı)
    await mod(m); const K = await kov('kayit'), O = await E('ozetUretimKovala(' + ozet[m] + ', "", "")');
    const f = K.filter(k => Math.abs(k.top - ((O[k.bas] || {}).adet || 0)) > 0.01 || Math.abs(k.tl - ((O[k.bas] || {}).tl || 0)) > 0.5);
    tut(ne + ' ' + m + ': Özet\'le tutmayan çubuk', f.map(k => k.bas), []); tut(ne + ' ' + m + ': dolu çubuk var', K.some(k => k.top > 0), true);
  } };
  await ozetle('üretim');
  // birkaç günlük (ay sonunu aşan) kayıt ve ara operasyon: Özet'teki sayım kuralı
  await E('(window.__eskiU = state.uretim, window.__eskiI = state.isemirleri, 0)');
  await E('(function(){ var u = state.uretim[0], ek = function(id, o){ return Object.assign({}, u, { id: id, bitisTarih: "", operasyon: "", isEmriId: null, stokGiris: 0 }, o); };' +
    'state.isemirleri = state.isemirleri.concat([{ id: "ieG", no: "TEST", urunId: u.urunId, planlanan: 500, gerekliOperasyonlar: ["Op A", "Op B"], durum: "Açık", tarih: "2026-12-01" }]);' +
    'state.uretim = [ek("gA", { tarih: "2026-12-02", isEmriId: "ieG", operasyon: "Op A", adet: 500, fireAdet: 100 }), ek("gB", { tarih: "2026-12-03", isEmriId: "ieG", operasyon: "Op B", adet: 450, fireAdet: 0 }), ek("gC", { tarih: "2026-11-29", bitisTarih: "2026-12-03", adet: 1000, fireAdet: 10 })].concat(state.uretim); renderAllNow(); })(), 0');
  await bekle(80); await ozetle('ara operasyon ve birkaç günlük kayıtla');
  tut('ara operasyon notu', /1 ara operasyon kaydı adede girmedi/.test(await gorunenYazi('#kayitGrafik .sg-not')), true);
  await ara('kayitTablo', 'op a'); tut('yalnız ara operasyon süzülürse onun adedi', [await E('SG.kayit.T.adet'), /hepsi ara operasyon/.test(await gorunenYazi('#kayitGrafik .sg-not'))], [500, true]); await ara('kayitTablo', '');
  await mod('gun'); let K = await kov('kayit'), i = K.findIndex(k => k.bas === '2026-12-02');
  await fare('kayit', 'pointermove', i); const ip = await gorunenYazi('#kayitGrafik .kbg-ipucu');
  tut('ipucu: gün, adet, ₺', [/^02\.12\.2026 Çarşamba/.test(ip), ip.indexOf('₺') > 0, ip.indexOf(K[i].n + ' kayıt') > 0], [true, true, true]);
  await bas('kayit', i);
  tut('güne tıklayınca liste (birkaç günlük kayıt dahil)', await E('[byId("kayitTablo")._parca.gor.length, byId("kayitTablo")._parca.gor.some(function(k){ return k.id === "gC"; })]'), [K[i].n, true]);
  await bas('kayit', i); await E('(state.uretim = window.__eskiU, state.isemirleri = window.__eskiI, renderAllNow(), 0)'); await bekle(80);
  // seçimler: ürün
  K = await kov('kayit'); const renk = await E('SG.kayit.V.seri.map(function(s){ return [s.ad, s.renk]; })'), toplam = await E('byId("kayitTablo")._parca.liste.length');
  tut('birden çok ürün ayrı renkte', new Set(renk.map(r => r[1])).size, renk.length);
  const urun = await E('(function(){ var s = SG.kayit.V.seri[1].ad; return byId("kayitTablo")._parca.liste.map(function(k){ return urunAdiById(k.urunId); }).find(function(a){ return a.slice(-s.length) === s; }); })()');
  await suz('kayitTablo', { cari: urun });
  tut('ürün seçilince tek renk, aynı renk', await E('SG.kayit.V.seri.map(function(s){ return [s.ad, s.renk]; })'), [renk[1]]);
  await suz('kayitTablo', { cari: urun, donem: 'gecenay' });
  const g = await E('(function(){ var P = byId("kayitTablo")._parca.gor; return { a: toplamla(P, function(k){ return k.adet; }), f: toplamla(P, function(k){ return k.fireAdet; }), T: SG.kayit.T, n: P.length }; })()');
  yakin('ürün + geçen ay: adet listeyle aynı', g.T.adet, g.a); yakin('ürün + geçen ay: fire listeyle aynı', g.T.fire, g.f); tut('ürün + geçen ay: kayıt sayısı', g.T.n, g.n);
  tut('geçen ay gün gün', (k => [k[0].bas, k[k.length - 1].bas])(await kov('kayit')), ['2026-11-01', '2026-11-30']);
  // tıkla → o gün; başka güne tıkla; yeniden tıkla → önceki seçim (geçen ay)
  const once = await kov('kayit'), gun = once.findIndex(k => k.n > 0), gun2 = once.findIndex((k, j) => j > gun && k.n > 0);
  await bas('kayit', gun); await bas('kayit', gun2);
  tut('güne tıklayınca liste süzülür', await E('byId("kayitTablo")._parca.gor.map(function(k){ return k.tarih; }).filter(function(t, i, a){ return a.indexOf(t) === i; })'), [once[gun2].bas]);
  tut('tıklayınca grafik yerinde kalır, seçilen gün öne çıkar', (k => [k[0].bas, k.length, k.filter(x => x.ic).map(x => x.bas)])(await kov('kayit')), [once[0].bas, once.length, [once[gun2].bas]]);
  await bas('kayit', gun2);
  tut('yeniden tıklayınca önceki seçime döner', await E('lfAyar(byId("kayitTablo"))'), { cari: urun, donem: 'gecenay' });
  // uzun aralık: gün gün sığmaz
  await suz('kayitTablo', { donem: 'yil' });
  tut('bütün yıl haftalık çizilir, "Günlük" kapanır', [await E('SG.kayit.V.P.mod'), await p.evaluate(() => document.querySelector('[data-kayitgrafik="gun"]').disabled)], ['hafta', true]);
  yakin('bütün yıl: adet Özet\'le aynı', await E('SG.kayit.T.adet'), await E('ozetUretimKovala(function(){ return "x"; }, "2026-01-01", "2026-12-31").x.adet'));
  await suz('kayitTablo', null); await ara('kayitTablo', '03.02.2026');
  tut('eski gün aranınca grafik o güne gider', (k => [k[k.length - 1].bas, k[k.length - 1].n])(await kov('kayit')), ['2026-02-03', await E('byId("kayitTablo")._parca.gor.length')]);
  await ara('kayitTablo', 'böyle bir kayıt yok'); tut('uyan kayıt yoksa söylenir', /uyan üretim kaydı yok/.test(await gorunenYazi('#kayitGrafik')), true);
  await ara('kayitTablo', '');
  // klavye
  await p.focus('#kayitGrafik svg'); await p.keyboard.press('End'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Enter'); await bekle(80);
  tut('klavyeyle gün seçimi, odak grafikte kalır', [await E('lfAyar(byId("kayitTablo"))'), await p.evaluate(() => document.activeElement === document.querySelector('#kayitGrafik svg'))], [{ donem: 'aralik', bas: '2026-12-07', bit: '2026-12-07' }, true]);
  await p.keyboard.press('Enter'); await bekle(80); tut('klavyeyle seçim kalkar', [await E('lfAyar(byId("kayitTablo"))'), await E('byId("kayitTablo")._parca.gor.length')], [{}, toplam]);
  await p.evaluate(() => document.activeElement.blur());
  // tutar yetkisi olmayan ₺ görmez
  const gizli = await p.evaluate(() => { const v = document.body.classList.contains('maliyet-gizli'); document.body.classList.add('maliyet-gizli'); return v; });
  await E('listeGrafik(byId("kayitTablo")), 0'); await p.evaluate(() => { document.querySelector('#kayitGrafik details').open = true; }); await fare('kayit', 'pointermove', 5); await bekle(60);
  tut('tutar yetkisi yokken ipucu açık', await p.evaluate(() => document.querySelector('#kayitGrafik .kbg-ipucu').hidden), false);
  tut('tutar yetkisi yoksa ₺ yok', (await gorunenYazi('#kayitGrafikBlok')).indexOf('₺'), -1);
  await p.evaluate(v => { document.body.classList.toggle('maliyet-gizli', v); document.querySelector('#kayitGrafik details').open = false; }, gizli); await E('renderAllNow(), 0');

  // ---------- Duruş Kayıtları ----------
  // yalnız önceki ayların duruşlarıyla (bu ay hiç yokken sayfa eskiden boş görünüyordu); başka testlerin eklediği kayıtlar sona kadar ayrılır
  await E('(window.__eskiD = state.duruslar, state.duruslar = state.duruslar.filter(function(d){ return ayAnahtari(d.tarih) < thisMonthKey(); }), window.__oncekiD = state.duruslar, 0)');
  await git('duruslar');
  const D = await E('({ n: state.duruslar.length, dk: toplamla(state.duruslar, durusSuresi) })');
  tut('bu ay duruş yokken de grafik dolu', [D.n > 5, await E('SG.durus.V.kov.some(function(k){ return k.n > 0; })')], [true, true]);
  const dt = () => E('({ n: SG.durus.T.n, dk: SG.durus.T.dk, cubuk: toplamla(SG.durus.V.kov, function(k){ return k.dk; }) })');
  tut('duruş: bütün kayıtlar grafikte', await dt(), { n: D.n, dk: D.dk, cubuk: D.dk });
  await tikla('[data-durusgrafik="makine"]'); tut('makineye göre toplam aynı', await dt(), { n: D.n, dk: D.dk, cubuk: D.dk });
  tut('makineye göre döküm', (await p.$$eval('#durusGrafik .sg-yan .makine-bar-row', r => r.length)), await E('state.duruslar.map(function(d){ return d.makineId; }).filter(function(m, i, a){ return a.indexOf(m) === i; }).length'));
  const dK = await kov('durus'), kas = dK.findIndex(k => k.bas === '2026-11-01'), kn = await E('state.duruslar.filter(function(d){ return ayAnahtari(d.tarih) === "2026-11"; }).length');
  await bas('durus', kas); const gorunenDurus = () => p.evaluate(() => Array.from(document.querySelectorAll('#durusListe > .recordrow')).filter(r => r.offsetParent).length);
  tut('aya tıklayınca liste ve döküm o ay', [await gorunenDurus(), await E('SG.durus.T.n'), /^Kasım 2026/.test(await gorunenYazi('#durusGrafik .sg-ozet'))], [kn, kn, true]);
  await bas('durus', kas); tut('yeniden tıklayınca bütün duruşlar', await gorunenDurus(), D.n);
  await ara('durusListe', 'dik işlem'); tut('listede arama grafiğe uygulanır', await E('SG.durus.T.n'), await gorunenDurus()); await ara('durusListe', '');
  await tikla('[data-durusgrafik="neden"]');
  await E('(state.duruslar = [], renderAllNow(), 0)'); tut('duruş yoksa grafik görünmez', await p.evaluate(() => !!document.querySelector('#durusGrafikBlok').offsetParent), false);
  await E('(state.duruslar = window.__oncekiD.slice(0, 2), renderAllNow(), 0)'); tut('iki kayıtla da çizilir', await E('SG.durus.T.n'), 2);
  await E('(state.duruslar = window.__oncekiD, renderAllNow(), 0)');

  // ---------- telefon ----------
  const boy = p.viewportSize();
  try {
    await p.setViewportSize({ width: 390, height: 844 });
    for (const [ad, sayfa, blok] of [['kayit', 'kayitlar', 'kayitGrafikBlok'], ['durus', 'duruslar', 'durusGrafikBlok']]){
      await git(sayfa); const govde = () => p.evaluate(b => { const s = document.querySelector('#' + b + ' svg.sg-svg'), g = document.querySelector('#' + b + ' > .block-body'); return [!!g.offsetParent, !!(s && s.getBoundingClientRect().right <= innerWidth && s.getBoundingClientRect().width > 250)]; }, blok);
      tut(sayfa + ': telefonda kapalı başlar', (await govde())[0], false);
      await tikla('#' + blok + ' h3'); await bekle(250); tut(sayfa + ': açılınca ekrana sığar', await govde(), [true, true]);
      const j = (await kov(ad)).findIndex(k => k.n > 0), liste = await E('SG.' + ad + '.liste');
      await bas(ad, j, 'touch'); const ilk = await E('lfAyar(byId("' + liste + '"))'); await bas(ad, j, 'touch');
      tut(sayfa + ': ilk dokunuş gösterir, ikincisi süzer', [ilk, (await E('lfAyar(byId("' + liste + '"))')).donem], [{}, 'aralik']);
      await suz(liste, null); await tikla('#' + blok + ' h3');
    }
  } finally { await p.setViewportSize(boy); await bekle(120); }
  await p.evaluate(() => ['ozerp_kayit_grafik', 'ozerp_durus_grafik', 'ozerp_telkat_kayitGrafikBlok', 'ozerp_telkat_durusGrafikBlok'].forEach(k => localStorage.removeItem(k)));
  await E('(SG.kayit.mod = SG.durus.mod = "", state.duruslar = window.__eskiD, renderAllNow(), 0)');
  return { l, n };
}
module.exports = { grafikDene };
