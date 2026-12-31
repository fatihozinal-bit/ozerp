// r498: ₺ / $ / € sipariş → fatura, irsaliye, iade ve cari risk. Sipariş tutarı kendi para biriminden çevrilmeli (önceden ₺180'lik sipariş €180 sayılıp
// kurla yeniden çarpılıyordu). Üç sipariş de 1000 adet: ₺180, $4, €3. Tek başına: node test/doviz.js
'use strict';
const { baslat } = require('./sunucu');
const { ornekVeri } = require('./ornek-veri');
const SIP = [['TRY', 180], ['USD', 4], ['EUR', 3]];

async function dovizDene(tarayici, saat){
  const l = [], hatalar = []; let n = 0;
  const tut = (ad, x, y) => { n++; const f = v => typeof v === 'number' ? Math.round(v * 100) / 100 : Array.isArray(v) ? v.map(f) : v; if (JSON.stringify(f(x)) !== JSON.stringify(f(y))) l.push(ad + ': beklenen ' + JSON.stringify(f(y)) + ', bulunan ' + JSON.stringify(f(x))); };
  const veri = ornekVeri(), kalip = (k, d) => Object.assign({}, k, { data: d });
  SIP.forEach(([pb, bf]) => {
    const id = 'dv' + pb;
    veri['siparisler/' + id] = kalip(veri['siparisler/sp0001'], { id, siparisNo: 'DVZ-' + pb, musteriId: 'c1', tarih: '2026-12-07', termin: '2026-12-20', durum: 'Tamamlandı', paraBirimi: pb, toplam: bf * 1000,
      kalemler: [{ stokId: 's1', ad: 'Gövde A', miktar: 1000, birim: 'adet', birimFiyat: bf, listeFiyat: bf, kdvOrani: 20, tutar: bf * 1000, sevkEdilen: 1000 }] });
    veri['sevkiyatlar/' + id] = kalip(veri['sevkiyatlar/sv0001'], { id, irsaliyeNo: 'IRSD-' + pb, siparisId: id, musteriId: 'c1', tarih: '2026-12-07', durum: 'Teslim Edildi', kalemler: [{ stokId: 's1', ad: 'Gövde A', miktar: 1000, birim: 'adet' }] });
  });
  const s = await baslat(veri, 0), ctx = await tarayici.newContext({ viewport: { width: 1400, height: 1000 }, timezoneId: 'Europe/Istanbul', locale: 'tr-TR', serviceWorkers: 'block' });
  try {
    await ctx.route(u => u.hostname !== '127.0.0.1', r => r.fulfill({ status: 200, body: '' }));
    const p = await ctx.newPage(); await p.clock.setFixedTime(new Date(saat));
    p.on('pageerror', e => hatalar.push('sayfa hatası: ' + e.message)); p.on('console', m => { if (m.type() === 'error') hatalar.push('konsol: ' + m.text().slice(0, 300)); });
    await p.goto('http://127.0.0.1:' + s.port + '/'); await p.waitForFunction(() => window.__ozerp && window.__ozerp.state().config && document.querySelector('#anaSimge .ana-s') && window.__ozerp.state().config.usdKuruTarihi, null, { timeout: 30000 }); await p.waitForTimeout(500); // günün kuru geldikten sonra (yoksa ölçüm sırasında değişir)
    const H = e => p.evaluate(e => window.__ozerp.hesapla(e), e), git = async t => { await p.evaluate(t => document.querySelector('.navbtn[data-tab="' + t + '"]').click(), t); await p.waitForTimeout(250); };
    const K = { TRY: 1, EUR: await H('muhKur(todayISO())'), USD: await H("pbKur('USD', todayISO())") }, cevir = (x, a, b) => x * K[a] / K[b];
    tut('kurlar', [K.EUR > 50, K.USD > 45, K.EUR > K.USD], [true, true, true]);
    const sip = pb => "state.siparisler.find(function(x){ return x.id === 'dv" + pb + "'; })", oku = m => Number(String(m || '').replace(/[^\d,]/g, '').replace(',', '.'));

    await git('siparisler');
    for (const [pb, bf] of SIP){
      const isaret = { TRY: '₺', USD: '$', EUR: '€' }[pb], yazi = await p.evaluate(no => { const r = [...document.querySelectorAll('#panel-siparisler .recordrow, #panel-siparisler tbody tr')].find(x => x.textContent.includes(no)); return r ? r.textContent : ''; }, 'DVZ-' + pb);
      tut(pb + ' sipariş listede kendi parasıyla yazar', [yazi.includes(isaret), yazi.replace(/\s/g, '').includes((bf * 1000).toLocaleString('tr-TR'))], [true, true]);
      tut(pb + ' siparişin € karşılığı (risk, raporlar)', await H('siparisKalanEuro(Object.assign({}, ' + sip(pb) + ", { kalemler: [{ stokId: 's1', miktar: 1000, sevkEdilen: 0, birimFiyat: " + bf + " }] }))"), cevir(bf * 1000, pb, 'EUR'));
      tut(pb + ' siparişten iade birim fiyatı (€)', await H("iadeBirimFiyat({ siparisId: 'dv" + pb + "' }, { stokId: 's1' }, todayISO())"), cevir(bf, pb, 'EUR'));
      for (const [hedef] of SIP) tut(pb + ' siparişin irsaliyesi ' + hedef + ' faturaya', await H("faturalanacakIrsaliyeler('c1', true).filter(function(i){ return i.id === 'dv" + pb + "'; }).map(function(i){ return irsaliyeKalemi(i.kalemler[0], '" + hedef + "', todayISO()).birimFiyat; })"), [cevir(bf, pb, hedef)]);
    }

    await git('faturalar');
    const sec = pb => p.evaluate(id => { const f = document.getElementById('fSiparis'); f.value = id; f.dispatchEvent(new Event('change', { bubbles: true })); const k = document.getElementById('fKapsam'); if (k.value !== 'kalan'){ k.value = 'kalan'; k.dispatchEvent(new Event('change', { bubbles: true })); } return document.getElementById('fPb').value; }, 'dv' + pb);
    const genel = () => p.evaluate(() => (document.getElementById('fOnizleme').innerText.match(/Genel toplam:\s*(\S+)/) || [])[1]);
    for (const [pb, bf] of SIP){
      tut(pb + ' siparişte önerilen fatura parası', await sec(pb), pb === 'EUR' ? await H("(state.musteriler.find(function(m){ return m.id === 'c1'; }).paraBirimi || 'EUR')") : pb);
      for (const [hedef] of SIP){
        await p.evaluate(h => { const P = document.getElementById('fPb'); P.value = h; P.dispatchEvent(new Event('change', { bubbles: true })); }, hedef);
        const g = oku(await genel()), b = cevir(bf * 1200, pb, hedef); n++; if (Math.abs(g - b) > b * 0.0005 + 0.02) l.push(pb + ' sipariş ' + hedef + ' fatura genel toplamı: beklenen ' + b.toFixed(2) + ', bulunan ' + g); // $ kuru 4 hane
      }
      // editör: aynı satırlar, seçili para biriminde
      await p.evaluate(h => { const P = document.getElementById('fPb'); P.value = h; P.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('fEditorde').click(); }, pb); await p.waitForTimeout(350);
      const ed = await p.evaluate(() => { const o = document.getElementById('formOverlay'), g = o.querySelector('[data-ke="0"] [data-kf="birimFiyat"]'); return [o.classList.contains('open'), (document.getElementById('sfPb') || {}).value, g ? Number(String(g.value).replace(',', '.')) : null]; });
      tut(pb + ' sipariş fatura editöründe', ed, [true, pb, bf]);
      await p.evaluate(() => { document.getElementById('formIptal').click(); const v = document.getElementById('confirmVazgec'); if (v && document.querySelector('#confirmOverlay.open')) v.click(); }); await p.waitForTimeout(100);
      if (await p.evaluate(() => !!document.querySelector('#formOverlay.open'))){ await p.evaluate(() => { const b = [...document.querySelectorAll('#confirmOverlay button')].find(x => x.offsetParent); if (b) b.click(); document.getElementById('formOverlay').classList.remove('open'); }); }
      // kaydet: belge siparişin parasında, yönetim alanları (araToplam …) €, muhasebe ₺
      await sec(pb); await p.evaluate(h => { const P = document.getElementById('fPb'); P.value = h; P.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('fKaydet').click(); }, pb); await p.waitForTimeout(250);
      await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Yine de/.test(x.textContent) && x.offsetParent); if (b) b.click(); });
      await p.waitForFunction(id => window.__ozerp.hesapla("state.faturalar.some(function(f){ return f.siparisId === '" + id + "'; })"), 'dv' + pb, { timeout: 5000 });
      tut(pb + ' siparişin kaydedilen faturası [para, belge, €, ₺]', await H("(function(){ var f = state.faturalar.filter(function(f){ return f.siparisId === 'dv" + pb + "'; }); return [f.length, f[0].paraBirimi || 'EUR', f[0].belgeTutar ? f[0].belgeTutar.genelToplam : f[0].genelToplam, f[0].araToplam, Math.round(belgeTL(f[0], 'genelToplam', 'genelToplam'))]; })()"),
        [1, pb, bf * 1200, cevir(bf * 1000, pb, 'EUR'), Math.round(cevir(bf * 1200, pb, 'TRY'))]);
    }
  } catch (e){ l.push('para birimi testi çalışamadı: ' + String(e && e.message || e).slice(0, 400)); }
  await ctx.close(); s.sunucu.close();
  return { l: l.concat(Array.from(new Set(hatalar))), n };
}
module.exports = { dovizDene };
if (require.main === module) (async () => { const { chromium } = require('playwright'); const b = await chromium.launch(), t = Date.now(), s = await dovizDene(b, '2026-12-08T10:00:00+03:00'); console.log(s.n + ' denetim, ' + s.l.length + ' hata, ' + (Date.now() - t) + ' ms\n' + s.l.join('\n')); await b.close(); process.exit(s.l.length ? 1 : 0); })();
