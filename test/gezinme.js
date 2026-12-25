// r476: akıcı gezinme — Geri / İleri ile dönülen sayfa kaldığı yerden açılır; masaüstünde üst çubuk kaydırınca sabit kalır.
'use strict';

// Geçmiş, giriş yapılınca başlar; burada giriş ekranı kaldırılıp adres düzeni elle başlatılır. Dönen fonksiyon eski hâline getirir.
async function gecmisAc(p){
  const E = x => p.evaluate(x => window.__ozerp.hesapla(x), x), eski = p.viewportSize();
  const kapi = await p.evaluate(() => { const g = document.getElementById('userGateOverlay'), a = g.classList.contains('open'); g.classList.remove('open'); return a; });
  await E('(_adres.aktif = true, history.scrollRestoration = "manual", gitSekme("ozet"), adresYaz("ozet", "", true), geriBtnGuncelle(), 0)');
  return async () => {
    await p.setViewportSize(eski);
    await E('(_adres.aktif = false, 0)');
    if (kapi) await p.evaluate(() => document.getElementById('userGateOverlay').classList.add('open'));
  };
}

async function gezinmeDene(p, sekmeler){
  const l = [], bekle = ms => p.waitForTimeout(ms), E = x => p.evaluate(x => window.__ozerp.hesapla(x), x);
  const tut = (ad, bulunan, beklenen) => { if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  const git = async s => { await E('gitSekme(' + JSON.stringify(s) + '), 0'); await bekle(150); };
  const kaydir = async (y, k) => { await p.evaluate(a => { window.scrollTo(0, a[0]); const e = Array.from(document.querySelectorAll('section.panel.active .tg-kutu')).find(x => x.offsetParent); if (e && a[1] != null) e.scrollTop = a[1]; }, [y, k]); await bekle(150); };
  const gecmis = async yon => { await p.evaluate(y => history.go(y), yon); await bekle(480); };
  const yer = () => p.evaluate(() => {
    const P = document.querySelector('section.panel.active'), g = e => e.offsetParent, k = Array.from(P.querySelectorAll('.tg-kutu')).find(g), a = Array.from(P.querySelectorAll('.liste-arac')).find(g);
    return { sayfa: P.id.slice(6), adres: location.hash, y: Math.round(window.scrollY), kutu: k ? Math.round(k.scrollTop) : 0, ara: a ? a.querySelector('input[type=search]').value : '',
      sayac: a ? (a.querySelector('.sayac').textContent.match(/^\d+( \/ \d+)? kayıt/) || [''])[0] : '', acik: P.querySelectorAll(':is(tr.tg-ac, .tg-yan) .recordrow').length, sekme: Array.from(P.querySelectorAll('.sekme-bar button.aktif')).filter(g).map(b => b.textContent.trim()).join('|') };
  });
  const birak = await gecmisAc(p); let n = 0;
  try {
    for (const [ad, w, h] of [['bilgisayar', 1366, 800], ['telefon', 390, 844]]){
      await p.setViewportSize({ width: w, height: h }); await bekle(150);
      // her sayfa: kaydır, başka sayfaya geç (o baştan açılır), Geri → aynı yer
      for (const [s, y, k] of [['faturalar', 90, 700], ['kayitlar', 2600], ['stokhareket', 1500], ['carihesap', 500], ['sevkiyat', 700, 400], ['ozet', 600], ['tanimlar', 500]]){
        await git(s); await kaydir(y, k); const once = await yer();
        if (once.y < 1 && once.kutu < 1) l.push(ad + ', ' + s + ': sayfa kaydırılamadı');
        await git('islemgecmisi'); tut(ad + ', menüden açılan sayfa baştan', (await yer()).y, 0);
        await gecmis(-1); tut(ad + ', Geri: ' + s, await yer(), once); n++;
      }
      // süzülmüş liste ve açık kayıt: aynı sayfada başka kayda gidince arama kalkar, Geri'de arama ve yer geri gelir
      await git('faturalar');
      await p.evaluate(() => { const i = document.querySelector('#panel-faturalar .liste-arac input[type=search]'); i.value = 'müşteri b'; i.dispatchEvent(new Event('input')); }); await bekle(80);
      await p.evaluate(() => document.querySelectorAll('#panel-faturalar tr.tg-satir')[6].cells[1].click()); await bekle(120);
      await kaydir(60, 150); const suz = await yer();
      await E('gitKayit("faturalar", state.faturalar.filter(function(f){ return musteriAdiById(f.musteriId) !== "Müşteri B"; })[30].id), 0'); await bekle(350);
      tut(ad + ', kayda gidince arama kalkar', (await yer()).ara, '');
      const kayit = await yer(); await gecmis(-1); tut(ad + ', Geri: süzülmüş liste ve açık kayıt', await yer(), suz);
      await gecmis(1); tut(ad + ', İleri: kaydın sayfası', await yer(), kayit); n += 2;
      await p.evaluate(() => document.querySelector('#panel-faturalar .la-temizle').click());
      // sayfa içi sekme
      await git('raporlar'); const sk = await p.evaluate(() => Array.from(document.querySelectorAll('[data-rpsekme]')).map(b => b.dataset.rpsekme));
      const sekme = async x => { await p.evaluate(x => document.querySelector('[data-rpsekme="' + x + '"]').click(), x); await bekle(150); };
      await sekme(sk[1]); await kaydir(200); const rp = await yer(); await sekme(sk[2]); await gecmis(-1); tut(ad + ', Geri: Raporlar sekmesi', await yer(), rp); n++;
      // açık form varken Geri formu kapatır, sayfa kalır
      await git('giderler');
      await p.evaluate(() => document.querySelector('#panel-giderler .ph-isler .ph-ana').click()); await bekle(120); await gecmis(-1);
      tut(ad + ', form açıkken Geri', [await p.evaluate(() => document.getElementById('formOverlay').classList.contains('open')), (await yer()).sayfa], [false, 'giderler']);
    }

    // Sabit üst çubuk: kaydırınca menünün hemen altında; kayda gidince kayıt çubuğun altında kalmaz
    await p.setViewportSize({ width: 1366, height: 800 }); await bekle(150);
    const kayan = [];
    for (const s of sekmeler){
      await git(s);
      const r = await p.evaluate(() => { const T = document.querySelector('main > .topbar'); if (!T.offsetParent) return null; window.scrollTo(0, 500); const f = Math.abs(T.getBoundingClientRect().top - document.querySelector('.sidebar').getBoundingClientRect().bottom); return { y: window.scrollY, f, yana: document.documentElement.scrollWidth > window.innerWidth }; });
      if (r && r.y > 40 && r.f > 1) kayan.push(s + ' (' + Math.round(r.f) + ' px)'); if (r && r.yana) kayan.push(s + ' (yana taşıyor)');
    }
    if (kayan.length) l.push('üst çubuk menünün altında değil: ' + kayan.join(', '));
    const gorunur = sec => p.evaluate(s => { const r = document.querySelector(s); if (!r) return 'satır yok'; const c = r.getBoundingClientRect(); return c.top >= document.querySelector('main > .topbar').getBoundingClientRect().bottom - 1 && c.bottom <= window.innerHeight; }, sec);
    for (const i of [0, 3, 400]){ const id = await E('byId("kayitTablo") && state.uretim.slice().sort(function(a, b){ return String(b.tarih).localeCompare(String(a.tarih)); })[' + i + '].id'); await E('gitKayit("kayitlar", ' + JSON.stringify(id) + '), 0'); await bekle(350); tut('gidilen kayıt üst çubuğun altında kalmıyor (' + i + ')', await gorunur('#kayitTablo tr[data-rid="' + id + '"]'), true); }
    await git('tanimlar'); await kaydir(400);
    tut('Tanımlar: kaydet çubuğu üst çubuğun altında', await p.evaluate(() => { const b = document.getElementById('tanimKaydetBar'); if (!b || !b.offsetParent) return true; return b.getBoundingClientRect().top >= document.querySelector('main > .topbar').getBoundingClientRect().bottom - 1; }), true);
  } finally { await birak(); }
  return { l, n };
}
module.exports = { gezinmeDene, gecmisAc };
