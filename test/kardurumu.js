// r485: Kâr Durumu — dört soruya cevap veren sayfa. Tamamlanan aylar Özet'in kazanç ve vergi zinciriyle, bu ay "Ay sonu tahmini"yle, plan Aylık
// Kapasite'yle aynı olmalı; ekrandaki satırlar toplanınca son satır çıkmalı; her rakam kendi hesap sayfasının formülünde geçmeli; grafik fareyle,
// klavyeyle ve dokunarak çalışmalı; maliyet yetkisi olmayan sayfayı görmemeli; geçmişi kısa, zararda ya da boş işletmede de doğru konuşmalı.
'use strict';

async function karDene(p){
  const l = [], bekle = ms => p.waitForTimeout(ms), E = x => p.evaluate(x => window.__ozerp.hesapla(x), x); let n = 0;
  const tut = (ad, bulunan, beklenen) => { n++; if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  const yakin = (ad, a, b, pay) => { n++; if (!(Math.abs(a - b) <= (pay == null ? 0.01 : pay))) l.push(ad + ': beklenen ' + b + ', bulunan ' + a); };
  const git = async s => { await p.evaluate(s => document.querySelector('.navbtn[data-tab="' + s + '"]').click(), s); await bekle(250); };
  const yazi = sec => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sec);
  const pencere = () => p.evaluate(() => document.querySelector('#formOverlay.open') ? document.getElementById('formTitle').textContent.trim() : '');
  const kapat = () => p.evaluate(() => { if (document.querySelector('#formOverlay.open')) document.getElementById('formIptal').click(); });
  // tablodaki satırlar: [ad, tutar (işaretli)]
  const satirlar = sec => p.evaluate(sec => Array.from(document.querySelectorAll(sec + ' tbody tr')).filter(r => r.querySelector('td.num')).map(r => {
    const t = r.querySelector('td.num').textContent.trim(), v = Number(t.replace(/[^\d,]/g, '').replace(',', '.')); return [r.cells[0].textContent.trim(), /^[−-]/.test(t) ? -v : v, r.className]; }), sec);
  const topla = r => r.reduce((a, x) => a + x[1], 0);

  await git('kardurumu');
  tut('dört soru, sırasıyla', await p.$$eval('#karDurumuIcerik .block-head h3', h => h.map(e => e.firstChild.textContent.trim())), ['Kazanıyor muyuz?', 'Ne durumdayız?', 'Ne geldi, ne gitti?', 'İşin sonunda kârımız ne olur?']);
  if (l.length) return { l, n };

  // ---------- Rakamlar programın öteki sayfalarıyla aynı ----------
  const V = await E('(function(){ var V = kzVeri(), z = {}, R = ozetDonemIcin(V.bu, ozetTahminVeri).R; ozetDonemIcin("genel", ozetNakit).zf.forEach(function(x){ z[x.ay] = [x.gelir, x.gider, x.amort, x.vergi]; });' +
    'return { bu: V.bu, T: V.T, B: V.B, L: V.L, G: V.G, P: V.P, i: V.ileriNet, sonuc: V.sonuc, z: z, R: { net: R.net.p50, vergi: R.vergi.p50, gelir: R.gelir.p50, gider: R.giderTop }, hiz: V.gidis.hiz, bas: V.bas, basAm: V.B.amort,' +
    'plan: V.L.map(function(x){ return kpHesap(x.ay, kpPlan()).net; }), saat: V.L.map(function(x){ return x.saat; }), ozBas: ozetDonemIcin(V.bu, ozetBasabas) }; })()');
  tut('tamamlanan ay var', V.G.length > 3, true);
  V.G.forEach(x => [x.gelir, x.gider, x.amort, x.vergi].forEach((v, i) => yakin(x.ay + ' ' + ['gelir', 'gider', 'amortisman', 'vergi'][i] + ' Özet\'in zinciriyle aynı', v, (V.z[x.ay] || [])[i], 0.02)));
  yakin('bu ay = Özet › Ay sonu tahmini', V.B.net, V.R.net); yakin('bu ayın geliri', V.B.gelir, V.R.gelir); yakin('bu ayın gideri', V.B.gider, V.R.gider);
  V.L.forEach((x, i) => { yakin(x.ay + ' net = gelir − gider − amortisman − vergi', x.net, x.gelir - x.gider - x.amort - x.vergi); yakin(x.ay + ' gelir = hız × çalışma saati', x.gelir, V.hiz * V.saat[i]); });
  yakin('toplam = bütün ayların toplamı', V.sonuc, V.G.concat([V.B], V.L).reduce((a, x) => a + x.net, 0));
  V.P.forEach((x, i) => yakin(x.ay + ' plan = Aylık Kapasite', x.net, V.plan[i]));
  yakin('zarar etmemek için gereken fatura: Başabaş + amortisman', V.bas * (1 - V.ozBas.vOran), V.ozBas.F + V.basAm, 0.5);
  yakin('son 3 ayın ortalaması', await E('kzVeri().ort3'), V.G.slice(-3).reduce((a, x) => a + x.gelir, 0) / 3);

  // ---------- Ekranda görünen ----------
  const kart = await p.$$eval('#kzKarar .kz-kartlar .value', x => x.map(e => { const t = e.textContent; return (/^[−-]/.test(t.trim()) ? -1 : 1) * Number(t.replace(/\D/g, '')); }));
  tut('dört kart', kart.length, 4); yakin('kartlar: ilk üçü dördüncüyü verir', kart[0] + kart[1] + kart[2], kart[3], 2); yakin('ilk kart', kart[0], V.T, 1); yakin('son kart', kart[3], V.sonuc, 1);
  const D = await satirlar('#kzDurum .kz-tablo'), ara = D.findIndex(x => /^=/.test(x[0]));
  yakin('durum: satırların toplamı', topla(D.slice(0, ara)), D[ara][1], D.length); yakin('durum: kasa = Özet', D[0][1], await E('ozetDonemIcin(thisMonthKey(), ozetKasa).nakit'), 1);
  yakin('durum: kredi düşülünce', D[ara][1] + D[ara + 1][1], D[ara + 2][1], 2);
  const donemler = await p.$$eval('#kzDonem option', o => o.map(e => e.value)); tut('dönemler: başından, bu ay, önceki aylar', [donemler[0], donemler[1], donemler.length], ['tam', V.bu, V.G.length + 2]);
  for (const d of donemler.slice(0, 4).concat(donemler.slice(-1))){
    await p.selectOption('#kzDonem', d); await bekle(120);
    const s = await satirlar('#kzGelen .kz-gg > div:nth-child(1) table'), k = await satirlar('#kzGelen .kz-gg > div:nth-child(2) table');
    yakin(d + ': işin hesabı toplanınca son satır', topla(s.slice(0, -1)), s[s.length - 1][1], s.length); yakin(d + ': kasa hesabı toplanınca son satır', topla(k.slice(0, -1)), k[k.length - 1][1], k.length);
    tut(d + ': seçim ekranda kalır', await p.$eval('#kzDonem', e => e.value), d);
    // her satırın rakamı kendi hesap sayfasının formülünde (iki rakamlı satırlar kaynak taramasında karşılaştırılmıyor)
    const f = await p.evaluate(() => { const sayi = s => (String(s).match(/₺\d[\d.]*(,\d+)?/g) || []).map(x => Number(x.slice(1).replace(/\./g, '').replace(',', '.'))), kotu = [];
      document.querySelectorAll('#kzDurum tr[data-kaynak], #kzGelen tr[data-kaynak]').forEach(r => { const k = r.dataset.kaynak, x = window.__ozerp.hesapla('kaynakSayfa(' + JSON.stringify(k) + ')'), v = sayi(r.querySelector('td.num').textContent)[0];
        const fr = x && (x.h.match(/class="oz-formul">([\s\S]*?)<\/div>/) || ['', ''])[1].replace(/<[^>]+>/g, ' '); if (!fr || !sayi(fr).some(y => Math.abs(y - v) <= 1)) kotu.push(k + ' ' + v); }); return kotu; });
    tut(d + ': her satır hesabını açar ve rakam tutar', f, []);
  }
  await p.selectOption('#kzDonem', V.bu); await bekle(120); tut('ay sürerken net kâr yazılmaz, bugünkü fark yazılır', [/Bugünkü fark/.test(await yazi('#kzGelen')), /Net kâr|Net zarar/.test(await yazi('#kzGelen table'))], [true, false]);
  await p.selectOption('#kzDonem', 'tam'); await bekle(120);

  // ---------- Grafik ----------
  const nokta = await E('KZ.N.map(function(x){ return [x.x.ay, x.k]; })'), bi = nokta.findIndex(x => x[1] === 'tahmin'), son = nokta.length - 1;
  tut('grafik: geçmiş + bu ay + 12 ay', [nokta.length, bi, nokta[son][0]], [V.G.length + 13, V.G.length, V.L[11].ay]);
  const fare = (tur, i, tip) => p.evaluate(([tur, i, tip]) => { const svg = document.querySelector('#kzGrafik svg'), r = svg.getBoundingClientRect(), G = window.__ozerp.hesapla('KZ.geo');
    const o = { bubbles: true, cancelable: true, clientX: r.left + (G.pl + (i + 0.5) * G.ad) * r.width / G.W, clientY: r.top + 60, pointerType: tip || 'mouse' };
    svg.querySelector('.kz-hit').dispatchEvent(tur === 'click' ? new MouseEvent('click', o) : new PointerEvent(tur, o)); }, [tur, i, tip]);
  const ipucu = () => p.evaluate(() => { const e = document.querySelector('#kzGrafik .kbg-ipucu'); return e.hidden ? '' : e.innerText.replace(/\s+/g, ' '); });
  const tl = v => (v < 0 ? '−₺' : '₺') + Math.abs(Math.round(v)).toLocaleString('tr-TR');
  for (const [i, x, ne] of [[2, V.G[2], 'gerçekleşen'], [bi, V.B, 'ay sonu tahmini'], [son, V.L[11], 'bu gidişle']]){
    await fare('pointermove', i); const t = await ipucu(); tut('ipucu ' + x.ay, [t.indexOf(ne) > 0, t.indexOf(tl(x.net)) > 0, t.indexOf(tl(x.toplam)) > 0], [true, true, true]); }
  await fare('pointerout', son); tut('fare çıkınca ipucu kapanır', await ipucu(), '');
  const bas = async (i, tip) => { await fare('pointerdown', i, tip); await fare('click', i, tip); await bekle(150); const t = await pencere(); await kapat(); await bekle(80); return t; };
  tut('geçmiş aya tıklayınca o ayın net kârı', /^Kasım 2026 · net /.test(await bas(bi - 1)), true);
  tut('bu aya tıklayınca ay sonu tahmini', /tahmin/i.test(await bas(bi)), true); tut('gelecek aya tıklayınca o ayın hesabı', await bas(bi + 1), 'Ocak 2027 · bu gidişle');
  await p.evaluate(() => document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await bekle(50);
  tut('dokunmatik: ilk dokunuş ayı gösterir, ikincisi açar', [await bas(3, 'touch'), (await ipucu()).length > 0, (await bas(3, 'touch')).length > 0], ['', true, true]);
  await p.evaluate(() => document.querySelector('.pagehead h1').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))); tut('dışarı dokununca ipucu kapanır', await ipucu(), '');
  await p.focus('#kzGrafik svg'); tut('klavye: bu aydan başlar', /^Aralık 2026/.test(await ipucu()), true); await p.keyboard.press('ArrowRight'); tut('klavye: sonraki ay', /^Ocak 2027/.test(await ipucu()), true);
  await p.keyboard.press('End'); tut('klavye: son ay', /^Aralık 2027/.test(await ipucu()), true); await p.keyboard.press('Escape'); tut('klavye: Esc kapatır', await ipucu(), '');
  await p.keyboard.press('Home'); await p.keyboard.press('Enter'); await bekle(150); tut('klavye: Enter ayın hesabını açar', /^Kasım 2025 · net /.test(await pencere()), true); await kapat(); await p.evaluate(() => document.activeElement.blur());
  // tablo: her ay bir satır, son satırın toplamı son kart; açık bırakılınca yeniden çizimde açık kalır
  await p.evaluate(() => { document.getElementById('kzTabloKat').open = true; }); await bekle(80); await p.selectOption('#kzDonem', donemler[2]); await bekle(120);
  const tb = await p.evaluate(() => { const r = document.querySelectorAll('.kz-aylar tbody tr'), h = r[r.length - 1].cells; return [r.length, h[h.length - 1].textContent, document.getElementById('kzTabloKat').open]; });
  tut('tablo: bütün aylar, son toplam, açık kalır', tb, [V.G.length + 13, tl(V.sonuc), true]);
  await p.evaluate(() => { document.getElementById('kzTabloKat').open = false; }); await p.selectOption('#kzDonem', 'tam'); await bekle(120);

  // ---------- Özet'te başka ay seçiliyken "Ay sonu tahmini" yine bu ayın hesabı ----------
  await E('(window.__d = _ozetDonem, _ozetDonem = "2026-10", 0)');
  const secili = await E('ozetDonem()'); await E('ozetDetay("tahmin-gider"), 0'); await bekle(120);
  const th = await yazi('#formFields .oz-formul'); await kapat(); tut('Özet\'te başka ay seçiliyken de tahmin bu ayın', [secili !== V.bu, th.indexOf(tl(V.R.gider)) > -1], [true, true]);
  await E('(_ozetDonem = window.__d, 0)');

  // ---------- Hüküm cümlesi ----------
  const hukum = (n, T, S, B, i) => E('kzHukum({ n: ' + n + ', T: ' + T + ', S: ' + S + ', B: { net: ' + B + ' }, ileriNet: ' + i + ' })[0]');
  tut('hüküm: her durum', [await hukum(3, 5, 1, 1, 1), await hukum(3, 5, -1, 1, 1), await hukum(3, -5, 1, 1, 1), await hukum(3, -5, -1, 1, 1), await hukum(3, -5, -1, 1, -1), await hukum(3, -5, -1, -1, 1), await hukum(0, 0, 0, 1, 1), await hukum(0, 0, 0, -1, 1)],
    ['Evet, kazanıyoruz.', 'Toplamda kârdayız ama son aylar zararda.', 'Son aylarda kazanıyoruz; baştaki zararı henüz kapatmadık.', 'Şimdiye kadar zarardayız; bu ay kâra dönüyoruz.', 'Hayır, şu an zarardayız.', 'Hayır, şu an zarardayız.',
      'Bu ay kârla kapanacak görünüyor.', 'Bu ay zararla kapanacak görünüyor.']);

  // ---------- Yetki ----------
  const rolle = async (r, is) => { await E('(window.__rol = aktifRol, aktifRol = function(){ return ' + JSON.stringify(r) + '; }, renderAllNow(), 0)'); await bekle(120); try { return await is(); } finally { await E('(aktifRol = window.__rol, renderAllNow(), 0)'); await bekle(120); } };
  const menude = () => p.evaluate(() => { const b = document.querySelector('.navbtn[data-tab="kardurumu"]'); return !b.classList.contains('yetkisiz'); });
  tut('Kalite (maliyet yetkisi yok): menüde yok, içi boş', await rolle('Kalite', async () => { await E('EK_RENDER.kardurumu(), 0'); return [await menude(), await p.evaluate(() => document.getElementById('karDurumuIcerik').textContent)]; }), [false, '']);
  await git('kardurumu');
  tut('Muhasebe: sayfanın tamamı', await rolle('Muhasebe', async () => { await git('kardurumu'); return [await menude(), await p.$$eval('#karDurumuIcerik .block', b => b.length), await E('kzVeri().taban')]; }), [true, 4, 'fatura']);
  tut('Planlama: kasa bölümleri yok, gelir üretim karşılığı', await rolle('Planlama', async () => { await git('kardurumu'); return [await menude(), await p.$('#kzDurum') !== null, /Kasa ve bankadan/.test(await yazi('#karDurumuIcerik')), /Üretim karşılığı/.test(await yazi('#kzGelen')), await E('kzVeri().taban')]; }), [true, false, false, true, 'uretim']);

  // ---------- Hesap Defteri kullanılmaz (açıklamalarda yazan iki kural) ----------
  const ikili = () => E('[kzVeri().T, kzDurum().net, virgoToplam().kalanO.tl]'), once = await ikili();
  const defter = (id, ek) => JSON.stringify(Object.assign({ id, tur: 'virgo', tarih: '2026-11-10', hareket: 'Harcama', odeyen: '', kaynak: 'Otomatik', kategori: 'Malzeme & takım', aciklama: 'Deneme', belgeNo: '', odemeSekli: 'Banka / EFT', durum: 'Ödendi', vade: '',
    paraBirimi: '₺', tutarTuru: 'KDV hariç', tutar: 50000, kdvOrani: '0', fatura: 'Bizim adımıza / fişsiz (KDV maliyet)', kur: '' }, ek));
  await E('(window.__d = [state.tanimKayitlari, state.giderler], 0)');
  try {
    await E('(state.tanimKayitlari = window.__d[0].concat([' + defter('vgK1', { hareket: 'Virgo\'dan alınan (nakit / havale)' }) + ', ' + defter('vgK2', { odeyen: 'Ortak', kaynak: 'Kendi cebimizden' }) + ']), renderAllNow(), 0)'); await bekle(120);
    const d = await ikili(); yakin('yalnız Hesap Defteri\'ne yazılan harcama kârı değiştirmez', d[0], once[0]); yakin('Virgo hesabındaki borç "Ne durumdayız?"a girmez', d[1], once[1]); yakin('oysa defterde borç artmıştır', d[2] - once[2], 50000, 1);
    await E('(state.tanimKayitlari = window.__d[0], state.giderler = window.__d[1].concat([Object.assign({}, window.__d[1][0], { id: "gK1", tarih: "2026-11-10", tur: "Diğer", aciklama: "Ortağın ödediği", cariId: "", paraBirimi: "TRY", dovizKuru: 1, belgeTutar: 50000, belgeKdv: 0, tutar: 50000 / 54.9, kur: 54.9, kdvTutar: 0, odemeDurumu: "Ödendi", odeyenOrtak: "Ortak", hesapId: "", donemAy: 1 })]), renderAllNow(), 0)'); await bekle(120);
    const g = await ikili(); yakin('Giderler\'e girilen ortak harcaması kârdan düşer (vergi payı geri)', once[0] - g[0], 50000 * (1 - await E('kzVeri().oran') / 100), 1); yakin('ama kasadan ve borçtan düşmez', g[1], once[1]);
  } finally { await E('(state.tanimKayitlari = window.__d[0], state.giderler = window.__d[1], renderAllNow(), 0)'); await bekle(120); }

  // ---------- Geçmişi kısa, zararda, boş ----------
  const AD = ['uretim', 'sevkiyatlar', 'faturalar', 'tahsilatlar', 'siparisler', 'alisFaturalari', 'odemeler', 'giderler', 'duruslar', 'stokHareketleri', 'tanimKayitlari', 'personel'];
  await E('(window.__s = {}, ' + JSON.stringify(AD) + '.forEach(function(k){ window.__s[k] = state[k]; }), 0)');
  const kes = async gun => { await E('(' + JSON.stringify(AD) + '.forEach(function(k){ state[k] = (window.__s[k] || []).filter(function(x){ return k === "personel" ? ' + JSON.stringify(gun) + ' < "2027" : k === "tanimKayitlari" ? x.tur === "hesap" : String(x.tarih || x.ay || "") >= ' + JSON.stringify(gun) + '; }); }), KZ.donem = "", renderAllNow(), 0)'); await git('kardurumu'); };
  try {
    await kes('2026-11-01');
    let k = await E('(function(){ var V = kzVeri(); return { n: V.n, T: V.T, kap: V.kapanis, yol: V.gidis.yol, son: V.L[V.L.length - 1].ay }; })()');
    tut('tek tamamlanan ay: başlık ve kartlar', [k.n, k.son, await p.$$eval('#kzKarar .kz-kartlar .card', c => c.length)], [1, '2027-12', 4]);
    // yarım gider: baştaki zararın kapandığı ay cümlede
    await E('(state.giderler = state.giderler.concat([Object.assign({}, state.giderler[0], { id: "gZ", tarih: "2026-11-10", tur: "Diğer", aciklama: "Kuruluş gideri", paraBirimi: "TRY", dovizKuru: 1, belgeTutar: 700000, belgeKdv: 0, tutar: 700000 / 54.9, kur: 54.9, kdvTutar: 0, donemAy: 1 })]), renderAllNow(), 0)'); await bekle(150);
    k = await E('(function(){ var V = kzVeri(), t = [V.B].concat(V.L); return { T: V.T, kap: V.kapanis, dogru: t.every(function(x){ return !V.kapanis || x.ay < V.kapanis || x.toplam >= 0; }) && (!V.kapanis || t.some(function(x){ return x.ay < V.kapanis && x.toplam < 0; }) || V.kapanis === V.bu) }; })()');
    tut('zararla başlayan iş: kartta zarar, kapanış ayı doğru', [k.T < 0, k.dogru, /zarar/.test(await yazi('#kzKarar .kz-kartlar .card')), (await yazi('#kzSon')).indexOf(k.kap ? 'Baştaki zarar' : 'kapanmıyor') > 0], [true, true, true, true]);
    await kes('2026-12-01');
    tut('tamamlanan ay yokken: üç kart, dönem bu ay', [await E('kzVeri().n'), await p.$$eval('#kzKarar .kz-kartlar .card', c => c.length), await p.$eval('#kzDonem', e => e.value), /^Bu ay (kârla|zararla)/.test(await yazi('#kzKarar .kz-hukum'))], [0, 3, V.bu, true]);
    await E('(window.__c = state.config, state.config = Object.assign({}, state.config, { kapasitePlan: null }), 0)'); await kes('2027-06-01'); // kira ve ürünler Aylık Kapasite'den de gelmesin
    tut('hiç kayıt yokken: tek cümle, hata yok', [/Henüz fatura ve gider kaydı yok/.test(await yazi('#karDurumuIcerik')), await p.$('#kzGrafik') !== null], [true, false]);
  } finally { await E('(' + JSON.stringify(AD) + '.forEach(function(k){ state[k] = window.__s[k]; }), state.config = window.__c || state.config, KZ.donem = "", renderAllNow(), 0)'); await git('kardurumu'); }
  yakin('kayıtlar geri konunca aynı sonuç', await E('kzVeri().sonuc'), V.sonuc);

  // ---------- Telefon ----------
  const boy = p.viewportSize();
  try {
    await p.setViewportSize({ width: 390, height: 844 }); await bekle(400);
    const t = await p.evaluate(() => { const s = document.querySelector('#kzGrafik svg'), r = s.getBoundingClientRect(); return [document.documentElement.scrollWidth <= innerWidth, r.right <= innerWidth, Number(s.getAttribute('width')) < 390]; });
    tut('telefonda sayfa ve grafik ekrana sığar', t, [true, true, true]);
    tut('telefon menüsünde en üstte', await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__ozerp.hesapla('telMenuHtml()'); return d.querySelector('[data-tpgit]').dataset.tpgit; }), 'kardurumu');
  } finally { await p.setViewportSize(boy); await bekle(400); }
  tut('geniş ekrana dönünce grafik yeniden çizilir', await p.evaluate(() => Number(document.querySelector('#kzGrafik svg').getAttribute('width')) > 900), true);
  return { l, n };
}
module.exports = { karDene };
