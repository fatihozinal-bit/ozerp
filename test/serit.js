// r477: açık sayfalar şeridi ve klavye kısayolları
'use strict';
const { gecmisAc } = require('./gezinme');

async function seritDene(p){
  const l = [], bekle = ms => p.waitForTimeout(ms), E = x => p.evaluate(x => window.__ozerp.hesapla(x), x); let n = 0;
  const tut = (ad, bulunan, beklenen) => { n++; if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  const git = async s => { await E('gitSekme(' + JSON.stringify(s) + '), 0'); await bekle(120); };
  const serit = () => p.evaluate(() => { const k = document.getElementById('acikSayfalar'); return k.offsetParent ? Array.from(k.children).map(x => x.dataset.serit + (x.classList.contains('acik') ? '*' : '')).join(' ') : ''; });
  // ham fare: p.click tıklamadan önce sayfayı kendisi kaydırabiliyor
  const bas = async (s, ne, dugme) => {
    const y = await p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, '#acikSayfalar [data-serit="' + s + '"] ' + (ne || '.as-ad'));
    await p.mouse.click(y[0], y[1], { button: dugme || 'left' }); await bekle(450);
  };
  const tus = async t => { await p.keyboard.press(t); await bekle(200); };
  const sayfa = () => p.evaluate(() => document.querySelector('section.panel.active').id.slice(6));
  const pencere = () => p.evaluate(() => document.getElementById('formOverlay').classList.contains('open') ? document.getElementById('formTitle').textContent : '');
  const yer = () => p.evaluate(() => { const P = document.querySelector('section.panel.active'), k = Array.from(P.querySelectorAll('.tg-kutu')).find(e => e.offsetParent), a = P.querySelector('.liste-arac input[type=search]'); return [P.id.slice(6), Math.round(scrollY), k ? Math.round(k.scrollTop) : 0, a ? a.value : '', P.querySelectorAll(':is(tr.tg-ac, .tg-yan) .recordrow').length]; });
  const birak = await gecmisAc(p);
  try {
    await p.setViewportSize({ width: 1366, height: 800 }); await E('(_serit.kul = null, sessionStorage.removeItem(SERIT_KEY), seritGuncelle(), 0)');
    const boy = () => p.evaluate(() => document.querySelector('main > .topbar').offsetHeight), boy1 = await boy();
    tut('tek sayfada şerit yok', await serit(), '');
    await git('faturalar'); await git('carihesap');
    tut('açılan sayfalar sırayla', await serit(), 'ozet faturalar carihesap*'); tut('üst çubuğun yüksekliği değişmez', await boy(), boy1);

    // Şeritten dönülen sayfa bırakıldığı gibi; menüden açılan baştan; Geri şeritten önceki sayfaya
    await git('faturalar');
    await p.evaluate(() => { const i = document.querySelector('#panel-faturalar .liste-arac input[type=search]'); i.value = 'müşteri b'; i.dispatchEvent(new Event('input')); }); await bekle(80);
    await p.evaluate(() => document.querySelectorAll('#panel-faturalar tr.tg-satir')[6].cells[1].click()); await bekle(120);
    await p.evaluate(() => { scrollTo(0, 60); document.querySelector('#panel-faturalar .tg-kutu').scrollTop = 150; }); await bekle(120);
    const f = await yer(); await bas('carihesap'); tut('şeritten açılan sayfa', await sayfa(), 'carihesap');
    await p.evaluate(() => scrollTo(0, 300)); await bekle(80); const c = await yer();
    await bas('faturalar'); tut('şeritten dönülen sayfa bırakıldığı gibi', await yer(), f);
    await p.evaluate(() => history.back()); await bekle(480); tut('şeritten sonra Geri', await yer(), c);
    await git('faturalar'); tut('menüden açılan sayfa baştan', (await yer())[1], 0);
    await p.evaluate(() => document.querySelector('#panel-faturalar .la-temizle').click());

    // Kapatma: ×, orta tık, Alt+W, sağ tık
    await git('kayitlar'); await git('giderler'); tut('beş sayfa', await serit(), 'ozet faturalar carihesap kayitlar giderler*');
    await bas('carihesap', '.as-ad', 'middle'); tut('orta tık kapatır, sayfa değişmez', await serit(), 'ozet faturalar kayitlar giderler*');
    await bas('faturalar', '.as-x'); tut('× kapatır', await serit(), 'ozet kayitlar giderler*');
    await git('kayitlar'); await tus('Alt+w'); tut('Alt+W: komşu sayfaya geçer', [await serit(), await sayfa()], ['ozet giderler*', 'giderler']);
    await bas('ozet', '.as-ad', 'right');
    const menu = await p.evaluate(() => Array.from(document.querySelectorAll('.islem-menu button')).map(b => b.textContent.trim()));
    for (const x of ['Kapat', 'Diğerlerini kapat', 'Yeni sekmede aç']) tut('sağ tık menüsü: ' + x, menu.some(m => m.indexOf(x) === 0), true);
    await p.evaluate(() => Array.from(document.querySelectorAll('.islem-menu button')).find(b => /^Diğerlerini kapat/.test(b.textContent.trim())).click()); await bekle(250);
    tut('diğerlerini kapat', [await serit(), await sayfa()], ['', 'ozet']); await tus('Alt+w'); tut('son sayfa kapanmaz', await sayfa(), 'ozet');

    // En çok 9: en uzun süredir bakılmayan düşer
    for (const s of ['faturalar', 'carihesap', 'kayitlar', 'giderler', 'stok', 'teklifler', 'siparisler', 'sevkiyat']) await git(s);
    await git('ozet'); await git('raporlar'); tut('onuncu sayfa', await serit(), 'ozet carihesap kayitlar giderler stok teklifler siparisler sevkiyat raporlar*');
    tut('bulunulan sayfa şeritte görünür, yana taşma yok', await p.evaluate(() => { const k = document.getElementById('acikSayfalar').getBoundingClientRect(), a = document.querySelector('#acikSayfalar .acik').getBoundingClientRect(); return [a.left >= k.left - 1 && a.right <= k.right + 1, document.documentElement.scrollWidth > innerWidth]; }), [true, false]);

    // Kısayollar
    await tus('Alt+2'); tut('Alt+2', await sayfa(), 'carihesap');
    await p.keyboard.down('Alt'); await bekle(500); tut('Alt basılıyken numaralar', await p.evaluate(() => getComputedStyle(document.querySelector('.as-no')).display), 'flex');
    await p.keyboard.up('Alt'); tut('Alt bırakılınca numara yok', await p.evaluate(() => getComputedStyle(document.querySelector('.as-no')).display), 'none');
    await tus('Control+Alt+3'); tut('AltGr sayfa değiştirmez', await sayfa(), 'carihesap');
    await tus('Alt+4'); await tus('/'); tut('/ listede arar', await p.evaluate(() => !!document.activeElement.closest('#panel-giderler .liste-arac')), true);
    await tus('Alt+2'); await tus('Alt+w'); await p.keyboard.type('?/'); tut('yazarken kısayol çalışmaz', [await sayfa(), await pencere(), await p.evaluate(() => document.activeElement.value)], ['giderler', '', '?/']);
    await p.evaluate(() => { const i = document.activeElement; i.value = ''; i.dispatchEvent(new Event('input')); i.blur(); });
    await tus('?'); tut('? kısayolları açar', await pencere(), 'Klavye kısayolları'); await tus('Alt+2'); tut('pencere açıkken sayfa değişmez', await sayfa(), 'giderler');
    await tus('Escape'); tut('Esc kapatır', await pencere(), '');
    await tus('Alt+n'); tut('Alt+N yeni gider', /gider/i.test(await pencere()), true); await tus('Escape');
    await git('kasabanka'); await tus('Alt+n'); await bekle(150); tut('Alt+N Kasa & Banka', !!(await pencere()), true); await tus('Escape');

    // Sayfa aşağıdayken üst çubukta arama sayfayı kaydırmaz
    await git('kayitlar'); await p.evaluate(() => scrollTo(0, 1500)); await bekle(80); await tus('Control+k'); await p.keyboard.type('fat'); await bekle(150);
    tut('Ctrl+K ve yazma sayfayı kaydırmaz', await p.evaluate(() => Math.round(scrollY)), 1500); await tus('Escape');

    // Yetki, kullanıcı değişimi, dar ekran
    tut('izinli olmayan sayfa şeritte yok', await E('(function(){ var e = sekmeIzinli; sekmeIzinli = function(t){ return t !== "stok" && e(t); }; try { return seritListe().indexOf("stok"); } finally { sekmeIzinli = e; } })()'), -1);
    tut('yenilenince şerit kalır', await E('(function(){ var a = seritListe().join(); _serit.kul = null; return a === seritListe().join() && a.length > 20; })()'), true);
    tut('başka kullanıcıda boş', await E('(function(){ var e = aktifKullaniciId; aktifKullaniciId = function(){ return "baska"; }; try { return seritListe().length; } finally { aktifKullaniciId = e; _serit.kul = null; } })()'), 0);
    for (const w of [390, 861]){ await p.setViewportSize({ width: w, height: 800 }); await bekle(120); tut(w + ' px ekranda şerit yok', await serit(), ''); }
    const s = await sayfa(); await tus('Alt+2'); tut('şerit yokken Alt+2 bir şey yapmaz', await sayfa(), s);
  } finally { await birak(); await E('(_serit.kul = null, sessionStorage.removeItem(SERIT_KEY), seritCiz(), 0)'); }
  return { l, n };
}
module.exports = { seritDene };
