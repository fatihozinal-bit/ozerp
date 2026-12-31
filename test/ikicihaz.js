// r498: iki cihaz aynı anda yazınca kayıt kaybolmaz (stok, lot, puantaj, işlem geçmişi) ve canlı bağlantı kesilip gelince kaçan değişiklikler alınır.
'use strict';
const fs = require('fs');
const path = require('path');
const { sahteBulut, ADRES, OTURUM } = require('./bulut');
const { veriKur } = require('./kopya');

// İç işlevler (stokHareketi, kovaEkle…) testten çağrılabilsin diye sayfaya yalnız burada bir kanca eklenir
const KANCA = 'function testKancasiKur(){';
const sayfa = () => fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8').replace(KANCA, 'window.__ozerp = { hesapla: function(x){ return eval(x); } };\n  ' + KANCA);

// Aynı buluta bağlı birkaç cihazla senaryo koşturmak için ortak kısım (numara.js de kullanır)
function ciftCihaz(tarayici, saat){
  const l = [], hatalar = [], html = sayfa(); let n = 0;
  const tut = (ad, bulunan, beklenen) => { n++; if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  // Aynı buluta bağlı cihazlar; her yazma, canlısı açık olan bütün cihazlara bildirilir
  async function kur(kisiler, ayar){
    const B = Object.assign(sahteBulut(veriKur()), ayar), cihazlar = [];
    B.dosya['index.html'] = r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    B.yayin = (tur, y, d) => { const i = y.lastIndexOf('/'), k = { col: y.slice(0, i), id: y.slice(i + 1) }, o = tur === 'DELETE' ? { eventType: tur, old: k } : { eventType: tur, new: Object.assign({ data: JSON.parse(JSON.stringify(d)) }, k) };
      cihazlar.forEach(C => { if (C.canli) C.p.evaluate(o => { (window.__canli || []).forEach(x => { if (x[0] === 'docs') x[1](o); }); }, o).catch(() => {}); }); };
    await Promise.all(kisiler.map(async (k, i) => {
      const ctx = await tarayici.newContext({ viewport: { width: 1300, height: 900 }, timezoneId: 'Europe/Istanbul', locale: 'tr-TR', serviceWorkers: 'block' }); await B.kur(ctx);
      await ctx.addInitScript(a => { localStorage.setItem(a[0], JSON.stringify(a[1])); }, [OTURUM, Object.assign(B.oturumNesnesi(), k[2] && { user: Object.assign({}, B.kullanici, { email: k[2] }) })]); // k: [kişi, parola, giriş hesabı]
      const p = await ctx.newPage(), C = cihazlar[i] = { p, canli: true }; await p.clock.setFixedTime(new Date(saat));
      p.on('pageerror', e => hatalar.push('sayfa hatası: ' + e.message)); p.on('dialog', d => d.dismiss().catch(() => {}));
      C.yap = x => p.evaluate(x => window.__ozerp.hesapla(x), x);
      C.bekle = (f, a) => p.waitForFunction(f, a, { timeout: 30000 }).then(() => true, e => { l.push('beklenen durum gelmedi: ' + String(f).slice(0, 140) + ' (' + String(e && e.message || e).split('\n')[0] + ')'); return false; });
      C.durum = x => p.evaluate(x => window.__durum(x), x);
      await p.goto(ADRES); await C.bekle(() => document.querySelector('#userGateOverlay.open') && !document.getElementById('acilisEkrani'));
      await p.click('[data-gateuser="' + k[0] + '"]'); await p.fill('#gatePw1', k[1]); await p.uncheck('#gateHatirla'); await p.click('#gateGirisBtn');
      await C.bekle(() => !document.querySelector('#userGateOverlay.open') && window.__ozerp.hesapla('state.stok.length') > 0);
    }));
    await cihazlar[0].p.waitForTimeout(800); B.yazma.length = 0;
    const satirlar = col => Object.keys(B.docs).filter(k => k.startsWith(col + '/')).reduce((t, k) => t.concat(Object.values(B.docs[k].kayitlar || {})), []);
    return { B, C: cihazlar, satirlar, kapat: () => Promise.all(cihazlar.map(c => c.p.context().close())) };
  }
  async function kos(senaryolar){
    const sec = process.env.SENARYO; await Promise.all(senaryolar.filter(s => !sec || s.name === sec).map(async s => { try { await s(); } catch (e){ l.push(s.name + ' çalışamadı: ' + (e && e.message || e)); } }));
    return { l: l.concat(Array.from(new Set(hatalar))), n };
  }
  return { kur, tut, kos };
}

async function ikiCihazDene(tarayici, saat){
  const { kur, tut, kos } = ciftCihaz(tarayici, saat);
  const Y1 = ['k1', '1111'], Y3 = ['k3', '3333'], OP = ['k2', '2222'];
  const hareket = (m, ac, ek) => "stokHareketi(Object.assign({ stokId: 's1', miktar: " + m + ", tur: 'Düzeltme', aciklama: '" + ac + "' }, " + JSON.stringify(ek || {}) + ')).then(function(r){ return !!r; })';

  const senaryolar = [
    async function kacanBildirim(){
      // İkinci cihaz birincinin yazdığını görmemişken yazar (eski hâli bütün belgeyi ezerdi)
      const S = await kur([Y1, Y3]), [a, b] = S.C, B = S.B, m0 = B.docs['stok/s1'].miktar, h0 = S.satirlar('stokHareketleri').length; b.canli = false;
      await a.yap(hareket(100, 'DENEME A')); await a.yap("kovaEkle('puantaj', { personelId: 'p1', tarih: '2026-12-08', not_: 'DENEME A' })");
      tut('ikinci cihaz birincinin yazdığını görmedi', await b.yap("stokKart('s1').miktar"), m0);
      await b.yap(hareket(50, 'DENEME B')); await b.yap("kovaEkle('puantaj', { personelId: 'p2', tarih: '2026-12-08', not_: 'DENEME B' })");
      const d = S.satirlar('stokHareketleri').filter(x => /^DENEME/.test(x.aciklama)).sort((x, y) => x.aciklama < y.aciklama ? -1 : 1);
      tut('iki hareket de karta işlenir', [B.docs['stok/s1'].miktar, Object.values(B.docs['stok/s1'].depoMiktar).reduce((x, y) => x + y, 0)], [m0 + 150, m0 + 150]);
      tut('iki hareket satırı da durur', [S.satirlar('stokHareketleri').length - h0, d.map(x => x.miktar)], [2, [100, 50]]);
      tut('satırdaki bakiye gerçek bakiyedir', d.map(x => x.bakiyeSonrasi), [m0 + 100, m0 + 150]);
      tut('iki puantaj satırı da durur', S.satirlar('puantaj').filter(x => /^DENEME/.test(x.not_ || '')).length, 2);
      tut('ikinci cihazın ekranı doğru miktarı gösterir', await b.yap("[stokKart('s1').miktar, state.puantaj.filter(function(x){ return /^DENEME/.test(x.not_ || ''); }).length]"), [m0 + 150, 2]);
      await a.yap("db.collection('musteriler').doc('c1').update({ not_: 'A' })"); await a.p.waitForTimeout(500); await b.yap("db.collection('musteriler').doc('c2').update({ not_: 'B' })");
      const gec = () => ['Yönetici Bir', 'Yönetici Üç'].map(k => S.satirlar('islemGecmisi').some(x => x.kullanici === k && x.koleksiyon === 'musteriler')); // geçmiş kayıttan biraz sonra yazılır
      for (let i = 0; i < 100 && gec().includes(false); i++) await b.p.waitForTimeout(100); tut('işlem geçmişinde iki kullanıcı da var', gec(), [true, true]);
      tut('yazma izi ekranlara sızmaz', await b.yap("[stokKart('s1'), state.puantaj[0]].some(function(x){ return '_s' in x || '_sg' in x; })"), false);
      await S.kapat();
    },
    async function ayniAnda(){
      const S = await kur([Y1, OP]), [a, b] = S.C, B = S.B, m0 = B.docs['stok/s1'].miktar;
      B.docs['lotlar/ltest'] = { lotNo: 'LOT-T', stokId: 's1', kalan: 100, olusturma: '2026-12-01T00:00:00.000Z' }; B.yayin('UPDATE', 'lotlar/ltest', B.docs['lotlar/ltest']); await a.p.waitForTimeout(200);
      const cok = (ad, m) => 'Promise.all([1,2,3,4,5,6].map(function(i){ return ' + hareket(m, ad, { lotId: 'ltest' }) + '; }))';
      const r = await Promise.all([a.yap(cok('DENEME A', 7)), b.yap(cok('DENEME B', -3))]);
      tut('12 hareketin hepsi yazıldı', r.flat().filter(Boolean).length, 12);
      tut('miktar ve lot kalanı toplamı tutar', [B.docs['stok/s1'].miktar, B.docs['lotlar/ltest'].kalan, S.satirlar('stokHareketleri').filter(x => /^DENEME/.test(x.aciklama)).length], [m0 + 24, 124, 12]);
      await a.p.waitForTimeout(300); tut('iki ekran da aynı miktarı gösterir', [await a.yap("stokKart('s1').miktar"), await b.yap("stokKart('s1').miktar")], [m0 + 24, m0 + 24]);
      // Yeni ayın ilk kaydı iki cihazda birden: tek belgede buluşurlar
      await Promise.all([a, b].map((c, i) => c.yap("kovaEkle('puantaj', { personelId: 'p" + (i + 1) + "', tarih: '2027-01-02' }, '2027-01-02')")));
      tut('yeni ayın belgesinde iki satır', Object.keys(B.docs).filter(k => k.startsWith('puantaj/2027-01')).map(k => Object.keys(B.docs[k].kayitlar).length), [2]);
      // Biri satırı düzeltirken öteki başka satırı siler
      for (const c of [a, b]) await c.bekle(() => window.__ozerp.hesapla("state.puantaj.filter(function(x){ return x.tarih === '2027-01-02'; }).length") === 2); // iki satır da iki ekrana ulaşsın
      const id = await a.yap("state.puantaj.filter(function(x){ return x.tarih === '2027-01-02'; }).map(function(x){ return x.id; }).sort()"); [a, b].forEach(c => { c.canli = false; });
      await Promise.all([a.yap("kovaGuncelle('puantaj', '" + id[0] + "', { giris: '08:15' })"), a.yap("kovaSil('puantaj', '" + id[1] + "')"), b.yap("kovaGuncelle('puantaj', '" + id[0] + "', { cikis: '18:00' })")]);
      const s = S.satirlar('puantaj').filter(x => x.tarih === '2027-01-02'); tut('düzeltmelerin ikisi de kalır, silinen geri gelmez', s.map(x => [x.giris, x.cikis]), [['08:15', '18:00']]);
      await S.kapat();
    },
    async function agSorunlari(){
      const S = await kur([Y1]), a = S.C[0], B = S.B, m0 = B.docs['stok/s1'].miktar; let kes = 1; a.canli = false;
      // Yazma sunucuya ulaştı ama yanıt yolda kayboldu: ikinci kez işlenmez
      B.sonra = (m, y) => !(m === 'PATCH' && y === 'stok/s1' && kes-- > 0);
      tut('yanıtı kaybolan yazma başarılı sayılır', await a.yap(hareket(10, 'DENEME YANIT')), true);
      tut('ve bir kez işlenir', [B.docs['stok/s1'].miktar, await a.yap("stokKart('s1').miktar")], [m0 + 10, m0 + 10]); B.sonra = null;
      // Bağlantı yok: hata yazar, ekran sunucudaki hâline döner; geçmiş satırı bağlantı gelince gider
      B.kapali = true; await a.yap("kovaEkle('islemGecmisi', { kullanici: 'Yönetici Bir', koleksiyon: 'deneme', islem: 'Bağlantısız' }).catch(function(){})");
      tut('bağlantı yokken hareket yazılmaz', await a.yap(hareket(5, 'DENEME KOPUK')), false); await a.p.waitForTimeout(1500);
      tut('ekranda da kalmaz', [await a.yap("stokKart('s1').miktar"), await a.yap("state.stokHareketleri.filter(function(x){ return x.aciklama === 'DENEME KOPUK'; }).length"), await a.p.evaluate(() => /yazılamadı/.test(document.getElementById('toast').textContent))], [m0 + 10, 0, true]);
      B.kapali = false; tut('bağlantı gelince yazılır', [await a.yap(hareket(5, 'DENEME SONRA')), B.docs['stok/s1'].miktar], [true, m0 + 15]);
      await a.yap("kovaEkle('islemGecmisi', { kullanici: 'Yönetici Bir', koleksiyon: 'deneme', islem: 'Bağlantı geldi' })");
      tut('bağlantısızken tutulan geçmiş satırı da gider', S.satirlar('islemGecmisi').filter(x => x.koleksiyon === 'deneme').map(x => x.islem).sort(), ['Bağlantı geldi', 'Bağlantısız']);
      // Sunucu yazmayı reddederse (yetki) sonsuza kadar denenmez
      B.once = (m, u, q) => { if (m === 'PATCH' && u.searchParams.get('id') === 'eq.s1') B.docs['stok/s1'] = Object.assign({}, B.docs['stok/s1'], { _s: 'x' + (B.sayac = (B.sayac || 0) + 1) }); };
      const t = Date.now(); tut('sürekli çakışan yazma bırakılır', [await a.yap(hareket(5, 'DENEME RET')), Date.now() - t < 15000, B.docs['stok/s1'].miktar], [false, true, m0 + 15]); B.once = null;
      await S.kapat();
    },
    async function kesilipGelen(){
      for (const xmin of [true, false]){
        const S = await kur([Y1], { xmin }), a = S.C[0], B = S.B, ek = xmin ? ' (satır sürümüyle)' : ' (bütün veriyle)'; await a.p.waitForTimeout(500);
        const bak = () => a.yap("[['c1', 'c4', 'c9'].map(function(i){ var m = state.musteriler.find(function(x){ return x.id === i; }); return m ? m.ad : null; }), stokKart('s1').miktar]"), once = await bak(), m0 = B.docs['stok/s1'].miktar;
        a.canli = false; await a.durum('CHANNEL_ERROR');
        B.docs['musteriler/c1'] = Object.assign({}, B.docs['musteriler/c1'], { ad: 'Kopukken Değişen' }); delete B.docs['musteriler/c4']; B.docs['musteriler/c9'] = { ad: 'Kopukken Eklenen', cariTipi: 'Müşteri', olusturma: '2026-12-08T08:00:00.000Z' };
        B.docs['stok/s1'] = Object.assign({}, B.docs['stok/s1'], { miktar: m0 + 40 }); await a.p.waitForTimeout(300);
        tut('kopukken ekran eski' + ek, await bak(), once); B.belge = 0;
        if (!xmin) await a.p.clock.setFixedTime(new Date(new Date(saat).getTime() + 600000));
        a.canli = true; await a.durum('SUBSCRIBED'); // silinen kayıt sunucudan bir daha sorulup öyle kalkar: ekleneni de silineni de bekle
        await a.bekle(() => window.__ozerp.hesapla("state.musteriler.some(function(x){ return x.id === 'c9'; }) && !state.musteriler.some(function(x){ return x.id === 'c4'; })")); await a.p.waitForTimeout(200);
        tut('bağlantı gelince kaçan değişiklikler gelir' + ek, await bak(), [['Kopukken Değişen', null, 'Kopukken Eklenen'], m0 + 40]);
        tut('indirilen belge' + ek, xmin ? B.belge < 12 : B.belge >= Object.keys(B.docs).length, true);
        await S.kapat();
      }
    },
    async function uykudanUyanma(){
      const S = await kur([Y1]), a = S.C[0], B = S.B; await a.p.waitForTimeout(3500); a.canli = false;
      await a.p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      B.docs['musteriler/c1'] = Object.assign({}, B.docs['musteriler/c1'], { ad: 'Uyurken Değişen' }); await a.p.clock.setFixedTime(new Date(new Date(saat).getTime() + 3600000));
      const eski = await a.p.evaluate(() => window.__kanallar[0] && (window.__eskiKanal = window.__kanallar[0]) && true);
      await a.p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      await a.bekle(() => window.__ozerp.hesapla("state.musteriler.find(function(x){ return x.id === 'c1'; }).ad") === 'Uyurken Değişen');
      tut('uyanınca canlı bağlantı yenilenir', [eski, await a.p.evaluate(() => [window.__kanallar.length, window.__kanallar[0] !== window.__eskiKanal, window.__canli.length])], [true, [1, true, 1]]);
      await S.kapat();
    }
  ];
  return kos(senaryolar);
}
module.exports = { ikiCihazDene, ciftCihaz };
if (require.main === module) (async () => { const { chromium } = require('playwright'); const b = await chromium.launch(), t = Date.now(); const s = await ikiCihazDene(b, '2026-12-08T10:00:00+03:00'); console.log(s.n + ' denetim, ' + s.l.length + ' hata, ' + (Date.now() - t) + ' ms\n' + s.l.join('\n')); await b.close(); process.exit(s.l.length ? 1 : 0); })();
