// r479: cihazdaki veri kopyası — yalnız "beni hatırla" ile giren yöneticide durur; program onunla açılır, güncel veri gelene kadar hiçbir şey yazılmaz.
'use strict';
const crypto = require('crypto');
const { sahteBulut, ADRES, OTURUM } = require('./bulut');
const { ornekVeri } = require('./ornek-veri');

const parola = p => ({ parolaTuz: 't' + p, parolaHash: crypto.createHash('sha256').update('t' + p + '|' + p).digest('hex'), pin: '' });
function veriKur(){
  const o = ornekVeri(), v = {}; Object.keys(o).forEach(k => { v[k] = o[k].data; });
  v['kullanicilar/k1'] = Object.assign({ ad: 'Yönetici Bir', rol: 'Yönetici' }, parola('1111'));
  v['kullanicilar/k2'] = Object.assign({ ad: 'Operatör İki', rol: 'Operatör' }, parola('2222'));
  v['kullanicilar/k3'] = Object.assign({ ad: 'Yönetici Üç', rol: 'Yönetici' }, parola('3333'));
  return v;
}

async function kopyaDene(tarayici, saat){
  const l = [], hatalar = []; let n = 0;
  const tut = (ad, bulunan, beklenen) => { n++; if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  // Her senaryo kendi tarayıcı profilinde (temiz cihaz) ve kendi bulut verisiyle
  async function cihaz(){
    const B = sahteBulut(veriKur());
    const ctx = await tarayici.newContext({ viewport: { width: 1400, height: 900 }, timezoneId: 'Europe/Istanbul', locale: 'tr-TR', serviceWorkers: 'block' });
    await B.kur(ctx);
    await ctx.addInitScript(a => { if (!localStorage.getItem('deneme')){ localStorage.setItem('deneme', '1'); localStorage.setItem(a[0], JSON.stringify(a[1])); } }, [OTURUM, B.oturumNesnesi()]);
    const C = { B, ctx, p: null };
    C.sayfa = async adres => {
      if (C.p) await C.p.close();
      const p = C.p = await ctx.newPage(); await p.clock.setFixedTime(new Date(C.saat || saat));
      p.on('pageerror', e => hatalar.push('sayfa hatası: ' + e.message));
      p.on('dialog', d => d.dismiss().catch(() => {}));
      await p.goto(ADRES + (adres || '')); return p;
    };
    C.bekle = (f, a) => C.p.waitForFunction(f, a, { timeout: 20000 }).then(() => true, async () => {
      const d = await C.p.evaluate(() => [document.getElementById('guncelNot').textContent, document.getElementById('statusBox').textContent.slice(0, 60), (document.getElementById('acilisYazi') || {}).textContent, localStorage.getItem('ozerp_kopya_v1'), Object.keys(localStorage).filter(k => /^sb-/.test(k)).length]).catch(e => String(e).slice(0, 80));
      l.push('beklenen durum gelmedi: ' + String(f).slice(0, 160) + ' · ekran: ' + JSON.stringify(d)); return false; });
    C.giris = async (id, sifre, hatirla) => {
      await C.bekle(() => document.querySelector('#userGateOverlay.open') && !document.getElementById('acilisEkrani'));
      await C.p.click('[data-gateuser="' + id + '"]'); await C.p.fill('#gatePw1', sifre);
      if (!hatirla) await C.p.uncheck('#gateHatirla');
      await C.p.click('#gateGirisBtn'); await C.bekle(() => !document.querySelector('#userGateOverlay.open'));
    };
    // cihazda ne var: işaret, kopyadaki belgeler
    C.kopya = () => kopyaBak().catch(async () => { await C.p.waitForLoadState(); return kopyaBak(); }); // sayfa tam o sırada yenileniyorsa bir kez daha
    const kopyaBak = () => C.p.evaluate(() => new Promise(coz => {
      const isaret = localStorage.getItem('ozerp_kopya_v1') || '', r = indexedDB.open('ozerp-kopya');
      r.onupgradeneeded = () => { r.transaction.abort(); }; r.onerror = () => coz({ isaret, belge: {}, n: 0 });
      r.onsuccess = () => { const t = r.result.transaction(['docs']).objectStore('docs'), a = t.getAllKeys(), v = t.getAll();
        v.onsuccess = () => { const o = {}; a.result.forEach((c, i) => { const x = JSON.parse(v.result[i]); Object.keys(x).forEach(id => { o[c + '/' + id] = x[id]; }); }); r.result.close(); coz({ isaret, belge: o, n: Object.keys(o).length }); }; };
    }));
    C.kopyaVar = () => C.bekle(() => localStorage.getItem('ozerp_kopya_v1') === 'var');
    C.kopyaYok = () => C.bekle(() => !localStorage.getItem('ozerp_kopya_v1'));
    C.kopyadan = () => C.bekle(() => !document.getElementById('guncelNot').hidden && document.querySelector('#anaIzgara .ana-k'));
    C.guncel = () => C.bekle(() => document.getElementById('guncelNot').hidden && /bağlı/.test(document.getElementById('statusBox').textContent) && document.querySelector('#anaIzgara .ana-k'));
    C.bosal = async () => { await C.p.waitForTimeout(1200); C.B.yazma.length = 0; };
    C.git = s => C.p.evaluate(s => { document.querySelector('.navbtn[data-tab="' + s + '"]').click(); }, s);
    C.metin = s => C.p.evaluate(s => document.querySelector(s).textContent, s);
    C.kapat = () => ctx.close();
    // başka cihazdaki kayıt canlı gelir
    C.canli = (col, id, data) => { B.docs[col + '/' + id] = data; return C.p.evaluate(a => { window.__canli.filter(x => x[0] === 'docs').forEach(x => x[1]({ eventType: 'UPDATE', new: { col: a[0], id: a[1], data: a[2] } })); }, [col, id, data]); };
    return C;
  }
  // Kopyası hazır yönetici cihazı
  async function yonetici(){ const C = await cihaz(); await C.sayfa(); await C.giris('k1', '1111', true); await C.kopyaVar(); await C.bosal(); return C; }

  const senaryolar = [
    async function ilkVeSonrakiAcilis(){
      const C = await cihaz(), B = C.B; await C.sayfa();
      await C.bekle(() => document.querySelector('#userGateOverlay.open')); tut('girişten önce kopya yok', (await C.kopya()).n, 0);
      await C.giris('k1', '1111', true); await C.kopyaVar(); await C.bosal(); await C.p.waitForTimeout(3500);
      let k = await C.kopya(); tut('kopyada bütün belgeler', k.n, Object.keys(B.docs).length);
      tut('başkasının parola izi kopyada yok', [k.belge['kullanicilar/k2'].parolaHash, k.belge['kullanicilar/k2'].parolaTuz, k.belge['kullanicilar/k1'].parolaTuz], ['kopyada yok', '', '']);
      // cihaz kapalıyken başka biri değiştirir: ad değişir, kayıt silinir, kayıt eklenir
      const eskiAd = B.docs['musteriler/c1'].ad; B.docs['musteriler/c1'] = Object.assign({}, B.docs['musteriler/c1'], { ad: 'Yeni Unvan' }); delete B.docs['musteriler/c4'];
      B.docs['musteriler/c9'] = { ad: 'Sonradan Eklenen', kod: 'CRI-99', cariTipi: 'Müşteri', olusturma: '2026-12-08T08:00:00.000Z' };
      delete B.docs['config/genel'].kuruTarihi; // TCMB kuru bu açılışta otomatik alınacak
      const ac = B.durdur(); await C.sayfa('#/musteriler'); await C.kopyadan();
      const adlar = () => C.p.evaluate(() => { const t = document.getElementById('panel-musteriler').textContent; return ['Müşteri A', 'Yeni Unvan', 'Müşteri D', 'Sonradan Eklenen'].map(x => t.includes(x)); });
      tut('örnek müşteri adı', eskiAd, 'Müşteri A');
      await C.bekle(() => document.getElementById('panel-musteriler').textContent.includes('Müşteri A'));
      tut('önce cihazdaki veri', await adlar(), [true, false, true, false]);
      tut('üstte güncelleniyor yazar', await C.metin('#guncelNot'), 'güncelleniyor');
      ac(); await C.guncel(); await C.bekle(() => document.getElementById('panel-musteriler').textContent.includes('Yeni Unvan'));
      tut('sonra güncel veri', await adlar(), [false, true, false, true]);
      await C.p.waitForTimeout(5500); k = await C.kopya();
      tut('kopya da güncellenir', [k.belge['musteriler/c1'].ad, 'musteriler/c4' in k.belge, 'musteriler/c9' in k.belge, k.n === Object.keys(B.docs).length], ['Yeni Unvan', false, true, true]);
      tut('bekleyen kur işi güncel veriden sonra çalışır', B.yazma.some(y => y[0] === 'merge' && y[1] === 'config/genel' && y[2].kuruTarihi === '2026-12-08'), true);
      // canlı gelen değişiklik kopyaya da yazılır
      await C.canli('musteriler', 'c2', Object.assign({}, B.docs['musteriler/c2'], { ad: 'Canlı Değişen' })); await C.p.waitForTimeout(5000); tut('canlı değişiklik kopyada', (await C.kopya()).belge['musteriler/c2'].ad, 'Canlı Değişen');
      await C.kapat();
    },
    async function eskiVeriyleYazilmaz(){
      const C = await yonetici(), B = C.B, ac = B.durdur(); await C.sayfa(); await C.kopyadan();
      const sekmeler = await C.p.evaluate(() => Array.from(new Set(Array.from(document.querySelectorAll('.navbtn[data-tab]')).map(b => b.dataset.tab))));
      for (const s of sekmeler){ await C.git(s); await C.p.waitForTimeout(60); }
      tut('bütün sayfalar gezildi', sekmeler.length > 50, true); tut('gezerken yazma yok', B.yazma, []);
      // kayıt formu açılmaz, bakılan pencere açılır, doğrudan silme geri çevrilir
      await C.git('giderler'); await C.p.waitForTimeout(150);
      await C.p.evaluate(() => { const b = Array.from(document.querySelectorAll('#panel-giderler button')).find(x => /^\+/.test(x.textContent.trim()) && x.offsetParent); b.click(); }); await C.p.waitForTimeout(150);
      tut('kayıt formu açılmaz, nedeni yazar', await C.p.evaluate(() => [document.querySelector('#formOverlay.open') !== null, document.getElementById('toast').textContent.includes('Güncel veriler geliyor')]), [false, true]);
      await C.p.click('#uyariBtn'); await C.p.waitForTimeout(100); tut('uyarı penceresi açılır', await C.p.evaluate(() => !!document.querySelector('#formOverlay.open')), true); await C.p.click('#formIptal');
      await C.git('siparisler'); await C.p.waitForTimeout(200); const once = JSON.stringify(B.docs);
      await C.p.evaluate(() => { const s = document.querySelector('#panel-siparisler [data-siparisdurum]'); if (s){ s.selectedIndex = (s.selectedIndex + 1) % s.options.length; s.dispatchEvent(new Event('change', { bubbles: true })); } }); await C.p.waitForTimeout(300);
      tut('listeden değişiklik geri çevrilir', [B.yazma, JSON.stringify(B.docs) === once], [[], true]);
      ac(); await C.guncel(); await C.p.waitForTimeout(300);
      await C.git('giderler'); await C.p.waitForTimeout(150);
      await C.p.evaluate(() => { const b = Array.from(document.querySelectorAll('#panel-giderler button')).find(x => /^\+/.test(x.textContent.trim()) && x.offsetParent); b.click(); }); await C.p.waitForTimeout(150);
      tut('güncel veriyle form açılır', await C.p.evaluate(() => !!document.querySelector('#formOverlay.open')), true);
      await C.kapat();
    },
    async function baglantiYok(){
      const C = await yonetici(), B = C.B; B.kapali = true; await C.sayfa();
      await C.bekle(() => document.querySelector('#guncelNot.kopuk') && document.querySelector('#anaIzgara .ana-k'));
      tut('bağlantı yokken son veriler ve saati', await C.metin('#guncelNot .gn-yazi'), 'Bağlantı yok · 08.12 10:00');
      tut('kopya duruyor', (await C.kopya()).isaret, 'var');
      B.docs['musteriler/c1'] = Object.assign({}, B.docs['musteriler/c1'], { ad: 'Yeni Unvan' }); B.kapali = false; await C.p.click('#guncelDene'); await C.guncel();
      await C.git('musteriler'); await C.bekle(() => document.getElementById('panel-musteriler').textContent.includes('Yeni Unvan')); tut('bağlantı gelince yazma açılır', await C.p.evaluate(() => /bağlı/.test(document.getElementById('statusBox').textContent)), true);
      await C.kapat();
    },
    async function yetkiVeParola(){
      // rol değişmiş
      let C = await yonetici(); C.B.docs['kullanicilar/k1'] = Object.assign({}, C.B.docs['kullanicilar/k1'], { rol: 'Operatör' });
      await C.sayfa(); await C.guncel().catch(() => {}); await C.kopyaYok(); tut('rol değişince kopya silinir', (await C.kopya()).n, 0);
      tut('yeni rolün menüsü gelir', await C.p.evaluate(() => { const b = document.querySelector('.navbtn[data-tab="faturalar"]'); return !b || !b.offsetParent; }), true);
      await C.sayfa(); await C.bekle(() => /bağlı/.test(document.getElementById('statusBox').textContent)); await C.p.waitForTimeout(3600); tut('yönetici olmayanda kopya tutulmaz', await C.kopya(), { isaret: '', belge: {}, n: 0 }); await C.kapat();
      // program açıkken rol değişir
      C = await yonetici(); await C.canli('kullanicilar', 'k1', Object.assign({}, C.B.docs['kullanicilar/k1'], { rol: 'Planlama' })); await C.kopyaYok(); await C.p.waitForTimeout(300); tut('açıkken rol değişince silinir', (await C.kopya()).n, 0); await C.kapat();
      // parola başka cihazdan değişmiş
      C = await yonetici(); C.B.docs['kullanicilar/k1'] = Object.assign({}, C.B.docs['kullanicilar/k1'], parola('9999'));
      await C.sayfa(); await C.bekle(() => document.querySelector('#userGateOverlay.open')); await C.kopyaYok(); tut('parola değişince silinir ve giriş sorulur', (await C.kopya()).n, 0); await C.kapat();
      // kullanıcı silinmiş
      C = await yonetici(); delete C.B.docs['kullanicilar/k1']; await C.sayfa(); await C.bekle(() => document.querySelector('#userGateOverlay.open')); await C.kopyaYok(); tut('kullanıcı silinince silinir', (await C.kopya()).n, 0); await C.kapat();
    },
    async function cikis(){
      let C = await yonetici(); await C.p.evaluate(() => document.querySelector('#activeUserBox button').click()); await C.bekle(() => document.querySelector('#userGateOverlay.open')); await C.kopyaYok();
      tut('çıkışta silinir', (await C.kopya()).n, 0); await C.giris('k2', '2222', true); await C.p.waitForTimeout(3600); tut('operatör girince tutulmaz', (await C.kopya()).n, 0); await C.kapat();
      // kopya ekrandayken çıkış
      C = await yonetici(); const ac = C.B.durdur(); await C.sayfa(); await C.kopyadan(); await C.p.evaluate(() => document.querySelector('#activeUserBox button').click()); await C.kopyaYok(); ac();
      await C.bekle(() => document.querySelector('#userGateOverlay.open')); tut('kopya ekrandayken çıkış', (await C.kopya()).n, 0); await C.kapat();
      // e-posta hesabı kapatılmış
      C = await yonetici(); C.B.oturum = false; await C.p.evaluate(a => localStorage.setItem(a[0], JSON.stringify(a[1])), [OTURUM, C.B.oturumNesnesi()]); await C.sayfa(); await C.bekle(() => document.querySelector('#girisOverlay.open')); tut('hesap oturumu kapanınca silinir', (await C.kopya()).n, 0); await C.kapat();
      // verileri görme izni kalkmış
      C = await yonetici(); C.B.docs = {}; await C.sayfa(); await C.kopyaYok(); tut('veri izni kalkınca silinir', (await C.kopya()).n, 0); await C.kapat();
    },
    async function arada(){
      // güncel veri inerken başka cihazdan kayıt gelir: inen (daha eski) veri onu ezmez
      const C = await yonetici(), B = C.B; B.docs['musteriler/c3'] = Object.assign({}, B.docs['musteriler/c3'], { ad: 'Kapalıyken' });
      const eski = B.docs['musteriler/c2'], ac = B.durdur(); await C.sayfa('#/musteriler'); await C.kopyadan(); await C.bekle(() => (window.__canli || []).length);
      await C.canli('musteriler', 'c2', Object.assign({}, eski, { ad: 'Tam O Sırada' })); B.docs['musteriler/c2'] = eski;
      await C.git('tanimlar'); await C.p.waitForTimeout(200); await C.p.evaluate(() => { const i = document.querySelector('#kapTablo input[type=number], #panel-tanimlar input[type=number]'); i.value = '3'; i.dispatchEvent(new Event('input', { bubbles: true })); });
      ac(); await C.guncel(); await C.p.waitForTimeout(400); await C.git('musteriler'); await C.p.waitForTimeout(300);
      tut('arada gelen kayıt korunur', await C.p.evaluate(() => { const t = document.getElementById('panel-musteriler').textContent; return ['Tam O Sırada', 'Kapalıyken'].map(x => t.includes(x)); }), [true, true]);
      await C.kapat();
    },
    async function yeniSurumBildirimi(){
      // r480: yeni sürüm önce cihaza iner, sonra haber verilir
      const C = await cihaz(), B = C.B, bak = () => C.p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }), yazi = () => C.p.evaluate(() => document.getElementById('toast').textContent.includes('Yeni sürüm yayınlandı'));
      await C.sayfa(); await C.bekle(() => document.querySelector('#userGateOverlay.open')); let ac; const kapi = new Promise(r => { ac = r; }); let istek = 0;
      B.dosya['surum.json'] = r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"surum":9999}' });
      B.dosya['index.html'] = async r => { istek++; await kapi; await r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<div id="surumYazi" title="x">sürüm: 2026-12-25-r9999</div>' }).catch(() => {}); };
      await bak(); await C.p.waitForTimeout(600); tut('program inerken haber verilmez', [istek, await yazi()], [1, false]);
      ac(); await C.bekle(() => document.getElementById('toast').textContent.includes('Yeni sürüm yayınlandı (r9999')); tut('inince haber verilir', await yazi(), true); await C.kapat();
    },
    async function tutulmayanCihazlar(){
      let C = await cihaz(); await C.sayfa(); await C.giris('k1', '1111', false); await C.p.waitForTimeout(3800); tut('hatırla işaretli değilse tutulmaz', (await C.kopya()).n, 0); await C.kapat();
      C = await yonetici(); await C.git('operator'); await C.p.waitForTimeout(150); await C.p.evaluate(() => document.getElementById('atolyeAcBtn').click()); await C.kopyaYok(); tut('atölye modunda tutulmaz', (await C.kopya()).n, 0); await C.kapat();
      C = await yonetici(); C.saat = '2026-12-16T10:00:00+03:00'; const ac = C.B.durdur(); await C.sayfa(); await C.p.waitForTimeout(1200);
      tut('7 günden eski kopya kullanılmaz', await C.p.evaluate(() => [!!document.getElementById('acilisEkrani'), document.getElementById('guncelNot').hidden]), [true, true]); ac(); await C.kapat();
    }
  ];
  await Promise.all([0, 1, 2].map(async i => { for (let s = i; s < senaryolar.length; s += 3){ try { await senaryolar[s](); } catch (e){ l.push(senaryolar[s].name + ' çalışamadı: ' + (e && e.message || e)); } } }));
  return { l: l.concat(Array.from(new Set(hatalar))), n };
}
module.exports = { kopyaDene, veriKur, parola };
if (require.main === module) (async () => { const { chromium } = require('playwright'); const b = await chromium.launch(), t = Date.now(); const s = await kopyaDene(b, '2026-12-08T10:00:00+03:00'); console.log(s.n + ' denetim, ' + s.l.length + ' hata, ' + (Date.now() - t) + ' ms\n' + s.l.join('\n')); await b.close(); process.exit(s.l.length ? 1 : 0); })();
