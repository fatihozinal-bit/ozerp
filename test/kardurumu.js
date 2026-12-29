// r485: Kâr Durumu. r486: cümle ve hüküm yok, rakam var; "Güncel" = başından bugüne. r488: yalnız gerçekleşen rakamlar; tahmin ve plan sözü ne sayfada ne
// hesap pencerelerinde geçmeli. Güncel ve bütün aylar Özet'in kazanç ve vergi zinciriyle aynı olmalı; kartta, tabloda ve listede satırlar toplanınca son
// rakam çıkmalı; her rakam kendi hesap sayfasında geçmeli; bugün kesilen fatura Güncel'e ve bu aya hemen girmeli, geçen ayı değiştirmemeli; grafik fareyle,
// klavyeyle ve dokunarak çalışmalı; maliyet yetkisi olmayan sayfayı görmemeli; geçmişi kısa, ekside ya da boş işletmede de aynı düzen kalmalı.
// r487: amortisman varsa elde kalan = net kâr + amortisman (kartta, tabloda, grafikte ve hesap sayfasında). r489: kartta net kârın sağında, aynı büyüklükte.
'use strict';

const r2 = n => Math.round(n * 100) / 100;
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
  tut('dört bölüm, sırasıyla', await p.$$eval('#karDurumuIcerik .block-head h3', h => h.map(e => e.firstChild.textContent.trim())), ['Net kâr', 'Kasa, alacak, borç', 'Gelen ve giden', 'Ay ay']);
  if (l.length) return { l, n };
  // sayfada (i) balonları dışında cümle, hüküm ve "zarar" sözü yok
  const cumle = () => p.evaluate(() => { const e = document.getElementById('karDurumuIcerik').cloneNode(true); e.querySelectorAll('.info-ico').forEach(x => x.remove()); const t = [];
    e.querySelectorAll('*').forEach(x => x.childNodes.forEach(y => { if (y.nodeType === 3 && y.textContent.trim()) t.push(y.textContent.trim()); }));
    return t.filter(x => /[a-zçğıöşü]{2,}[.!?](\s|$)/.test(x) || /zarar|kazanıyor|kârdayız|kazandık|kaybett/i.test(x) || x.split(/\s+/).length > 6); });
  tut('sayfada cümle ve hüküm yok', await cumle(), []);
  // tahmin ve plan sözü: sayfada ((i) balonları dahil) ve kendi hesap pencerelerinin (k:kz:…) hepsinde. Tek ayın maaş, kira ve faiz sayfası Özet'indir,
  // bakılmaz; "(tahmini)", belgesi girilmemiş maaş ve kira demektir
  const tahminsiz = () => p.evaluate(() => { const E = x => window.__ozerp.hesapla(x), re = /tahmin|plana göre|planlanan|bugünkü hız|gerçekleşen|projeksiyon/i, kotu = [], gor = {}, sira = [], pn = document.getElementById('panel-kardurumu');
    const bak = (yer, t) => { const x = String(t).replace(/\(tahmini\)/g, '').match(re); if (x) kotu.push(yer + ': ' + x[0]); }, ekle = h => { for (const m of h.matchAll(/data-(?:kaynak|ozdetayac|ozetdetay)="([^"]+)"/g)) if (!gor[m[1]]){ gor[m[1]] = 1; sira.push(m[1]); } };
    bak('sayfa', pn.textContent); pn.querySelectorAll('[title], [aria-label]').forEach(e => bak('sayfa', (e.title || '') + ' ' + (e.getAttribute('aria-label') || ''))); ekle(pn.innerHTML); let n = 0;
    while (sira.length){ const k = sira.shift(); if (!/^k:/.test(k)){ kotu.push('tahmin penceresine bağ: ' + k); continue; } if (!/^k:kz:/.test(k) || /^k:kz:gider:(maas|kira|faiz)~\d/.test(k)) continue;
      const x = E('kaynakSayfa(' + JSON.stringify(k) + ')'), d = document.createElement('div'); if (!x){ kotu.push(k + ' açılmıyor'); continue; } n++; d.innerHTML = x.t + ' ' + x.h + ' ' + (x.f || ''); bak(k, d.textContent); ekle(x.h); }
    return { kotu, n }; });
  const ts = await tahminsiz(); tut('sayfada ve hesap pencerelerinde tahmin / plan yok', [ts.kotu, ts.n > 40], [[], true]);

  // ---------- Rakamlar programın öteki sayfalarıyla aynı ----------
  const V = await E('(function(){ var V = kzVeri(), z = {}; ozetDonemIcin("genel", ozetNakit).zf.forEach(function(x){ z[x.ay] = [x.gelir, x.gider, x.amort, x.vergi]; }); return { bu: V.bu, son: V.son, simdi: V.simdi, guncel: V.guncel, G: V.G, z: z }; })()');
  const L = V.G.concat([V.simdi]), gecen = V.G[V.G.length - 1], tamam = V.G.reduce((a, x) => a + x.net, 0); // bütün aylar, geçen ay, geçen ay sonuna kadar toplam
  tut('tamamlanan ay var', V.G.length > 3, true);
  V.G.forEach(x => [x.gelir, x.gider, x.amort, x.vergi].forEach((v, i) => yakin(x.ay + ' ' + ['gelir', 'gider', 'amortisman', 'vergi'][i] + ' Özet\'in zinciriyle aynı', v, (V.z[x.ay] || [])[i], 0.02)));
  [V.simdi.gelir, V.simdi.gider, V.simdi.amort, V.simdi.vergi].forEach((v, i) => yakin('bu ay bugüne kadar ' + ['gelir', 'gider', 'amortisman', 'vergi'][i] + ' Özet\'in zinciriyle aynı', v, V.z[V.bu][i], 0.02));
  yakin('Güncel = Özet › Genel toplam (gelir − gider − amortisman − vergi)', V.guncel, await E('(function(){ var F = ozetDonemIcin("genel", ozetNakit).f; return F.kar - F.amort - F.vergi; })()'), 0.02);
  L.forEach((x, i) => { yakin(x.ay + ' net = gelir − gider − amortisman − vergi', x.net, x.gelir - x.gider - x.amort - x.vergi); yakin(x.ay + ' toplam = önceki toplam + ayın net kârı', x.toplam, (i ? L[i - 1].toplam : 0) + x.net); });
  yakin('Güncel = bütün ayların toplamı', V.guncel, L.reduce((a, x) => a + x.net, 0));

  // ---------- Ekranda görünen ----------
  // kart: ad, alt yazı, net kâr, elde kalan ve altındaki amortisman (yoksa null), satırlar (işaretli), hesap sayfasının anahtarı
  const say = t => (/^[−-]/.test(t.trim()) ? -1 : 1) * Number(t.replace(/\D/g, ''));
  const kartlar = async () => (await p.$$eval('#kzKarar .kz-kartlar .card', c => c.map(e => { const d = e.querySelector('.kz-elde'), v = d && d.querySelector('.value');
    return { ad: e.querySelector('.label b').textContent, alt: e.querySelector('.kz-alt').textContent, net: e.querySelector('.value').textContent, s: Array.from(e.querySelectorAll('.sub .oz-kirilim')).map(b => b.children[1].textContent), k: e.dataset.kaynak, cls: e.className,
      elde: v ? v.textContent : null, yazi: d ? [d.firstChild.textContent, d.lastChild.textContent] : null, renk: v ? v.className : '' }; })))
    .map(k => Object.assign(k, { net: say(k.net), s: k.s.map(say), elde: k.elde == null ? null : say(k.elde) }));
  // kartın bütün rakamları kendi hesap sayfasında: net kâr ve elde kalan formülde, satırlar sayfada
  const kartSayfada = async (ad, kart) => { for (const k of kart){
    const x = await p.evaluate(k => { const x = window.__ozerp.hesapla('kaynakSayfa(' + JSON.stringify(k) + ')'), d = document.createElement('div'); d.innerHTML = x.h; return [d.querySelector('.oz-formul').textContent, d.textContent]; }, k.k), tam = v => '₺' + Math.abs(v).toLocaleString('tr-TR');
    tut(ad + 'kart ' + k.ad + ': rakamları hesap sayfasında', [x[0].indexOf(tam(k.net)) > -1, k.elde == null || x[0].indexOf(tam(k.elde)) > -1, k.s.filter(v => v && x[1].indexOf(tam(v)) < 0)], [true, true, []]); } };
  // ay ay tablo: başlıklar ve satırlar (sınıf, ad, rakamlar)
  const tablo = async () => { const t = await p.evaluate(() => ({ acik: document.getElementById('kzTabloKat').open, bas: Array.from(document.querySelectorAll('.kz-aylar thead th')).map(h => h.textContent), sat: Array.from(document.querySelectorAll('.kz-aylar tbody tr')).map(r => [r.className, Array.from(r.cells).map(c => c.textContent.trim())]) }));
    t.rs = t.sat.filter(r => r[1].length > 1).map(r => ({ cls: r[0], ad: r[1][0], v: r[1].slice(1).map(say) })); return t; };
  const kart = await kartlar();
  tut('üç kart: güncel, bu ay, geçen ay', kart.map(k => k.ad + ' · ' + k.alt), ['Güncel · başından bugüne · 08.12.2026', 'Aralık 2026 · bu ay', 'Kasım 2026 · geçen ay']);
  [V.guncel, V.simdi.net, gecen.net].forEach((v, i) => { yakin('kart ' + kart[i].ad, kart[i].net, v, 1); yakin('kart ' + kart[i].ad + ': satırlar toplanınca net kâr', topla(kart[i].s.map(x => ['', x])), kart[i].net, 3); });
  await kartSayfada('', kart);
  tut('amortisman yokken elde kalan yazılmaz (net kârla aynıdır)', [L.some(x => x.amort > 0), /Elde kalan/.test(await yazi('#karDurumuIcerik'))], [false, false]);
  const D = await satirlar('#kzDurum .kz-tablo'), ara = D.findIndex(x => /^=/.test(x[0]));
  yakin('durum: satırların toplamı', topla(D.slice(0, ara)), D[ara][1], D.length); yakin('durum: kasa = Özet', D[0][1], await E('ozetDonemIcin(thisMonthKey(), ozetKasa).nakit'), 1);
  tut('durum: bugünün tarihi yazar', /güncel · 08\.12\.2026/.test(await yazi('#kzDurum .block-head')), true); yakin('durum: kredi düşülünce', D[ara][1] + D[ara + 1][1], D[ara + 2][1], 2);
  const donemler = await p.$$eval('#kzDonem option', o => o.map(e => e.value)); tut('dönemler: güncel, geçen ay sonuna kadar, bu ay, önceki aylar', [donemler.slice(0, 3), donemler.length], [['bugun', 'tam', V.bu], V.G.length + 3]);
  tut('açılışta dönem Güncel', await p.$eval('#kzDonem', e => e.selectedOptions[0].textContent), 'Güncel (başından bugüne)');
  const gg = {};
  for (const d of donemler.slice(0, 5).concat(donemler.slice(-1))){
    await p.selectOption('#kzDonem', d); await bekle(120);
    const s = await satirlar('#kzGelen .kz-gg > div:nth-child(1) table'), k = await satirlar('#kzGelen .kz-gg > div:nth-child(2) table');
    yakin(d + ': işin hesabı toplanınca son satır', topla(s.slice(0, -1)), s[s.length - 1][1], s.length); yakin(d + ': kasa hesabı toplanınca son satır', topla(k.slice(0, -1)), k[k.length - 1][1], k.length);
    gg[d] = [s[s.length - 1], k[k.length - 1]];
    tut(d + ': seçim ekranda kalır', await p.$eval('#kzDonem', e => e.value), d);
    // her satırın rakamı kendi hesap sayfasının formülünde (iki rakamlı satırlar kaynak taramasında karşılaştırılmıyor)
    const f = await p.evaluate(() => { const sayi = s => (String(s).match(/₺\d[\d.]*(,\d+)?/g) || []).map(x => Number(x.slice(1).replace(/\./g, '').replace(',', '.'))), kotu = [];
      document.querySelectorAll('#kzDurum tr[data-kaynak], #kzGelen tr[data-kaynak]').forEach(r => { const k = r.dataset.kaynak, x = window.__ozerp.hesapla('kaynakSayfa(' + JSON.stringify(k) + ')'), v = sayi(r.querySelector('td.num').textContent)[0];
        const fr = x && (x.h.match(/class="oz-formul">([\s\S]*?)<\/div>/) || ['', ''])[1].replace(/<[^>]+>/g, ' '); if (!fr || !sayi(fr).some(y => Math.abs(y - v) <= 1)) kotu.push(k + ' ' + v); }); return kotu; });
    tut(d + ': her satır hesabını açar ve rakam tutar', f, []);
  }
  tut('Gelen ve giden: son satırların adı', [gg.bugun, gg.tam, gg[V.bu]].map(x => [x[0][0], x[1][0]]), [['= Net kâr', '= Güncel'], ['= Net kâr', '= Kasım sonu'], ['= Net kâr', '= Güncel']]);
  yakin('Güncel: net kâr karttaki rakam', gg.bugun[0][1], V.guncel, 1); yakin('Kasım sonuna kadar: tamamlanan ayların toplamı', gg.tam[0][1], tamam, 1); yakin('bu ay bugüne kadar: karttaki rakam', gg[V.bu][0][1], kart[1].net, 1); yakin('geçen ay: karttaki rakam', gg[V.son][0][1], kart[2].net, 1);
  yakin('Güncel: kasadaki para', gg.bugun[1][1], D[0][1], 1); yakin('bu ay da aynı parayla biter', gg[V.bu][1][1], D[0][1], 1);
  await p.selectOption('#kzDonem', 'bugun'); await bekle(120);

  // ---------- Bugün kesilen fatura hemen Güncel'e ve bu aya girer; geçen ay değişmez ----------
  await E('(window.__f = state.faturalar, state.faturalar = window.__f.concat([Object.assign({}, window.__f.filter(function(f){ return f.durum === "Kesildi"; })[0], { id: "fG1", no: "DENEME-1", tarih: todayISO() })]), renderAllNow(), 0)'); await bekle(150);
  try { const y = await kartlar(), f = await E('sfFaturaTL(state.faturalar[state.faturalar.length - 1])'); tut('deneme faturasının tutarı var', f > 1000, true);
    yakin('Güncel, faturanın vergi düşülmüş tutarı kadar artar', y[0].net - kart[0].net, f * (1 - await E('kzVeri().oran') / 100), 2); yakin('bu ay da o kadar artar', y[1].net - kart[1].net, y[0].net - kart[0].net, 2); yakin('geçen ay aynı kalır', y[2].net, kart[2].net); }
  finally { await E('(state.faturalar = window.__f, renderAllNow(), 0)'); await bekle(150); }

  // ---------- Grafik ----------
  const nokta = await E('KZ.N.map(function(x){ return x.ay; })'), son = nokta.length - 1;
  tut('grafik: tamamlanan aylar ve bu ay', nokta, L.map(x => x.ay));
  const fare = (tur, i, tip) => p.evaluate(([tur, i, tip]) => { const svg = document.querySelector('#kzGrafik svg'), r = svg.getBoundingClientRect(), G = window.__ozerp.hesapla('KZ.geo');
    const o = { bubbles: true, cancelable: true, clientX: r.left + (G.pl + (i + 0.5) * G.ad) * r.width / G.W, clientY: r.top + 60, pointerType: tip || 'mouse' };
    svg.querySelector('.kz-hit').dispatchEvent(tur === 'click' ? new MouseEvent('click', o) : new PointerEvent(tur, o)); }, [tur, i, tip]);
  const ipucu = () => p.evaluate(() => { const e = document.querySelector('#kzGrafik .kbg-ipucu'); return e.hidden ? '' : e.innerText.replace(/\s+/g, ' '); });
  const tl = v => (v < 0 ? '−₺' : '₺') + Math.abs(Math.round(v)).toLocaleString('tr-TR');
  // çizgi bütün ayların toplamından geçer, bu ayın noktasında "Güncel" yazısıyla biter; yazı grafiğin içinde; sütunların rakamı yazar
  const gr = await p.evaluate(() => { const g = document.querySelector('#kzGrafik svg'), t = g.querySelector('.kz-guncelyazi text'), b = t.getBBox(), c = g.querySelector('.kz-gnokta'), G = window.__ozerp.hesapla('KZ.geo'), yol = Array.from(g.querySelectorAll('path[stroke-width="2"]')).map(x => x.getAttribute('d').match(/-?[\d.]+ -?[\d.]+/g).map(y => y.split(' ').map(Number)));
    return { yazi: t.textContent, icinde: b.x >= G.pl && b.x + b.width <= G.W && b.y >= 0 && b.y + b.height <= G.H, nokta: [c.getAttribute('cx'), c.getAttribute('cy')].map(Number), yol, kesik: g.querySelectorAll('[stroke-dasharray]').length, rakam: Array.from(g.querySelectorAll('.kz-rakam text')).map(x => x.textContent) }; });
  const olc = await p.evaluate(l => l.map(v => window.__ozerp.hesapla('KZ.geo.y(' + v + ')')), L.map(x => x.toplam));
  tut('grafikte Güncel', [gr.yazi, gr.icinde], ['Güncel ' + await E('ozKisaTl(kzVeri().guncel)'), true]); tut('tek çizgi, kesikli tahmin yok', [gr.yol.length, gr.kesik], [1, 0]);
  tut('çizgi ayların toplamından geçer, Güncel noktasında biter', [gr.yol[0].filter((q, i) => Math.abs(q[1] - olc[i]) > 0.1).length, gr.yol[0].length, gr.yol[0][son]], [0, L.length, gr.nokta]);
  tut('sütunların rakamı ayın net kârı', gr.rakam, await p.evaluate(l => l.map(v => window.__ozerp.hesapla('ozKisaTl(' + v + ')')), L.map(x => x.net)));
  for (const [i, x] of [[2, V.G[2]], [son - 1, gecen], [son, V.simdi]]){
    await fare('pointermove', i); const t = await ipucu(); tut('ipucu ' + x.ay, [t.indexOf('Net kâr ' + tl(x.net)) > 0, t.indexOf('Toplam net kâr ' + tl(x.toplam)) > 0, /güncel/.test(t)], [true, true, i === son]); }
  await fare('pointerout', son); tut('fare çıkınca ipucu kapanır', await ipucu(), '');
  const bas = async (i, tip) => { await fare('pointerdown', i, tip); await fare('click', i, tip); await bekle(150); const t = await pencere(); await kapat(); await bekle(80); return t; };
  tut('aya tıklayınca o ayın net kârı', [await bas(son - 1), await bas(son)], ['Kasım 2026 · net kâr', 'Aralık 2026 (bugüne kadar) · net kâr']);
  await p.evaluate(() => document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await bekle(50);
  tut('dokunmatik: ilk dokunuş ayı gösterir, ikincisi açar', [await bas(3, 'touch'), (await ipucu()).length > 0, (await bas(3, 'touch')).length > 0], ['', true, true]);
  await p.evaluate(() => document.querySelector('.pagehead h1').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))); tut('dışarı dokununca ipucu kapanır', await ipucu(), '');
  await p.focus('#kzGrafik svg'); tut('klavye: bu aydan başlar', /^Aralık 2026/.test(await ipucu()), true); await p.keyboard.press('ArrowLeft'); tut('klavye: önceki ay', /^Kasım 2026/.test(await ipucu()), true);
  await p.keyboard.press('End'); await p.keyboard.press('ArrowRight'); tut('klavye: bu aydan sonrası yok', /^Aralık 2026/.test(await ipucu()), true); await p.keyboard.press('Escape'); tut('klavye: Esc kapatır', await ipucu(), '');
  await p.keyboard.press('Home'); await p.keyboard.press('Enter'); await bekle(150); tut('klavye: Enter ayın hesabını açar', await pencere(), 'Kasım 2025 · net kâr'); await kapat(); await p.evaluate(() => document.activeElement.blur());
  // tablo açık gelir: aylar ve bu ay (güncel); satır yana doğru toplanınca net kâr, "Toplam net kâr" yürüyen toplam; kapatılınca yeniden çizimde kapalı kalır
  const tb = await tablo(), ni = tb.bas.indexOf('Net kâr'), rs = tb.rs;
  tut('tablo: açık gelir, başlıklar, satırlar', [tb.acik, tb.bas[0], tb.bas.slice(-2), rs.length, tb.sat.length, rs[rs.length - 1].ad], [true, 'Ay', ['Net kâr', 'Toplam net kâr'], L.length, L.length, 'Aralık 2026 güncel']);
  tut('tablo: her satır yana doğru toplanınca net kâr', rs.filter(r => Math.abs(r.v.slice(0, ni - 1).reduce((a, x) => a + x, 0) - r.v[ni - 1]) > 3).map(r => r.ad), []);
  tut('tablo: ayın net kârı ve yürüyen toplam', rs.map(r => [r.v[ni - 1], r.v[ni]]), L.map(x => [Math.round(x.net), Math.round(x.toplam)]));
  await p.evaluate(() => { document.getElementById('kzTabloKat').open = false; }); await bekle(80); await p.selectOption('#kzDonem', donemler[3]); await bekle(120); tut('tablo: kapatılınca kapalı kalır', await p.$eval('#kzTabloKat', e => e.open), false);
  await p.evaluate(() => { document.getElementById('kzTabloKat').open = true; }); await bekle(80); await p.selectOption('#kzDonem', 'bugun'); await bekle(120); tut('tablo: açılınca açık kalır', await p.$eval('#kzTabloKat', e => e.open), true);

  // ---------- Amortisman varken elde kalan: net kâr + amortisman (önce makine kartından, sonra Sabit Kıymet kartından) ----------
  await E('(window.__m = [state.makineler, state.tanimKayitlari], 0)');
  const eldeDene = async ad => {
    const X = await E('(function(){ var V = kzVeri(), k = function(x){ return { ay: x.ay, net: x.net, am: x.amort }; }, F = ozetDonemIcin("genel", ozetNakit).f, R = ozetDonemIcin(V.bu, ozetTahminVeri).R; return { G: V.G.map(k), simdi: k(V.simdi), guncel: V.guncel, ozet: F.kar - F.amort - F.vergi, ozAm: R.amort }; })()');
    const e = x => x.net + x.am, top = l => l.reduce((a, x) => a + e(x), 0), ay = X.G.concat([X.simdi]), g = X.G[X.G.length - 1], c = await kartlar();
    tut(ad + 'geçmişte ve bu ay amortisman var', [X.G.some(x => x.am > 0), X.simdi.am > 0], [true, true]); yakin(ad + 'bu ayın amortismanı = Özet', X.simdi.am, X.ozAm);
    tut(ad + 'başlık', await p.$eval('#kzKarar h3', e => e.firstChild.textContent.trim()), 'Net kâr ve elde kalan');
    tut(ad + 'kartta elde kalan, altında + amortisman', c.map(k => k.yazi), [ay, [X.simdi], [g]].map(l => ['Elde kalan', '+ amortisman ' + tl(l.reduce((a, x) => a + x.am, 0))]));
    tut(ad + 'elde kalanın rengi kendi işaretinden', c.map(k => k.renk), c.map(k => 'value ' + (k.elde < 0 ? 'eksi' : 'arti')));
    tut(ad + 'elde kalan net kârın sağında, aynı hizada ve aynı büyüklükte', await p.$$eval('#kzKarar .kz-kartlar .card', c => c.map(e => { const v = Array.from(e.querySelectorAll('.value')), r = v.map(x => x.getBoundingClientRect()); return [v.length, r[1].left >= r[0].right, Math.abs(r[0].top - r[1].top) < 1, getComputedStyle(v[0]).fontSize === getComputedStyle(v[1]).fontSize]; })), Array(3).fill([2, true, true, true]));
    [ay, [X.simdi], [g]].forEach((l, i) => { yakin(ad + 'kart ' + c[i].ad + ': elde kalan', c[i].elde, top(l), 1); yakin(ad + 'kart ' + c[i].ad + ': öteki satırlar toplanınca net kâr', topla(c[i].s.map(x => ['', x])), c[i].net, 3); });
    await kartSayfada(ad, c);
    const t = await tablo(), k = n => t.bas.indexOf(n) - 1;
    tut(ad + 'tablo başlıkları', t.bas.slice(-4), ['Vergi', 'Net kâr', 'Elde kalan', 'Toplam net kâr']);
    tut(ad + 'tablo: her ay elde kalan = net kâr + amortisman', [t.rs.length, t.rs.filter((r, i) => Math.abs(r.v[k('Elde kalan')] - e(ay[i])) > 1 || Math.abs(r.v[k('Net kâr')] - r.v[k('Amortisman')] - r.v[k('Elde kalan')]) > 2).map(r => r.ad)], [ay.length, []]);
    for (const [a, x] of [[g.ay, e(g)], [X.simdi.ay, e(X.simdi)], ['bugun', top(ay)]])
      tut(ad + a + ': elde kalan hesap sayfasında', (await E('kaynakSayfa("k:kz:net~' + a + '").h.replace(/<[^>]+>/g, "")')).indexOf('= elde kalan ' + tl(x)) > 0, true);
    await fare('pointermove', son); const ip = await ipucu(); tut(ad + 'grafik kutusunda elde kalan', ip.indexOf('Elde kalan ' + tl(e(X.simdi))) > 0, true); await fare('pointerout', son);
    tut(ad + 'yine cümle yok', await cumle(), []); return X;
  };
  try {
    await E('(state.makineler = window.__m[0].map(function(m, i){ return i ? m : Object.assign({}, m, { alisBedeliTl: 3600000, alisTarihi: "2026-02-15", amortismanAy: 60 }); }), renderAllNow(), 0)'); await bekle(150);
    const X = await eldeDene('makine kartı: '); yakin('makine kartı: ayda bedel ÷ süre', X.simdi.am, 60000);
    const dar = p.viewportSize(); // telefonda net kâr, elde kalan ve toplam yana kaydırmadan görünür
    try { await p.setViewportSize({ width: 390, height: 844 }); await E('(renderAllNow(), 0)'); await bekle(400);
      const ucu = sec => p.$$eval(sec + ' thead tr', l => { const b = Array.from(l[l.length - 1].cells).slice(1, 4), w = b[0].closest('.tablewrap').getBoundingClientRect(); return [b.map(x => x.textContent), b[2].getBoundingClientRect().right <= w.right + 1]; }), uc = [['Net kâr', 'Elde kalan', 'Toplam net kâr'], true];
      tut('telefonda ilk üç rakam: net kâr, elde kalan, toplam; ekrana sığar', await ucu('.kz-aylar'), uc);
      await E('(ozetDetay("k:kz:net~bugun"), 0)'); await bekle(150); tut('telefonda hesap penceresindeki ay ay tabloda da net kâr ve elde kalan başta, ekrana sığar', await ucu('#formFields .kz-dar'), [['Net kâr', 'Elde kalan', 'Fatura'], true]); await kapat(); await bekle(50);
      tut('telefonda kartın rakamları taşmaz', await p.$$eval('#kzKarar .kz-kartlar :is(.oz-kirilim, .kz-sonuc, .kz-sonuc > div)', l => [l.length, l.filter(e => e.scrollWidth > e.clientWidth + 1).length]), [21, 0]);
      tut('telefonda dar kartta elde kalan net kârın altında, geniş kartta sağında', await p.$$eval('#kzKarar .kz-kartlar .card', c => c.map(e => { const r = Array.from(e.querySelectorAll('.value')).map(x => x.getBoundingClientRect()); return r[1].top >= r[0].bottom ? 'altında' : r[1].left >= r[0].right ? 'sağında' : 'üst üste'; })), ['sağında', 'altında', 'altında']);
    } finally { await p.setViewportSize(dar); await E('(renderAllNow(), 0)'); await bekle(400); }
    await E('(state.makineler = window.__m[0], state.tanimKayitlari = window.__m[1].concat([{ id: "skG1", tur: "sabitKiymet", ad: "Deneme tezgâhı", bedel: 1200000, omurYil: 10, yontem: "Normal", alisTarihi: "2026-03-10", hesap: "253" }]), renderAllNow(), 0)'); await bekle(150);
    const Y = await eldeDene('sabit kıymet kartı: '); yakin('sabit kıymet kartı: Güncel = Özet › Genel toplam', Y.guncel, Y.ozet, 0.02);
  } finally { await E('(state.makineler = window.__m[0], state.tanimKayitlari = window.__m[1], renderAllNow(), 0)'); await bekle(150); }
  yakin('amortisman kalkınca aynı sonuç', await E('kzVeri().guncel'), V.guncel);

  // ---------- Özet'te başka ay seçiliyken "Ay sonu tahmini" yine bu ayın hesabı ----------
  await E('(window.__d = _ozetDonem, _ozetDonem = "2026-10", 0)');
  const secili = await E('ozetDonem()'); await E('ozetDetay("tahmin-gider"), 0'); await bekle(120);
  const th = await yazi('#formFields .oz-formul'), rg = await E('ozetDonemIcin(thisMonthKey(), ozetTahminVeri).R.giderTop'); await kapat(); tut('Özet\'te başka ay seçiliyken de tahmin bu ayın', [secili !== V.bu, th.indexOf(tl(rg)) > -1], [true, true]);
  await E('(_ozetDonem = window.__d, 0)');

  // ---------- r490: karışık alış faturası: her kalem kendi türüyle, bir kez sayılır ----------
  // Fatura geçici eklenir. Her kuruş ya gidere ya amortismana girer; muhasebe fişi kalem kalem olduğu için Özet kazancı → gelir tablosu farkı değişmemeli
  await E('(window.__a = state.alisFaturalari, 0)');
  const karisik = async (kalem, ek) => {
    const ara = kalem.reduce((a, k) => a + k[1], 0), kdv = kalem.reduce((a, k) => a + k[1] * k[2] / 100, 0), kur = 50, x = Object.assign({ isaret: 1, pb: 'TRY', dk: 1 }, ek), r = n => Math.round(n * 100) / 100, c = n => x.isaret * n;
    const ana = Object.entries(kalem.reduce((h, k) => { h[k[0]] = (h[k[0]] || 0) + k[1]; return h; }, {})).sort((a, b) => b[1] - a[1])[0][0]; // program da ana tür olarak tutarı en büyük olanı yazar
    const f = { id: 'kx1', faturaNo: 'KX-1', tedarikciId: 't1', tarih: x.tarih || '2026-11-12', vadeTarihi: '2026-12-12', faturaTipi: x.tip || 'Gider faturası', giderTuru: x.ana || ana, paraBirimi: x.pb, dovizKuru: x.dk, kur, kalemli: true, durum: '',
      kalemler: kalem.map(k => ({ ad: 'kx ' + k[0], giderTuru: k[0], miktar: 1, birimFiyat: k[1], tutar: k[1], kdvOrani: k[2] })) };
    if (x.pb === 'EUR') Object.assign(f, { araToplam: c(ara), kdvTutar: c(kdv), genelToplam: c(ara + kdv) });
    else Object.assign(f, { araToplam: c(r(ara * x.dk / kur)), kdvTutar: c(r(kdv * x.dk / kur)), genelToplam: c(r((ara + kdv) * x.dk / kur)), belgeTutar: { araToplam: c(ara), kdvTutar: c(kdv), genelToplam: c(ara + kdv) } });
    const olc = () => E(`(function(){ var ay = ${JSON.stringify(f.tarih.slice(0, 7))}, g = ozetDonemIcin(ay, ozetGiderKayitlari), t = {}, G = gelirGider(ay);
      g.forEach(function(v){ var k = ozetGiderTurAd(v) + (v.tahmini ? ' (tahmini)' : ''); t[k] = (t[k] || 0) + v.tl; });
      var B = ozetDonemIcin(ay, function(){ var fk = ozetFaturaGelir(); return ozetKazancMuhasebeVeri(fk.net - ozetGiderTl()); });
      return { t: t, top: g.reduce(function(a, v){ return a + v.tl; }, 0), kdv: g.reduce(function(a, v){ return a + (Number(v.kdv) || 0); }, 0), kz: (kzVeri().G.find(function(v){ return v.ay === ay; }) || kzVeri().simdi).gider,
        sk: ozetAmortismanKiymetleri().filter(function(v){ return /^kx /.test(v.ad); }).map(function(v){ return [v.ad.slice(3), v.k.bedel]; }), diger: B.diger, stok: B.stok, fr: Object.assign({ yatirim: G.yatirim }, G.kalemler), n13: ozetNakit13().K.filter(function(v){ return v.tur === 'alisTahmini'; }).reduce(function(a, v){ return a + v.tl; }, 0),
        satir: g.filter(function(v){ return v.git === 'alisfatura/kx1'; }).map(function(v){ return [v.gt, Math.round(v.tl * 100) / 100, v.aciklama]; }) }; })()`);
    await E('(state.alisFaturalari = window.__a, renderAllNow(), 0)'); const o = await olc();
    await E('(state.alisFaturalari = window.__a.concat([' + JSON.stringify(f) + ']), renderAllNow(), 0)'); const y = await olc();
    const fark = (a, b) => { const h = {}; new Set(Object.keys(a).concat(Object.keys(b))).forEach(k => { const v = r((b[k] || 0) - (a[k] || 0)); if (Math.abs(v) > 0.02) h[k] = v; }); return h; }, sirali = h => Object.keys(h).sort().map(k => [k, h[k]]);
    return { gider: sirali(fark(o.t, y.t)), top: r(y.top - o.top), kz: r(y.kz - o.kz), kdv: r(y.kdv - o.kdv), sk: y.sk, diger: r(y.diger - o.diger), fr: sirali(fark(o.fr, y.fr)), n13: r(y.n13 - o.n13), satir: y.satir };
  };
  try {
    const say2 = (ad, k, bek) => { tut('karışık fatura, ' + ad + ': gider kalem kalem', k.gider, bek.gider); yakin(ad + ': Kâr Durumu = Özet', k.kz, k.top, 0.02); tut(ad + ': amortismana giren', k.sk, bek.sk); yakin(ad + ': giderin KDV\'si', k.kdv, bek.kdv, 0.02);
      yakin(ad + ': gider + yatırım = faturanın tamamı', k.top + k.sk.reduce((a, x) => a + x[1], 0), bek.tam, 0.02); yakin(ad + ': muhasebeyle fark oluşmaz', k.diger, 0, 1); };
    const a = await karisik([['Takım / sarf', 60000, 20], ['Demirbaş', 40000, 10]]); say2('çoğu sarf', a, { gider: [['Takım / sarf', 60000]], sk: [['Demirbaş', 40000]], kdv: 12000, tam: 100000 });
    tut('listede hangi kalemlerin sayıldığı yazar', /yalnız Takım \/ sarf kalemleri \(faturanın tamamı ₺100\.000,00\)/.test(a.satir[0][2]), true); tut('Finans raporu kalem kalem (€)', a.fr, [['Demirbaş', 800], ['Takım / sarf', 1200]]);
    const b = await karisik([['Takım / sarf', 40000, 20], ['Demirbaş', 60000, 20]]); say2('çoğu demirbaş', b, { gider: [['Takım / sarf', 40000]], sk: [['Demirbaş', 60000]], kdv: 8000, tam: 100000 });
    tut('13 haftalık nakitte yalnız gider payı tekrarlanır', [a.n13 < 0, r2(a.n13 / b.n13)], [true, r2(72000 / 48000)]);
    const m = await karisik([['Yatırım (makine)', 90000, 20], ['Nakliye', 6000, 20], ['Eğitim', 4000, 0]], { tip: 'Sabit kıymet alımı' }); say2('makine alımı, yanında nakliye ve eğitim', m, { gider: [['Eğitim', 4000], ['Nakliye', 6000]], sk: [['Yatırım (makine)', 90000]], kdv: 1200, tam: 100000 });
    tut('Finans raporunda makine yatırımda, gerisi giderde', m.fr, [['Eğitim', 80], ['Nakliye', 120], ['yatirim', 1800]]);
    say2('dövizli', await karisik([['Takım / sarf', 600, 20], ['Demirbaş', 400, 20]], { pb: 'EUR', dk: 0 }), { gider: [['Takım / sarf', 30000]], sk: [['Demirbaş', 20000]], kdv: 6000, tam: 50000 });
    const i = await karisik([['Takım / sarf', 60000, 20], ['Demirbaş', 40000, 20]], { tip: 'Alış iadesi (tedarikçiye)', isaret: -1 }); tut('iade: yalnız gider kalemi gideri azaltır', [i.gider, i.sk], [[['Takım / sarf', -60000]], []]);
    const k = await karisik([['OSB aidatı', 70000, 20], ['Kira', 50000, 20]]), kt = Object.fromEntries(k.gider); tut('kira aidatla aynı faturada: kira kira olarak sayılır, o ay tahmini kira kalmaz', [kt['OSB aidatı'], await E('ozetDonemIcin("2026-11", ozetGiderKayitlari).filter(function(x){ return x.grup === "kira" && x.tahmini; }).length'), await E('ozetDonemIcin("2026-11", ozetGiderKayitlari).filter(function(x){ return x.gt === "Kira" && x.git === "alisfatura/kx1"; }).map(function(x){ return x.tl; })')], [70000, 0, [50000]]);
    // kirası yalnız karışık faturada olan ay: tahmini kira ayrıca eklenmez (fatura yokken eklenir). Tek seferde: örnek sunucu kayıtları arada geri getirebilir
    const kira = await E(`(function(){ var e = [state.alisFaturalari, state.giderler, kpPlan, kpKalemOran], f = Object.assign({}, window.__a[0], { id: 'kx2', tarih: '2026-11-12', giderTuru: 'OSB aidatı', kalemli: true, belgeTutar: { araToplam: 120000, kdvTutar: 0, genelToplam: 120000 }, kalemler: [{ ad: 'aidat', giderTuru: 'OSB aidatı', tutar: 70000 }, { ad: 'kira', giderTuru: 'Kira', tutar: 50000 }] });
      try { kpPlan = function(){ return { giderler: [{ ad: 'Kira', tutar: 50000 }] }; }; kpKalemOran = function(){ return 1; }; state.giderler = e[1].filter(function(g){ return g.tur !== 'Kira'; });
        return [[], [f]].map(function(l){ state.alisFaturalari = window.__a.filter(function(x){ return x.giderTuru !== 'Kira'; }).concat(l); return ozetDonemIcin('2026-11', ozetGiderKayitlari).filter(function(x){ return x.grup === 'kira' || x.gt === 'OSB aidatı'; }).map(function(x){ return [x.gt || 'tahmini kira', x.tl]; }); });
      } finally { state.alisFaturalari = e[0]; state.giderler = e[1]; kpPlan = e[2]; kpKalemOran = e[3]; } })()`);
    tut('kirası karışık faturada olan ayda tahmini kira ayrıca sayılmaz', kira, [[['tahmini kira', 50000]], [['OSB aidatı', 70000], ['Kira', 50000]]]);
    const t = await karisik([['Takım / sarf', 60000, 20], ['Takım / sarf', 40000, 20]]); tut('tek türlü fatura eskisi gibi tek satır', [t.gider, t.satir.length, /yalnız/.test(t.satir[0][2])], [[['Takım / sarf', 100000]], 1, false]);
    const h = await karisik([['Demirbaş', 60000, 20], ['Demirbaş', 40000, 20]]); tut('bütünü yatırım olan fatura gidere girmez', [h.gider, h.sk.reduce((a, x) => a + x[1], 0)], [[], 100000]);
  } finally { await E('(state.alisFaturalari = window.__a, renderAllNow(), 0)'); await bekle(120); }
  yakin('fatura kalkınca aynı sonuç', await E('kzVeri().guncel'), V.guncel);

  // ---------- r491: "Kasa, alacak, borç"ta KDV iki yönüyle ----------
  // Devreden KDV artı, bu ayın ödenecek KDV'si ve KDV-2'si eksi. Belge geçici eklenir: hangi ayda ve hangi KDV durumunda olursa olsun toplam yalnız KDV hariç
  // tutar kadar değişmeli; yeni satırın rakamı kendi hesap sayfasında geçmeli; ay dönünce toplam aynı kalmalı (bu ayın KDV'si "Vergi ve SGK borcu"na geçer)
  await E('(window.__k = [state.alisFaturalari, state.faturalar, state.tanimKayitlari, state.satisIadeleri], 0)');
  const durumu = () => E('(function(){ var D = kzDurum(), K = muhKdvDonem(thisMonthKey()), g = function(ad){ var x = D.l.find(function(x){ return x.ad === ad; }); return x ? x.tl : 0; }; return { net: D.net, dev: g("Devreden KDV"), ode: g("Bu ayın KDV\'si"), ode2: g("Bu ayın KDV-2\'si"), vergi: g("Vergi ve SGK borcu"), borc: g("Tedarikçi ve gider borcu"), avans: g("Tedarikçi avansı"), cari: toplamla(state.musteriler, function(c){ return cariAcikPB(c.id, "Alış", "TRY").tutar; }), kdv: [K.sonrakiDevreden, K.odenecek] }; })()');
  const kdvAlis = (tarih, n, ek) => { const x = Object.assign({ tev: 0, tip: 'Gider faturası', tur: 'Takım / sarf' }, ek), kur = 50, k = n * 0.2, t = k * x.tev, // alış iadesi: n eksi
      B = { araToplam: n, kdvOrani: 20, kdvTutar: k, tevkifatTutar: t, genelToplam: n + k - t };
    return '(state.alisFaturalari = window.__k[0].concat([' + JSON.stringify({ id: 'kv1', faturaNo: 'KV-1', tedarikciId: 't1', tarih, vadeTarihi: tarih, faturaTipi: x.tip, giderTuru: x.tur, paraBirimi: 'TRY', dovizKuru: 1, kur, durum: '', kdvOrani: 20, tevkifatOrani: x.tev ? '5/10' : '',
      araToplam: n / kur, kdvTutar: k / kur, tevkifatTutar: t / kur, genelToplam: B.genelToplam / kur, belgeTutar: B }) + ']), renderAllNow(), 0)'; };
  const kdvSatis = (tarih, n) => '(state.faturalar = window.__k[1].concat([(function(){ var f = window.__k[1].filter(function(f){ return f.durum === "Kesildi"; })[0], B = { araToplam: ' + n + ', kdvOrani: 20, kdvTutar: ' + n * 0.2 + ', tevkifatTutar: 0, genelToplam: ' + n * 1.2 + ' }; ' +
    'return Object.assign({}, f, { id: "kv2", faturaNo: "KV-2", tarih: "' + tarih + '", kur: 50, araToplam: B.araToplam / 50, kdvTutar: B.kdvTutar / 50, genelToplam: B.genelToplam / 50, belgeTutar: B, kalemler: [] }); })()]), renderAllNow(), 0)';
  const kdvGeri = () => E('(state.alisFaturalari = window.__k[0], state.faturalar = window.__k[1], state.tanimKayitlari = window.__k[2], state.satisIadeleri = window.__k[3], renderAllNow(), 0)');
  try {
    const o = await durumu(); yakin('devreden KDV = KDV Beyanı', o.dev, o.kdv[0]); tut('örnekte devreden var, bu ayın ödenecek KDV\'si yok', [o.dev > 0, o.ode, o.ode2], [true, 0, 0]);
    const belge = async (ad, js, fark, bak) => { await kdvGeri(); await E(js); await bekle(120); const y = await durumu(); yakin('KDV, ' + ad + ': toplam yalnız KDV hariç tutar kadar değişir', y.net - o.net, fark, 0.05); bak(y);
      yakin('KDV, ' + ad + ': ekranda satırlar toplanınca', topla((await satirlar('#kzDurum .kz-tablo')).filter((x, i, l) => i < l.findIndex(z => /^=/.test(z[0])))), y.net, 8); return y; };
    const sayfada = async (k, v) => { const f = await E('((kaynakSayfa(' + JSON.stringify(k) + ') || { h: "" }).h.match(/class="oz-formul">([\\s\\S]*?)<\\/div>/) || ["", ""])[1].replace(/<[^>]+>/g, " ")'); return (f.match(/₺\d[\d.]*(,\d+)?/g) || []).some(x => Math.abs(Number(x.slice(1).replace(/\./g, '').replace(',', '.')) - v) <= 1); };
    await git('kardurumu');
    await belge('bu ay alış', kdvAlis('2026-12-03', 100000), -100000, y => yakin('bu ay alış: devreden KDV\'si kadar büyür', y.dev - o.dev, 20000));
    await belge('geçen ay alış', kdvAlis('2026-11-12', 100000), -100000, y => yakin('geçen ay alış: vergi borcu KDV\'si kadar azalır', y.vergi - o.vergi, 20000));
    const m = await belge('geçen ay makine', kdvAlis('2026-11-12', 3000000, { tip: 'Sabit kıymet alımı', tur: 'Yatırım (makine)' }), -3000000, y => tut('makine KDV\'si: geçen ayın KDV borcu kalkar, gerisi devreder', [y.vergi, r2(y.dev - o.dev)], [0, r2(600000 + o.vergi)]));
    tut('devreden, hesap sayfasında', await sayfada('k:kdvay:2026-12', m.dev), true);
    await belge('bu ay satış, devreden yetiyor', kdvSatis('2026-12-04', 20000), 20000, y => tut('devreden satış KDV\'si kadar azalır, ödenecek çıkmaz', [r2(y.dev - o.dev), y.ode], [-4000, 0]));
    const st = await belge('bu ay satış, devreden yetmiyor', kdvSatis('2026-12-04', 100000), 100000, y => tut('devreden biter, kalan bu ayın KDV\'si', [y.dev, r2(y.ode)], [0, r2(o.dev - 20000)]));
    tut('bu ayın KDV\'si, hesap sayfasında', await sayfada('k:vergikalem:KDV|2026-12', -st.ode), true);
    tut('yeni satırlarla da cümle, hüküm ve tahmin sözü yok', [await cumle(), (await tahminsiz()).kotu], [[], []]);
    // KDV'si ay bitmeden ödenirse borç kalmaz (geçen ayın KDV'si de ödenmişken; yoksa ödeme geçen aya sayılır)
    await E('(state.tanimKayitlari = window.__k[2].concat([["2026-11", ' + -o.vergi + '], ["2026-12", ' + -st.ode + ']].map(function(x, i){ return { id: "kvo" + i, tur: "vergiOdeme", kalem: "KDV", donem: x[0], tarih: "2026-12-07", tutar: x[1], hesapId: "hbanka" }; })), renderAllNow(), 0)'); await bekle(120);
    const od = await durumu(); tut('ay bitmeden ödenen KDV borç yazılmaz', [od.ode, od.vergi], [0, 0]); yakin('ödeme toplamı değiştirmez', od.net, st.net, 0.05);
    // r492: iade. Tedarikçiye iade edilen mal borcu Cari Hesap'taki kadar azaltır; borçtan büyükse avans olur; iadeden önceki günün borcu değişmez
    const IA = { tip: 'Alış iadesi (tedarikçiye)' }, kasaF = g => E('ozetKasaFaturalar(' + JSON.stringify(g) + ').replace(/<[^>]+>/g, " ").replace(/\\s+/g, " ")'), borcu = g => E('nakitDonusum(' + JSON.stringify(g) + ').borc');
    await kdvGeri(); const b0 = [await borcu('2026-12-02'), await borcu('2026-12-08')]; tut('iade yokken iade satırı yazılmaz', [/iade/i.test(await kasaF('2026-12-08')), /iade ₺/.test(await E('kaynakSayfa("k:kbf:odemebek").h'))], [false, false]);
    for (const [ad, t] of [['bu ay', '2026-12-03'], ['geçen ay', '2026-11-12']]) await belge(ad + ' alış iadesi', kdvAlis(t, -100000, IA), 100000, y => tut(ad + ' alış iadesi: borç KDV dahil tutar kadar azalır, Cari Hesap\'la aynı', [r2(y.borc - o.borc), r2(o.cari - y.cari)], [120000, 120000]));
    await kdvGeri(); await E(kdvAlis('2026-12-03', -100000, IA)); await bekle(80); const ib = await borcu('2026-12-08'), kf = await kasaF('2026-12-08');
    tut('iadeden önceki günün borcu değişmez', [r2(await borcu('2026-12-02') - b0[0]), r2(ib - b0[1]), /Alış iadeleri/.test(await kasaF('2026-12-02'))], [0, -120000, false]);
    tut('iade ve kalan borç hesap sayfalarında', [await sayfada('k:kbf:odemebek', ib), await sayfada('k:kbf:odemebek', 120000), await sayfada('k:kbf:ai', 120000)], [true, true, true]);
    tut('Kasa & banka ayrıntısında da iade düşülür', [/− Alış iadeleri 1 −₺120\.000/.test(kf), kf.indexOf('(alış faturası − iade + ödenmemiş gider − ödeme) ' + tl(ib)) > 0], [true, true]);
    await belge('borçtan büyük alış iadesi', kdvAlis('2026-12-03', -1000000, IA), 1000000, y => tut('borçtan büyük iade tedarikçi avansı olur', [y.borc, r2(y.avans)], [0, r2(1200000 + o.borc)]));
    await belge('satış iadesi', '(state.satisIadeleri = (window.__k[3] || []).concat([{ id: "kv3", no: "KV-3", cariId: "c1", tarih: "2026-12-04", kur: 50, kdvOrani: 20, araToplam: 400, kdvTutar: 80, genelToplam: 480, kalemler: [] }]), renderAllNow(), 0)', -20000, y => yakin('satış iadesinin KDV\'si devredene eklenir', y.dev - o.dev, 4000));
    // ay dönümü: aynı kayıtlar, saat 1 Ocak
    await belge('bu ay tevkifatlı alış', kdvAlis('2026-12-03', 100000, { tev: 0.5 }), -100000, y => tut('KDV\'nin tamamı devredene, tevkif edilen kısmı KDV-2\'ye', [r2(y.dev - o.dev), r2(y.ode2)], [20000, -10000]));
    tut('KDV-2, hesap sayfasında', await sayfada('k:vergikalem:KDV-2 (tevkifat)|2026-12', 10000), true);
    for (const [ad, js, a] of [['tevkifatlı alış', kdvAlis('2026-12-03', 100000, { tev: 0.5 }), 'ode2'], ['satış', kdvSatis('2026-12-04', 100000), 'ode']]){
      await kdvGeri(); await E(js); await bekle(80); const a0 = await durumu(); await p.clock.setFixedTime(new Date('2027-01-01T10:00:00+03:00'));
      try { await E('(state.faturalar = state.faturalar.slice(), state.tanimKayitlari = state.tanimKayitlari.slice(), renderAllNow(), 0)'); await bekle(80); const a1 = await durumu(); yakin('ay dönünce toplam aynı (' + ad + ')', a1.net, a0.net, 0.05); tut('ay dönünce Vergi ve SGK borcuna geçer (' + ad + ')', [a1[a], r2(a1.vergi - a0.vergi - a0[a])], [0, 0]); }
      finally { await p.clock.setFixedTime(new Date('2026-12-08T10:00:00+03:00')); }
    }
  } finally { await kdvGeri(); await bekle(120); }
  yakin('KDV denemesi bitince aynı sonuç', await E('kzVeri().guncel'), V.guncel);

  // ---------- Yetki ----------
  const rolle = async (r, is) => { await E('(window.__rol = aktifRol, aktifRol = function(){ return ' + JSON.stringify(r) + '; }, renderAllNow(), 0)'); await bekle(120); try { return await is(); } finally { await E('(aktifRol = window.__rol, renderAllNow(), 0)'); await bekle(120); } };
  const menude = () => p.evaluate(() => { const b = document.querySelector('.navbtn[data-tab="kardurumu"]'); return !b.classList.contains('yetkisiz'); });
  tut('Kalite (maliyet yetkisi yok): menüde yok, içi boş', await rolle('Kalite', async () => { await E('EK_RENDER.kardurumu(), 0'); return [await menude(), await p.evaluate(() => document.getElementById('karDurumuIcerik').textContent)]; }), [false, '']);
  await git('kardurumu');
  tut('Muhasebe: sayfanın tamamı', await rolle('Muhasebe', async () => { await git('kardurumu'); return [await menude(), await p.$$eval('#karDurumuIcerik .block', b => b.length), await E('kzVeri().taban')]; }), [true, 4, 'fatura']);
  tut('Planlama: kasa bölümleri yok, gelir üretim karşılığı', await rolle('Planlama', async () => { await git('kardurumu'); return [await menude(), await p.$('#kzDurum') !== null, /Kasa ve banka/.test(await yazi('#karDurumuIcerik')), /Üretim karşılığı/.test(await yazi('#kzGelen')), await E('kzVeri().taban')]; }), [true, false, false, true, 'uretim']);

  // ---------- Hesap Defteri kullanılmaz (açıklamalarda yazan iki kural) ----------
  const ikili = () => E('[kzVeri().guncel, kzDurum().net, virgoToplam().kalanO.tl]'), once = await ikili();
  const defter = (id, ek) => JSON.stringify(Object.assign({ id, tur: 'virgo', tarih: '2026-11-10', hareket: 'Harcama', odeyen: '', kaynak: 'Otomatik', kategori: 'Malzeme & takım', aciklama: 'Deneme', belgeNo: '', odemeSekli: 'Banka / EFT', durum: 'Ödendi', vade: '',
    paraBirimi: '₺', tutarTuru: 'KDV hariç', tutar: 50000, kdvOrani: '0', fatura: 'Bizim adımıza / fişsiz (KDV maliyet)', kur: '' }, ek));
  await E('(window.__d = [state.tanimKayitlari, state.giderler], 0)');
  try {
    await E('(state.tanimKayitlari = window.__d[0].concat([' + defter('vgK1', { hareket: 'Virgo\'dan alınan (nakit / havale)' }) + ', ' + defter('vgK2', { odeyen: 'Ortak', kaynak: 'Kendi cebimizden' }) + ']), renderAllNow(), 0)'); await bekle(120);
    const d = await ikili(); yakin('yalnız Hesap Defteri\'ne yazılan harcama kârı değiştirmez', d[0], once[0]); yakin('Virgo hesabındaki borç "Kasa, alacak, borç"a girmez', d[1], once[1]); yakin('oysa defterde borç artmıştır', d[2] - once[2], 50000, 1);
    await E('(state.tanimKayitlari = window.__d[0], state.giderler = window.__d[1].concat([Object.assign({}, window.__d[1][0], { id: "gK1", tarih: "2026-11-10", tur: "Diğer", aciklama: "Ortağın ödediği", cariId: "", paraBirimi: "TRY", dovizKuru: 1, belgeTutar: 50000, belgeKdv: 0, tutar: 50000 / 54.9, kur: 54.9, kdvTutar: 0, odemeDurumu: "Ödendi", odeyenOrtak: "Ortak", hesapId: "", donemAy: 1 })]), renderAllNow(), 0)'); await bekle(120);
    const g = await ikili(); yakin('Giderler\'e girilen ortak harcaması kârdan düşer (vergi payı geri)', once[0] - g[0], 50000 * (1 - await E('kzVeri().oran') / 100), 1); yakin('ama kasadan ve borçtan düşmez', g[1], once[1]);
  } finally { await E('(state.tanimKayitlari = window.__d[0], state.giderler = window.__d[1], renderAllNow(), 0)'); await bekle(120); }

  // ---------- Geçmişi kısa, ekside, boş ----------
  const AD = ['uretim', 'sevkiyatlar', 'faturalar', 'tahsilatlar', 'siparisler', 'alisFaturalari', 'odemeler', 'giderler', 'duruslar', 'stokHareketleri', 'tanimKayitlari', 'personel'];
  await E('(window.__s = {}, ' + JSON.stringify(AD) + '.forEach(function(k){ window.__s[k] = state[k]; }), 0)');
  const kes = async gun => { await E('(' + JSON.stringify(AD) + '.forEach(function(k){ state[k] = (window.__s[k] || []).filter(function(x){ return k === "personel" ? ' + JSON.stringify(gun) + ' < "2027" : k === "tanimKayitlari" ? x.tur === "hesap" : String(x.tarih || x.ay || "") >= ' + JSON.stringify(gun) + '; }); }), KZ.donem = "", renderAllNow(), 0)'); await git('kardurumu'); };
  try {
    await kes('2026-11-01');
    const kv = () => E('(function(){ var V = kzVeri(); return { n: V.n, kasim: V.G.length ? V.G[V.G.length - 1].net : null, guncel: V.guncel }; })()'); let k = await kv();
    tut('tek tamamlanan ay: üç kart, iki noktalı grafik', [k.n, (await kartlar()).map(x => x.ad), await E('KZ.N.length')], [1, ['Güncel', 'Aralık 2026', 'Kasım 2026'], 2]);
    // az ay varken grafik dar, tablo yanında
    tut('az ay varken tablo grafiğin yanında', await p.evaluate(() => { const g = document.querySelector('#kzGrafik').getBoundingClientRect(), t = document.querySelector('#kzTabloKat').getBoundingClientRect(), k = document.querySelector('.kz-ayay').getBoundingClientRect(); return [t.left >= g.right, t.right <= k.right + 1, g.width < 500]; }), [true, true, true]);
    await E('(state.giderler = state.giderler.concat([Object.assign({}, state.giderler[0], { id: "gZ", tarih: "2026-11-10", tur: "Diğer", aciklama: "Kuruluş gideri", paraBirimi: "TRY", dovizKuru: 1, belgeTutar: 700000, belgeKdv: 0, tutar: 700000 / 54.9, kur: 54.9, kdvTutar: 0, donemAy: 1 })]), renderAllNow(), 0)'); await bekle(150);
    k = await kv(); let c = await kartlar(); tut('ekside başlayan iş: aynı kartlar, eksi işaretli rakam, hüküm yok', [k.kasim < 0, c[0].net === Math.round(k.guncel), c[2].net === Math.round(k.kasim), / bad( |$)/.test(c[2].cls), await cumle()], [true, true, true, true, []]);
    await kes('2026-12-01'); c = await kartlar();
    tut('tamamlanan ay yokken: tek kart ve tek dönem Güncel, grafik yok, tabloda bir satır', [await E('kzVeri().n'), c.map(x => x.ad), await p.$$eval('#kzDonem option', o => o.map(e => e.value)), await p.$('#kzGrafik') !== null, (await tablo()).rs.map(r => r.ad)], [0, ['Güncel'], ['bugun'], false, ['Aralık 2026 güncel']]);
    yakin('tamamlanan ay yokken: Güncel bu ayın rakamı', c[0].net, await E('kzVeri().simdi.net'), 1);
    await E('(window.__c = state.config, state.config = Object.assign({}, state.config, { kapasitePlan: null }), 0)'); await kes('2027-06-01'); // kira ve ürünler Aylık Kapasite'den de gelmesin
    tut('hiç kayıt yokken: tek cümle, hata yok', [/Henüz fatura ve gider kaydı yok/.test(await yazi('#karDurumuIcerik')), await p.$('#kzGrafik') !== null], [true, false]);
  } finally { await E('(' + JSON.stringify(AD) + '.forEach(function(k){ state[k] = window.__s[k]; }), state.config = window.__c || state.config, KZ.donem = "", renderAllNow(), 0)'); await git('kardurumu'); }
  yakin('kayıtlar geri konunca aynı sonuç', await E('kzVeri().guncel'), V.guncel);

  // ---------- Telefon ----------
  const boy = p.viewportSize();
  try {
    await p.setViewportSize({ width: 390, height: 844 }); await bekle(400);
    const t = await p.evaluate(() => { const s = document.querySelector('#kzGrafik svg'), r = s.getBoundingClientRect(), b = s.querySelector('.kz-guncelyazi text').getBoundingClientRect(); return [document.documentElement.scrollWidth <= innerWidth, r.right <= innerWidth, Number(s.getAttribute('width')) < 390, b.left >= r.left && b.right <= r.right]; });
    tut('telefonda sayfa, grafik ve Güncel yazısı ekrana sığar', t, [true, true, true, true]);
    tut('telefonda Güncel kartı en üstte ve boydan boya, öteki ikisi yan yana; tablo grafiğin altında', await p.$$eval('#kzKarar .kz-kartlar .card', c => { const r = c.map(e => e.getBoundingClientRect()); return [r[0].width > r[1].width * 1.9, r[1].top > r[0].bottom, r[1].top === r[2].top, document.querySelector('#kzTabloKat').getBoundingClientRect().top >= document.querySelector('#kzGrafik').getBoundingClientRect().bottom]; }), [true, true, true, true]);
    tut('telefonda kart yazıları taşmaz', await p.$$eval('#kzKarar .kz-kartlar .oz-kirilim', l => l.filter(e => e.scrollWidth > e.clientWidth + 1).length), 0);
    tut('telefon menüsünde en üstte', await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__ozerp.hesapla('telMenuHtml()'); return d.querySelector('[data-tpgit]').dataset.tpgit; }), 'kardurumu');
  } finally { await p.setViewportSize(boy); await bekle(400); }
  tut('geniş ekrana dönünce grafik yeniden çizilir', await p.evaluate(() => Number(document.querySelector('#kzGrafik svg').getAttribute('width')) > 900), true);
  return { l, n };
}
module.exports = { karDene };
