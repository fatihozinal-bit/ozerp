// r478: geniş ekranda liste solda, seçilen kayıt sağda (m15_tablo: tgYanCiz).
'use strict';
const { gecmisAc } = require('./gezinme');

async function yanyanaDene(p, sekmeler){
  const l = [], bekle = ms => p.waitForTimeout(ms), E = x => p.evaluate(x => window.__ozerp.hesapla(x), x); let n = 0;
  const tut = (ad, bulunan, beklenen) => { n++; if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  const git = async s => { await E('gitSekme(' + JSON.stringify(s) + '), 0'); await bekle(150); };
  const boy = async (w, h) => { await p.setViewportSize({ width: w, height: h || 900 }); await bekle(320); };
  // i. satıra gerçek fareyle tıkla (x: satırın soluna uzaklık)
  const yeri = (i, x) => p.evaluate(a => { const r = document.querySelectorAll('section.panel.active .tg tr.tg-satir')[a[0]].getBoundingClientRect(); return [a[1] < 0 ? r.right + a[1] : r.left + a[1], r.top + r.height / 2]; }, [i, x || 200]);
  const tikla = async (i, x) => { const y = await yeri(i, x); await p.mouse.click(y[0], y[1]); await bekle(60); };
  const dugme = async yon => { await p.evaluate(y => document.querySelector('section.panel.active [data-tgyan="' + y + '"]').click(), yon); await bekle(60); };
  const d = () => p.evaluate(() => {
    const T = document.querySelector('section.panel.active .tg'), Y = T.querySelector('.tg-yan'), s = Array.from(T.querySelectorAll('tr.tg-satir')), k = T.querySelector('.tg-kutu'), c = Array.from(T.querySelectorAll('.tg-yan .recordrow'));
    return { yan: T.classList.contains('yan'), kart: c.map(x => x.dataset.rid), isaretli: s.filter(x => x.classList.contains('tg-acik')).map(x => x.dataset.rid), altta: T.querySelectorAll('tr.tg-ac').length, sira: Y ? Y.querySelector('.sira').textContent : '',
      odak: document.activeElement.matches('tr.tg-satir') ? document.activeElement.dataset.rid : '', tasma: k.scrollWidth - k.clientWidth > 1 || !!Y && Y.scrollWidth - Y.clientWidth > 1, kolon: Array.from(T.querySelectorAll('.tg-tablo > thead > tr:first-child > th[data-k]')).filter(x => x.offsetWidth).length };
  });
  const formuKapat = async () => { await p.evaluate(() => { const b = document.getElementById('formIptal'); if (document.querySelector('#formOverlay.open') && b) b.click(); }); await bekle(100); };
  const rid = i => p.evaluate(i => document.querySelectorAll('section.panel.active .tg tr.tg-satir')[i].dataset.rid, i);
  const birak = await gecmisAc(p);
  try {
    await boy(1440); await git('faturalar');
    const bas = await d(), top = await E('state.faturalar.length'), r3 = await rid(3), r5 = await rid(5);
    // açma, değiştirme, kapatma: liste olduğu yerde kalır
    const y3 = await yeri(3); await tikla(3); let x = await d();
    tut('tıklanan kayıt sağda', [x.yan, x.kart, x.isaretli, x.altta, x.tasma, x.sira], [true, [r3], [r3], 0, false, '4 / ' + top]);
    tut('ayrıntısı açık', await p.evaluate(() => { const e = document.querySelector('.tg-yan .rdetail'); return !!e && e.offsetHeight > 50; }), true);
    tut('satır yerinden oynamaz', await yeri(3), [y3[0], y3[1]]);
    tut('daralan listede sütun azalır', x.kolon < bas.kolon && x.kolon >= 5, true);
    tut('gizlenen sütunların değeri kaydın altında', await p.evaluate(() => { const g = Array.from(document.querySelectorAll('#panel-faturalar .tg-tablo > thead > tr:first-child > th[data-k]')), t = document.querySelector('#panel-faturalar tr.tg-acik'), a = Array.from(document.querySelectorAll('.tg-yan-alan dd')).map(e => e.textContent);
      return g.filter((h, i) => !h.offsetWidth && t.cells[i + 1].textContent.trim() && !a.includes(t.cells[i + 1].textContent)).map(h => h.dataset.k); }), []);
    await tikla(5); x = await d(); tut('başka satır: kayıt değişir', [x.kart, x.isaretli, x.odak, x.sira], [[r5], [r5], r5, '6 / ' + top]);
    await p.keyboard.press('ArrowUp'); await bekle(40); await p.keyboard.press('ArrowUp'); await bekle(40); x = await d(); tut('↑ ile önceki kayıtlar', [x.kart, x.odak], [[r3], r3]);
    await dugme(1); await dugme(1); tut('› ile sonraki kayıtlar', (await d()).kart, [r5]);
    await p.keyboard.press('Escape'); await bekle(60); x = await d(); tut('Esc kapatır, sütunlar geri gelir', [x.yan, x.kart, x.isaretli, x.kolon, x.odak], [false, [], [], bas.kolon, r5]);
    await tikla(3); await tikla(3); await bekle(700); tut('aynı satıra yeniden tıklayınca kapanır', (await d()).yan, false);
    await tikla(0); tut('ilk kayıtta ‹ kapalı', await p.evaluate(() => [document.querySelector('[data-tgyan="-1"]').disabled, document.querySelector('[data-tgyan="1"]').disabled]), [true, false]);
    await dugme(0); tut('× kapatır', (await d()).yan, false);
    // oklarla uzağa gidince satır tablo kutusunda görünür kalır, sayfa kaymaz
    await tikla(2); const sy = await p.evaluate(() => window.scrollY); for (let i = 0; i < 40; i++) await p.keyboard.press('ArrowDown'); await bekle(80);
    tut('40 kayıt aşağı', await p.evaluate(sy => { const t = document.querySelector('#panel-faturalar tr.tg-acik').getBoundingClientRect(), k = document.querySelector('#panel-faturalar .tg-kutu'), r = k.getBoundingClientRect(); return [document.querySelector('.tg-yan .sira').textContent.split(' ')[0], t.top >= r.top + k.querySelector('thead').offsetHeight - 1 && t.bottom <= r.bottom - k.querySelector('tfoot').offsetHeight + 1, Math.abs(window.scrollY - sy) < 1]; }, sy), ['43', true, true]);
    // canlı veri gelince (yeniden çizim) kayıt ve okunan yer durur
    await p.evaluate(() => { document.querySelector('.tg-yan').scrollTop = 40; }); await bekle(40); const o = await d(), ys = await p.evaluate(() => [document.querySelector('.tg-yan').scrollTop, document.querySelector('#panel-faturalar .tg-kutu').scrollTop]);
    await E('renderAllNow(), 0'); await bekle(120); x = await d();
    tut('yeniden çizimde kayıt ve yer durur', [x.kart, x.kolon, await p.evaluate(() => [document.querySelector('.tg-yan').scrollTop, document.querySelector('#panel-faturalar .tg-kutu').scrollTop])], [o.kart, o.kolon, ys]);
    tut('yeniden çizimde klavye aynı satırda', x.odak, o.kart[0]); await p.keyboard.press('ArrowDown'); await bekle(60);
    tut('yeniden çizimden sonra ↓ çalışır', (await d()).sira, '44 / ' + top); await p.keyboard.press('ArrowUp'); await bekle(60);
    // başka sayfaya gidip Geri: kayıt açık; menüden açınca liste tam genişlikte
    await git('islemgecmisi'); await p.evaluate(() => history.back()); await bekle(480); x = await d(); tut('Geri: seçili kayıt sağda', [x.yan, x.kart, x.kolon], [true, o.kart, o.kolon]);
    await git('islemgecmisi'); await git('faturalar'); x = await d(); tut('menüden açınca liste tam genişlikte', [x.yan, x.kolon], [false, bas.kolon]);
    // çift tık düzenler; satırın sağ ucunda ikinci tık sağda beliren düğmeye basmış sayılmaz
    for (const [ad, sol] of [['ortasına', 200], ['sağ ucuna', -160]]){
      const c = await yeri(4, sol); await p.mouse.dblclick(c[0], c[1]); await bekle(200);
      tut('satırın ' + ad + ' çift tık', [await p.evaluate(() => { const f = document.getElementById('formOverlay'); return [f.classList.contains('open'), /düzenle/i.test(f.textContent)]; }), (await d()).kart], [[true, true], []]);
      await formuKapat(); await bekle(650);
    }
    await tikla(1); await bekle(650); const c = await yeri(4); await p.mouse.dblclick(c[0], c[1]); await bekle(200);
    tut('sağda kayıt açıkken başka satıra çift tık', (await d()).kart, [await rid(1)]); await formuKapat(); await dugme(0);
    // karttaki düğme çalışır
    await tikla(1); await p.evaluate(() => { const b = Array.from(document.querySelectorAll('.tg-yan .ftr-arac button')).find(x => /İşlem geçmişi/.test(x.textContent)); b.click(); }); await bekle(150);
    tut('karttaki düğme çalışır', await p.evaluate(() => { const f = Array.from(document.querySelectorAll('#formOverlay.open, #confirmOverlay.open, .modal-overlay.open')); return f.length > 0; }), true);
    await formuKapat();
    // arama kaydı elerse sağ taraf kapanır; arama kalkınca kayıt geri gelir
    const ara = q => p.evaluate(q => { const i = document.querySelector('#panel-faturalar .liste-arac input[type=search]'); i.value = q; i.dispatchEvent(new Event('input')); }, q), r1 = (await d()).kart;
    await ara('bulunmaz-xyz'); await bekle(80); tut('arama kaydı eleyince', (await d()).yan, false);
    await ara(''); await bekle(80); tut('arama kalkınca', (await d()).kart, r1); await dugme(0);
    // başka sayfadan kayda gitme
    const uz = await E('state.faturalar[state.faturalar.length - 3].id'); await git('ozet'); await E('gitKayit("faturalar", ' + JSON.stringify(uz) + '), 0'); await bekle(400);
    tut('kayda gidince sağda açılır', [(await d()).kart, await p.evaluate(() => { const t = document.querySelector('#panel-faturalar tr.tg-acik').getBoundingClientRect(); return t.top > 0 && t.bottom < innerHeight; })], [[uz], true]);
    // pencere daralınca satırın altına iner, genişleyince sağa döner
    await boy(1000); x = await d(); tut('dar pencerede satırın altında', [x.yan, x.altta, x.kolon], [false, 1, bas.kolon]);
    await boy(1440); x = await d(); tut('genişleyince sağda', [x.yan, x.altta, x.kart], [true, 0, [uz]]);
    // Görünüm menüsünden kapatma
    const secenek = async () => { await p.evaluate(() => Array.from(document.querySelectorAll('#panel-faturalar .liste-arac button')).find(b => /Görünüm/.test(b.textContent)).click()); await bekle(80);
      await p.evaluate(() => Array.from(document.querySelectorAll('.islem-menu button, .islem-menu [role=menuitem]')).find(b => /Kaydı sağda aç/.test(b.textContent)).click()); await bekle(100); };
    await secenek(); x = await d(); tut('Görünüm › Kaydı sağda aç kapalı', [x.yan, x.altta], [false, 1]);
    await secenek(); x = await d(); tut('Görünüm › Kaydı sağda aç açık', [x.yan, x.altta], [true, 0]); await dugme(0);

    // bütün tablo listeleri: kayıt sağda açılır, hiçbir şey taşmaz, her sütunun değeri listede ya da kayıtta
    const liste = await E('Object.keys(TABLO_TANIM)'), denenen = [], sayfa = {};
    for (const s of sekmeler){ await E('gitSekme(' + JSON.stringify(s) + '), 0'); await bekle(30); for (const id of await p.evaluate(a => a.filter(id => { const e = document.getElementById(id); return e && e.closest('section.panel.active'); }), liste)) sayfa[id] = s; }
    for (const id of Object.keys(sayfa)){
      const s = sayfa[id]; await git(s); const eski = await E('JSON.stringify(tgAyar(' + JSON.stringify(id) + '))');
      const say = await E('(function(){ var el = byId(' + JSON.stringify(id) + '); if (!el._tgArac) return 0; laModSec(el, el._tgArac, "tablo"); return el._tg && el._tg.offsetWidth >= 1100 ? el._tg.querySelectorAll("tr.tg-satir").length : 0; })()');
      if (say){
        for (const w of [1366, 1920]){
          await boy(w); const r = await E('(function(){ var el = byId(' + JSON.stringify(id) + '), T = el._tg, s = T.querySelectorAll("tr.tg-satir"), i = Math.min(1, s.length - 1); if (!T.classList.contains("yan")) s[i].click(); var Y = T.querySelector(".tg-yan"), k = T.querySelector(".tg-kutu"); if (!Y) return "sağda açılmadı";' +
            'var tasan = k.scrollWidth - k.clientWidth > 1 ? "liste taşıyor" : Y.scrollWidth - Y.clientWidth > 1 ? "kayıt taşıyor" : document.documentElement.scrollWidth > innerWidth ? "sayfa taşıyor" : ""; if (tasan) return tasan;' +
            'var a = Array.prototype.map.call(Y.querySelectorAll(".tg-yan-alan dd"), function(x){ return x.textContent; }), t = T.querySelector("tr.tg-acik"), y = Array.prototype.filter.call(T.querySelectorAll(".tg-tablo > thead > tr:first-child > th[data-k]"), function(h){ var c = t.cells[h.cellIndex]; return !h.offsetWidth && c.textContent.trim() && a.indexOf(c.textContent) < 0; }); return y.length ? "görünmeyen sütun: " + y.map(function(h){ return h.dataset.k; }).join(", ") : ""; })()');
          tut(id + ', ' + w + ' px', r, '');
        }
        // başka yazı tiplerinde de (her bilgisayarda aynı değil) liste taşmamalı
        await boy(1366); tut(id + ', başka yazı tipleri', await E('(function(){ var el = byId(' + JSON.stringify(id) + '), st = document.createElement("style"), o = []; document.head.appendChild(st); ["Arial", "\'DejaVu Sans\'", "monospace"].forEach(function(f){ [0, 0.15, 0.3].forEach(function(h){' +
          'st.textContent = "body, body * { font-family:" + f + " !important; letter-spacing:" + h + "px !important }"; tgGovde(el); var k = el._tg.querySelector(".tg-kutu"); if (!el._tg.classList.contains("yan") || k.scrollWidth - k.clientWidth > 1) o.push(f + " " + h); }); }); st.remove(); tgGovde(el); return o; })()'), []);
        denenen.push(id); await boy(1440);
      }
      await E('(function(){ var el = byId(' + JSON.stringify(id) + '); tgDurum(el.id).acik = {}; tgAyarYaz(el.id, ' + eski + '); if (el._tgArac) laModSec(el, el._tgArac, tgMod(el)); tgAyarYaz(el.id, ' + eski + '); })()');
    }
    if (denenen.length < 8) l.push('sağda açılan kayıt yalnız ' + denenen.length + ' listede denenebildi: ' + denenen.join(', '));
  } finally { await birak(); }
  return { l, n };
}
module.exports = { yanyanaDene };
