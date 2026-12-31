// r501: kimin hangi Supabase hesabıyla girdiği kendi kaydına yazılır ve Kullanıcılar'da görünür; "çıkış" yalnız o cihazın oturumunu kapatır.
'use strict';
const { ADRES } = require('./bulut');
const { ciftCihaz } = require('./ikicihaz');

async function hesapDene(tarayici, saat){
  const { kur, tut, kos } = ciftCihaz(tarayici, saat);
  const Y1 = ['k1', '1111', 'Patron@Example.com'], OP = ['k2', '2222', 'atolye@example.com'], Y3 = ['k3', '3333', 'atolye@example.com'];
  const bekle = async f => { for (let i = 0; i < 100 && !f(); i++) await new Promise(r => setTimeout(r, 100)); return !!f(); };
  const not = c => c.p.evaluate(() => Array.from(document.querySelectorAll('#hesapNotu li')).map(x => x.textContent));
  const satir = (c, id) => c.p.evaluate(id => document.querySelector('[data-kuduz="' + id + '"]').closest('.recordrow').querySelector('.rsub').textContent, id);

  return kos([
    async function hesapYazilir(){
      const S = await kur([Y1, OP]), [a, b] = S.C, B = S.B, s = await a.yap('programSurumu()'), h = id => B.docs['kullanicilar/' + id].hesaplar;
      await bekle(() => h('k1') && h('k2'));
      tut('herkesin hesabı kendi kaydında (küçük harfle)', [h('k1'), h('k2'), h('k3')], [{ 'patron@example.com': { g: '2026-12-08', s } }, { 'atolye@example.com': { g: '2026-12-08', s } }, undefined]);
      tut('kaydın geri kalanı aynı', [B.docs['kullanicilar/k2'].ad, B.docs['kullanicilar/k2'].rol, !!B.docs['kullanicilar/k2'].parolaHash], ['Operatör İki', 'Operatör', true]);
      tut('işlem geçmişine yazılmaz', S.satirlar('islemGecmisi').filter(x => x.koleksiyon === 'kullanicilar').length, 0);
      await a.yap("gitSekme('kullanicilar')"); await a.bekle(() => /atolye@/.test(document.querySelector('#kullaniciListe').textContent));
      tut('listede hesap yazar', [await satir(a, 'k1'), await satir(a, 'k3')], ['parolalı · patron@example.com (08.12.2026)', 'parolalı · hesabı henüz görülmedi']);
      tut('hesabı görülmeyen kişi söylenir', (await not(a)).map(x => x.slice(0, 41)), ['Hesabı henüz görülmedi: Yönetici Üç. Kend']);
      // Aynı gün yeniden açılışta tekrar yazılmaz; bir haftadan eski kayıt yenilenir, üç aydır kullanılmayan hesap düşer
      B.yazma.length = 0; await b.yap('hesapKaydet()'); await b.yap("_hesapYazilan = ''"); await b.yap('hesapKaydet()'); await b.p.waitForTimeout(300);
      tut('aynı hafta yeniden yazılmaz', B.yazma.length, 0);
      B.docs['kullanicilar/k2'] = Object.assign({}, B.docs['kullanicilar/k2'], { hesaplar: { 'atolye@example.com': { g: '2026-11-30', s }, 'yeni@example.com': { g: '2026-12-01', s }, 'eski@example.com': { g: '2026-08-01', s: 480 } } });
      B.yayin('UPDATE', 'kullanicilar/k2', B.docs['kullanicilar/k2']); await b.bekle(() => /./.test(window.__ozerp.hesapla("(state.kullanicilar.find(function(k){ return k.id === 'k2'; }).hesaplar['eski@example.com'] || {}).g || ''")));
      await b.yap("_hesapYazilan = ''"); await b.yap('hesapKaydet()'); await bekle(() => !h('k2')['eski@example.com']);
      tut('eski kayıt yenilenir, kullanılmayan hesap düşer', h('k2'), { 'atolye@example.com': { g: '2026-12-08', s }, 'yeni@example.com': { g: '2026-12-01', s } });
      await S.kapat();
    },
    async function ortakHesap(){
      const S = await kur([Y1, OP, Y3]), [a] = S.C, B = S.B;
      await bekle(() => ['k1', 'k2', 'k3'].every(k => B.docs['kullanicilar/' + k].hesaplar));
      await a.yap("gitSekme('kullanicilar')"); await a.bekle(() => document.querySelectorAll('#hesapNotu li').length === 1 && /farklı/.test(document.querySelector('#hesapNotu').textContent));
      tut('farklı rollerin ortak hesabı söylenir', (await not(a))[0].split('. ')[0], 'atolye@example.com hesabını farklı rollerden kişiler kullanıyor: Operatör İki (Operatör), Yönetici Üç (Yönetici)');
      const k3 = Object.assign({}, B.docs['kullanicilar/k3']); delete k3.rol; k3.hesaplar = { 'uc@example.com': { g: '2026-12-08', s: 500 } };
      B.docs['kullanicilar/k3'] = k3; B.yayin('UPDATE', 'kullanicilar/k3', k3); await a.bekle(() => /Rolü seçilmemiş/.test(document.querySelector('#hesapNotu').textContent));
      tut('rolü yazılmamış kullanıcı söylenir', (await not(a)).map(x => x.split('.')[0]), ['Rolü seçilmemiş, Yönetici sayılıyor: Yönetici Üç']);
      k3.rol = 'Yönetici'; B.yayin('UPDATE', 'kullanicilar/k3', k3); await a.bekle(() => /belli/.test(document.querySelector('#hesapNotu').textContent));
      tut('hepsi tamamsa söyler', await not(a), ['Herkesin hangi hesapla girdiği belli, ortak kullanılan hesap yok.']);
      await S.kapat();
    },
    async function cikisYalnizBuCihaz(){
      // Aynı hesap iki cihazda açık: birinde çıkış yapılınca öteki yeniden açıldığında e-posta girişi istememeli
      const S = await kur([Y1, OP]), [a, b] = S.C, B = S.B;
      await a.p.evaluate(() => document.getElementById('cikisBtn').click()); await bekle(() => B.cikis);
      tut('yalnız bu cihazın oturumu kapanır', [B.cikis, B.oturum], ['local', true]);
      const p = await b.p.context().newPage(); await p.goto(ADRES); await p.waitForFunction(() => document.querySelector('#userGateOverlay.open') || document.querySelector('#girisOverlay.open'));
      tut('öteki cihaz e-posta girişi istemez', await p.evaluate(() => !!document.querySelector('#girisOverlay.open')), false);
      await S.kapat();
    }
  ]);
}
module.exports = { hesapDene };
if (require.main === module) (async () => { // tek başına: node test/hesap.js · SENARYO=ortakHesap ile tek senaryo
  const { chromium } = require('playwright'), t = await chromium.launch(), r = await hesapDene(t, '2026-12-08T14:30:00+03:00');
  await t.close(); console.log((r.l.length ? '✗ ' : '✓ ') + r.n + ' denetim' + (r.l.length ? '\n  ' + r.l.join('\n  ') : ', hepsi tamam')); process.exit(r.l.length ? 1 : 0);
})();
