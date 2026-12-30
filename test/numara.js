// r499: belge numarası kayıt anında sunucuda ayrılır; iki cihaz (ya da aynı anda açılan iki kayıt) aynı numarayı alamaz.
'use strict';
const { ciftCihaz } = require('./ikicihaz');

async function numaraDene(tarayici, saat){
  const { kur, tut, kos } = ciftCihaz(tarayici, saat), Y1 = ['k1', '1111'], Y3 = ['k3', '3333'], OP = ['k2', '2222'];
  const kalem = "[{ stokId: 's1', ad: 'Deneme', miktar: 5, birim: 'adet', birimFiyat: 10 }]";
  const siparis = ac => "yeniSiparisKaydet({ musteriId: 'c1', tarih: todayISO(), toplam: 50, paraBirimi: 'EUR', not_: '" + ac + "', kalemler: " + kalem + ' })';
  const kayit = (tur, col, alan, ac) => "kodluKaydet('" + tur + "', function(kod){ var v = { not_: '" + ac + "', tarih: todayISO() }; v." + alan + " = kod; return kayitEkle('" + col + "', v); }).then(function(k){ return k.kod; }, function(e){ return 'HATA ' + (e && e.message); })";
  const nolar = (B, col, alan, suz) => Object.keys(B.docs).filter(k => k.startsWith(col + '/')).map(k => B.docs[k]).filter(suz || (d => /^DENEME/.test(d.not_ || ''))).map(d => d[alan]).sort();
  const cfg = B => B.docs['config/genel'], no = (on, i) => on + '-26-' + String(i).padStart(4, '0');
  const bas = c => c.yap("document.getElementById('formKaydet').click()"); // bildirim balonu düğmenin üstüne gelebiliyor: fareyle beklemesin
  const bekle = async (B, f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise(r => setTimeout(r, 100)); return !!f(); };

  return kos([
    async function ayniAndaKayit(){
      // Canlı bildirim kapalı: iki cihaz da ötekinin kaydını görmüyor (aynı anda kaydedince de böyledir)
      const S = await kur([Y1, OP]), [a, b] = S.C, B = S.B; a.canli = b.canli = false;
      await Promise.all([a.yap(siparis('DENEME A')), b.yap(siparis('DENEME B'))]);
      await bekle(B, () => nolar(B, 'siparisler', 'siparisNo').length === 2);
      tut('iki cihazın siparişi ayrı numara alır', nolar(B, 'siparisler', 'siparisNo'), [no('SIP', 1), no('SIP', 2)]);
      const T = [['fatura', 'faturalar', 'faturaNo', 'FTR'], ['teklif', 'teklifler', 'teklifNo', 'TKL'], ['irsaliye', 'sevkiyatlar', 'irsaliyeNo', 'IRS'], ['isemri', 'isemirleri', 'isEmriNo', 'IS'], ['muhfis', 'muhasebeFisleri', 'no', 'MF'], ['lot', 'lotlar', 'lotNo', 'LOT'], ['sas', 'satinalmaSiparisleri', 'no', 'SAS'], ['alf', 'alisFaturalari', 'no', 'ALF']];
      for (const t of T){
        const r = await Promise.all([a, b, a, b, b, a].map((c, i) => c.yap(kayit(t[0], t[1], t[2], 'DENEME ' + i))));
        tut(t[0] + ': altı kayıt altı ayrı numara', [r.slice().sort(), nolar(B, t[1], t[2])], [[1, 2, 3, 4, 5, 6].map(i => no(t[3], i)), [1, 2, 3, 4, 5, 6].map(i => no(t[3], i))]);
      }
      // Ayar belgesindeki sayaç geride kalsa da (son yazan küçük numarayı yazmış olabilir) sıra yedinciden sürer
      B.docs['config/genel'] = Object.assign({}, cfg(B), { faturaSayac: 2 }); B.yayin('UPDATE', 'config/genel', cfg(B)); a.canli = true;
      tut('sıra yedinciden sürer', [await a.yap(kayit('fatura', 'faturalar', 'faturaNo', 'DENEME 7')), await b.yap(kayit('lot', 'lotlar', 'lotNo', 'DENEME 7'))], [no('FTR', 7), no('LOT', 7)]);
      // Toplu numara (satınalma talepleri) ile tek tek kayıt karışmaz
      const top = c => c.yap("kodluKaydet('sat', function(ilk, k){ return Promise.all(k.kodlar.map(function(x){ return kayitEkle('satinalmaTalepleri', { no: x, not_: 'DENEME' }); })); }, { adet: 4 }).then(function(k){ return k.kodlar; })");
      const g = await Promise.all([top(a), top(b), a.yap(kayit('sat', 'satinalmaTalepleri', 'no', 'DENEME'))]);
      tut('toplu ve tek kayıt: dokuz ayrı numara', [new Set(g.flat()).size, nolar(B, 'satinalmaTalepleri', 'no')], [9, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => no('STL', i))]);
      await S.kapat();
    },
    async function ayniMalKabul(){
      // Tek cihaz: bir mal kabulde açılan üç lot (önceden üçü de aynı numarayı alıyordu)
      const S = await kur([Y1]), a = S.C[0], B = S.B;
      await a.yap("Promise.all([1, 2, 3].map(function(i){ return malKabulKaydet({ cariId: 'c1', stokId: 's1', miktar: i, heatNo: 'H' + i, tarih: todayISO(), karar: 'Kabul', kaynakTur: 'sas', kaynakId: 'x', not_: 'DENEME' }); })).then(function(){})");
      await bekle(B, () => nolar(B, 'kaliteKontroller', 'no', d => d.not_ === 'Mal kabulde girildi').length === 3);
      tut('üç lot üç numara', nolar(B, 'lotlar', 'lotNo'), [1, 2, 3].map(i => no('LOT', i)));
      tut('üç giriş kontrolü üç numara', nolar(B, 'kaliteKontroller', 'no', d => d.not_ === 'Mal kabulde girildi'), [1, 2, 3].map(i => no('KK', i)));
      // Aynı düğmeye art arda iki tık: tek kayıt
      const r = await a.yap("Promise.all([1, 2].map(function(){ return kodluKaydet('fatura', function(kod){ return kayitEkle('faturalar', { faturaNo: kod, not_: 'DENEME' }); }, { tek: 'ftr:x' }).then(function(k){ return k.kod; }, function(e){ return e.code; }); }))");
      tut('ikinci tıklama sayılmaz', [r, nolar(B, 'faturalar', 'faturaNo')], [[no('FTR', 1), 'suruyor'], [no('FTR', 1)]]);
      await S.kapat();
    },
    async function formAcikken(){
      // İki cihazda cari formu açık, ikisi de aynı öneriyi gösteriyor
      const S = await kur([Y1, Y3]), [a, b] = S.C, B = S.B; a.canli = b.canli = false;
      const ac = async (c, ad, kod) => { await c.yap("document.getElementById('cariEkleBtn').click()"); await c.p.waitForSelector('#formOverlay.open');
        const k = c.p.locator('#formFields .field', { hasText: 'Cari kodu' }).locator('input'), oneri = await k.inputValue(); if (kod != null) await k.fill(kod);
        await c.p.locator('#formFields .field', { hasText: 'Kısa ad' }).locator('input').fill(ad); return oneri; };
      const cari = ad => { const k = Object.keys(B.docs).find(k => k.startsWith('musteriler/') && B.docs[k].ad === ad); return k ? B.docs[k].kod : null; };
      const o = [await ac(a, 'DENEME A'), await ac(b, 'DENEME B')], ilk = o[0];
      tut('iki form da aynı kodu önerir', [o[1], /^CRI-26-\d{4}$/.test(ilk)], [ilk, true]);
      await bas(a); await bekle(B, () => cari('DENEME A')); await bas(b); await bekle(B, () => cari('DENEME B'));
      const son = 'CRI-26-' + String(Number(ilk.slice(-4)) + 1).padStart(4, '0');
      tut('kayıtta ayrı kod alırlar', [cari('DENEME A'), cari('DENEME B')], [ilk, son]);
      await b.bekle(k => document.getElementById('toast').textContent.includes('numarası ' + k + ' oldu'), son);
      const sayac = cfg(B).musteriSayac; await ac(a, 'DENEME ELLE', 'ÖZEL-7'); await bas(a); await bekle(B, () => cari('DENEME ELLE'));
      tut('elle yazılan kod aynen kalır, sayaç ilerlemez', [cari('DENEME ELLE'), cfg(B).musteriSayac], ['ÖZEL-7', sayac]);
      await S.kapat();
    },
    async function geriBirakma(){
      const S = await kur([Y1]), a = S.C[0], B = S.B;
      const f = ac => a.yap(kayit('fatura', 'faturalar', 'faturaNo', ac));
      tut('ilk iki fatura', [await f('DENEME 1'), await f('DENEME 2')], [no('FTR', 1), no('FTR', 2)]);
      // Kaydın kendisi reddedilirse numara boşa gitmez
      tut('yazılamayan kayıt', await a.yap("kodluKaydet('fatura', function(){ return Promise.reject({ message: 'olmadı' }); }).then(function(){ return ''; }, function(e){ return e.message; })"), 'olmadı');
      tut('numarası sonrakine verilir', await f('DENEME 3'), no('FTR', 3));
      // Silinen son taslak: numara geri gelir; aradan silinen: sıra bozulmaz
      const sil = n => a.yap("(function(){ var f = state.faturalar.find(function(x){ return x.faturaNo === '" + n + "'; }); return db.collection('faturalar').doc(f.id).delete().then(function(){ faturaSilSayac(f); }); })()");
      await sil(no('FTR', 3)); tut('silinen son taslağın numarası yeniden verilir', await f('DENEME 3b'), no('FTR', 3));
      // Yanıtı kaybolan numara ayırma: numara atlanmaz, iki kez de verilmez
      let kes = 1; B.sonra = (m, y) => !(m === 'PATCH' && y === 'sayaclar/fatura' && kes-- > 0);
      tut('yanıtı kaybolan ayırma', [await f('DENEME 4'), await f('DENEME 5')], [no('FTR', 4), no('FTR', 5)]); B.sonra = null;
      // Bağlantı yok: kayıt da numara da yok
      B.kapali = true; tut('bağlantı yokken kaydedilmez', /^HATA/.test(await f('DENEME KOPUK')), true); B.kapali = false;
      tut('bağlantı gelince sıra sürer', [await f('DENEME 6'), nolar(B, 'faturalar', 'faturaNo')], [no('FTR', 6), [1, 2, 3, 4, 5, 6].map(i => no('FTR', i))]);
      // Sunucu numara defterini yazdırmazsa (yetki) kayıt durmaz, eski yoldan sürer ve bir kez uyarılır
      B.ret = y => /^sayaclar\//.test(y); tut('defter yazılamazsa kayıt yine olur', [await f('DENEME 7'), await f('DENEME 8')], [no('FTR', 7), no('FTR', 8)]); B.ret = null;
      await S.kapat();
    },
    async function elleDegistirme(){
      const S = await kur([Y1, Y3]), [a, b] = S.C, B = S.B, f = (c, ac) => c.yap(kayit('fatura', 'faturalar', 'faturaNo', ac));
      await f(a, 'DENEME 1'); await f(a, 'DENEME 2'); await b.p.waitForTimeout(300);
      const degis = async (c, eski, yeni) => { await c.yap("faturaNoDegistir(state.faturalar.find(function(x){ return x.faturaNo === '" + eski + "'; }).id)"); await c.p.waitForSelector('#formOverlay.open'); await c.p.fill('#formFields input', yeni); await bas(c); await c.p.waitForTimeout(500); };
      // Öteki cihaz bildirimi almadan 3'ü verdi; bu cihaz elle 3 yazamaz
      a.canli = false; tut('b üçüncüyü alır', await f(b, 'DENEME B'), no('FTR', 3)); await degis(a, no('FTR', 2), no('FTR', 3));
      tut('başka cihazda verilen numara elle de yazılamaz', [nolar(B, 'faturalar', 'faturaNo'), await a.p.evaluate(() => /az önce başka bir cihazda/.test(document.getElementById('toast').textContent))], [[1, 2, 3].map(i => no('FTR', i)), true]);
      a.canli = true; await degis(a, no('FTR', 2), no('FTR', 9)); await b.bekle(() => window.__ozerp.hesapla('state.config.faturaSayac') === 9);
      tut('boş numara yazılır, sıra ondan sürer', [nolar(B, 'faturalar', 'faturaNo'), await f(b, 'DENEME 10')], [[1, 3, 9].map(i => no('FTR', i)), no('FTR', 10)]);
      // Tanımlar'da sayaç geri çekilirse boş numaralar kullanılır, dolu olanlar atlanır
      await a.p.waitForTimeout(300); await a.yap("gitSekme('tanimlar')"); await a.p.waitForSelector('#kodParamTablo [data-kodturu="fatura"][data-kodf="sayac"]', { state: 'attached' });
      const teklif = cfg(B).teklifSayac; B.docs['config/genel'] = Object.assign({}, cfg(B), { teklifSayac: teklif + 5 }); // sayfa açıkken başka cihaz teklif sayacını ilerletmiş (bildirim gelmemiş)
      await a.p.evaluate(() => { const i = document.querySelector('#kodParamTablo [data-kodturu="fatura"][data-kodf="sayac"]'); i.value = '1'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('tanimKaydetBtn').click(); });
      await bekle(B, () => cfg(B).faturaSayac === 1); await b.bekle(() => window.__ozerp.hesapla('state.config.faturaSayac') === 1); await bekle(B, () => !Object.keys(B.docs['sayaclar/fatura'].a).length);
      tut('sayaç geri çekilince', [await f(b, 'DENEME 2b'), await f(b, 'DENEME 4'), cfg(B).teklifSayac], [no('FTR', 2), no('FTR', 4), teklif + 5]);
      await S.kapat();
    }
  ]);
}
module.exports = { numaraDene };
if (require.main === module) (async () => { const { chromium } = require('playwright'); const b = await chromium.launch(), t = Date.now(); const s = await numaraDene(b, '2026-12-08T10:00:00+03:00'); console.log(s.n + ' denetim, ' + s.l.length + ' hata, ' + (Date.now() - t) + ' ms\n' + s.l.join('\n')); await b.close(); process.exit(s.l.length ? 1 : 0); })();
