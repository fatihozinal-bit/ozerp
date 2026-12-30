// r497: Aylık Kapasite: tablonun sonu toplanarak okunur (net kâr + amortisman + KDV'den kalan = elde kalan) ve her satır burada ayrıca elle hesaplanır.
// Adet başı gider ürünün fiyatı € olsa da ₺ sayılır, KDV'si indirilecek KDV'ye girer. Amortisman Özet ve Kâr Durumu'yla aynı kaynaktandır (önce sabit kıymetler, hiç
// yoksa makine kartları). Geçen aydan devreden KDV yalnız içinde bulunulan ayda eklenir. Plan, makineler ve faturalar geçici değiştirilir, sonunda geri konur.
'use strict';

async function kapasiteDene(p){
  const l = [], bekle = ms => p.waitForTimeout(ms), E = x => p.evaluate(x => window.__ozerp.hesapla(x), x); let n = 0;
  const tut = (ad, bulunan, beklenen) => { n++; if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  const yakin = (ad, a, b, pay) => { n++; if (!(Math.abs(a - b) <= (pay == null ? 0.01 : pay))) l.push(ad + ': beklenen ' + b + ', bulunan ' + a); };
  const topla = (d, f) => d.reduce((a, x) => a + f(x), 0);
  const PLAN = { urunler: [{ id: 'k1', ad: 'Gövde', makine: 1, cevrimSn: 270, fiyat: 180, pb: '₺', degisken: 40 }, { id: 'k2', ad: 'Mil', makine: 1, cevrimSn: 200, fiyat: 5, pb: '€', degisken: 12 }],
    giderler: [{ id: 'g0', ad: 'Kira', tur: 'ay', tutar: 114000 }, { id: 'g1', ad: 'Yemek', tur: 'kisi', tutar: 3000 }, { id: 'g2', ad: 'Sigorta', tur: 'ay', tutar: 10000 }, { id: 'g3', ad: 'Uç / takım', tur: 'makine', tutar: 15000 }],
    elektrik: { kwMakine: 6.5, kwGenel: 5, fiyat: 4 }, duzen: { gunduz: 9, cmt: 0, pazar: 0 } };
  const planla = x => E('(state.config = Object.assign({}, window.__k[0], { kapasitePlan: ' + JSON.stringify(x) + ' }), 0)');
  const oku = ay => E(`(function(){ var h = kpHesap('${ay}', kpPlan()); return { kur: h.kur, saat: h.ks.saat, pers: h.persTl, kisi: h.pers.length, mesai: h.mesai.tl, u: h.satir.map(function(x){ return [x.adet, x.ciroTl, x.degTl]; }),
    gider: h.giderTop, amort: h.amortTl, vergi: h.vergi, net: h.net, H: h.kdvHes, I: h.kdvInd, dev: h.kdvDev, ode: h.kdvOde, kalan: h.kdvKalan, elde: h.elde }; })()`);
  // ekrandaki tablo: [ad, tutar (işaretli), satırdaki kısa yazı]
  const ekran = async ay => { await E(`(kpAy = '${ay}', byId('kapasiteplanIcerik').__key = null, EK_RENDER.kapasiteplan(), 0)`); await bekle(80);
    return p.$$eval('#kpSonuc tbody tr', r => r.filter(x => x.cells.length > 1).map(x => { const c = x.cells[0].cloneNode(true), t = x.cells[1].textContent.trim(), v = Number(t.replace(/[^\d,]/g, '').replace(',', '.')); c.querySelectorAll('.info-ico').forEach(e => e.remove());
      const m = c.querySelector('.muted'), not = m ? m.textContent : ''; if (m) m.remove(); return [c.textContent.trim(), /^[−-]/.test(t) ? -v : v, not]; })); };
  // r. ayın hesabı elle; am: beklenen amortisman, dev: beklenen devreden
  const dene = async (ad, ay, am, dev, plan) => {
    const h = await oku(ay), P = plan || PLAN, mk = topla(P.urunler, u => u.makine), kisi = topla(P.giderler.filter(g => g.tur === 'kisi'), g => g.tutar) * h.kisi, uc = topla(P.giderler.filter(g => g.tur === 'makine'), g => g.tutar) * mk;
    const ay1 = a => topla(P.giderler.filter(g => g.tur === 'ay' && (a == null || (g.ad === 'Sigorta') === a)), g => g.tutar), elek = P.elektrik ? (mk * P.elektrik.kwMakine + P.elektrik.kwGenel) * h.saat * P.elektrik.fiyat : 0;
    const ciro = topla(P.urunler, (u) => h.u[P.urunler.indexOf(u)][0] * u.fiyat * (u.pb === '€' ? h.kur : 1)), deg = topla(P.urunler, u => h.u[P.urunler.indexOf(u)][0] * u.degisken);
    const once = ciro - deg - h.pers - h.mesai - elek - ay1() - kisi - uc - am, net = once - Math.max(0, once) * 0.25, H = ciro * 0.2, I = (deg + elek + ay1(false) + uc) * 0.2 + kisi * 0.1, ode = Math.max(0, H - I - dev), kalan = H - I - ode;
    yakin(ad + 'adet başı gider ₺ sayılır', topla(h.u, x => x[2]), deg); yakin(ad + 'amortisman', h.amort, am); yakin(ad + 'net kâr', h.net, net); yakin(ad + 'hesaplanan KDV', h.H, H); yakin(ad + 'indirilecek KDV (adet başı giderinki dahil)', h.I, I);
    yakin(ad + 'devreden KDV', h.dev, dev); yakin(ad + 'KDV\'den kalan', h.kalan, kalan); yakin(ad + 'elde kalan = net kâr + amortisman + KDV\'den kalan', h.elde, net + am + kalan);
    const t = await ekran(ay), son = t.slice(-4), bul = x => (t.find(r => r[0] === x) || [])[1];
    tut(ad + 'tablonun sonu', son.map(r => r[0]), ['Net kâr', '+ Amortisman', '+ KDV\'den kalan', '= Elde kalan']); yakin(ad + 'ekranda satırlar toplanınca elde kalan', topla(son.slice(0, 3), r => r[1]), son[3][1], 0.03); yakin(ad + 'ekrandaki elde kalan', son[3][1], net + am + kalan);
    yakin(ad + 'yukarıdaki net kâr aynı', bul('Net kâr'), son[0][1]); tut(ad + 'amortismanın geri eklendiği satırda yazar', son[1][2], 'kasadan çıkmaz, geri eklenir');
    const net0 = H - I - dev; yakin(ad + (net0 < 0 ? 'sonraki aya devreden' : 'ödenecek KDV'), bul(net0 < 0 ? 'Sonraki aya devreden KDV' : 'Ödenecek KDV'), Math.abs(net0));
    if (deg > 0){ const a = t.filter(r => r[0] === 'Adet başı gider'); tut(ad + 'KDV bölümünde adet başı gider', a.map(r => r[2]), ['%20']); yakin(ad + 'adet başı giderin KDV\'si', a.length ? a[0][1] : 0, deg * 0.2); }
    tut(ad + 'geçen aydan devreden satırı', bul('− Geçen aydan devreden KDV') || 0, Math.round(dev * 100) / 100); return { h, not: son[2][2] };
  };
  await p.evaluate(() => document.querySelector('.navbtn[data-tab="kapasiteplan"]').click()); await bekle(250);
  await E('(window.__k = [state.config, state.makineler, state.tanimKayitlari, state.alisFaturalari, kpAy], 0)');
  const bu = await E('thisMonthKey()'), ileri = await E('KV_MODEL.ayEkle(thisMonthKey(), 1)'), once = await E('KV_MODEL.ayEkle(thisMonthKey(), -1)');
  const ozet = () => E('(function(){ var R = ozetDonemIcin(thisMonthKey(), ozetTahminVeri).R; return { am: R.amort, dev: R.kdv.dev, kz: kzAmort(thisMonthKey()) }; })()');
  try {
    await planla(PLAN);
    let r = await dene('amortisman ve devreden yok: ', bu, 0, 0); tut('devreden yokken KDV\'den kalan 0, satırda yazar', [Math.round(r.h.kalan * 100), r.not], [0, 'alınan KDV\'nin tamamı ödenir']);
    // makine kartı: 3.600.000 ₺, 60 ay, alış Şubat
    await E('(state.makineler = window.__k[1].map(function(m, i){ return i ? m : Object.assign({}, m, { alisBedeliTl: 3600000, alisTarihi: "2026-02-15", amortismanAy: 60 }); }), 0)');
    await dene('makine kartı: ', bu, 60000, 0); r = await dene('makine kartı, ileriki ay: ', ileri, 60000, 0); tut('ileriki ayda devredenin eklenmediği yazar', r.not, 'devreden KDV eklenmedi');
    yakin('makine kartı: Özet ve Kâr Durumu ile aynı', (await ozet()).am, 60000); tut('makine kartı: alıştan önce ve süre dolunca yok', [(await oku('2026-01')).amort, (await oku('2031-01')).amort, (await oku('2031-02')).amort], [0, 60000, 0]);
    // sabit kıymet kartı açılınca yalnız o sayılır (Özet gibi): 1.200.000 ₺, 10 yıl, alış Mart → yılın 120.000'i 10 aya; sonraki yıl 12 aya
    await E('(state.tanimKayitlari = window.__k[2].concat([{ id: "skK1", tur: "sabitKiymet", ad: "Deneme tezgâhı", bedel: 1200000, omurYil: 10, yontem: "Normal", alisTarihi: "2026-03-10", hesap: "253" }]), 0)');
    await dene('sabit kıymet kartı: ', bu, 12000, 0); await dene('sabit kıymet kartı, sonraki yıl: ', ileri, 10000, 0); let o = await ozet(); tut('sabit kıymet kartı: Özet ve Kâr Durumu ile aynı', [Math.round(o.am), Math.round(o.kz)], [12000, 12000]);
    tut('sabit kıymet alınmadan önceki ay makine kartına dönülmez', [(await oku('2026-02')).amort, await E('kzAmort("2026-02")')], [0, 0]);
    // makine faturası (₺3,6 Mn + KDV) geçen ay: devreden KDV Özet'teki kadar
    await E('(state.tanimKayitlari = window.__k[2], state.makineler = window.__k[1], 0)');
    const f = { id: 'kpx1', faturaNo: 'KPX-1', tedarikciId: 't1', tarih: once + '-12', vadeTarihi: bu + '-12', faturaTipi: 'Gider faturası', giderTuru: 'Demirbaş', paraBirimi: 'TRY', dovizKuru: 1, kur: 50, kalemli: true, durum: '',
      kalemler: [{ ad: 'Tezgâh', giderTuru: 'Demirbaş', miktar: 1, birimFiyat: 3600000, tutar: 3600000, kdvOrani: 20 }], araToplam: 72000, kdvTutar: 14400, genelToplam: 86400, belgeTutar: { araToplam: 3600000, kdvTutar: 720000, genelToplam: 4320000 } };
    await E('(state.alisFaturalari = window.__k[3].concat([' + JSON.stringify(f) + ']), 0)'); o = await ozet();
    tut('makine faturası: devreden KDV oluşur', o.dev > 100000, true); r = await dene('devreden KDV: ', bu, o.am, o.dev); tut('devreden varken KDV\'den kalan artı', [r.h.kalan > 0, r.not], [true, 'geçen ayın devredeninden']);
    r = await dene('devreden KDV, ileriki ay: ', ileri, (await oku(ileri)).amort, 0); tut('devreden ileriki aya eklenmez', r.not, 'devreden KDV eklenmedi');
    await E('(state.alisFaturalari = window.__k[3], 0)');
    // giderin KDV'si satışınkinden fazla: fark cepten çıkar
    const az = { urunler: [{ id: 'k1', ad: 'Mil', makine: 1, cevrimSn: 270, fiyat: 50, pb: '₺', degisken: 0 }], giderler: [{ id: 'g', ad: 'Kira', tur: 'ay', tutar: 300000 }], duzen: { gunduz: 9, cmt: 0, pazar: 0 } };
    await planla(az); r = await dene('gider KDV\'si fazla: ', bu, 0, 0, az); tut('gider KDV\'si fazlaysa KDV\'den kalan eksi, satırda yazar', [r.h.kalan < -1, r.not], [true, 'giderin KDV\'si fazla']);
  } finally { await E('(state.config = window.__k[0], state.makineler = window.__k[1], state.tanimKayitlari = window.__k[2], state.alisFaturalari = window.__k[3], kpAy = window.__k[4], byId("kapasiteplanIcerik").__key = null, renderAllNow(), 0)'); await bekle(150); }
  return { l, n };
}
module.exports = { kapasiteDene };
