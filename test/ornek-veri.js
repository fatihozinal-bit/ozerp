// OzERP test verisi: 2025-11 … 2026-12-08 arası, tohumlu rastgele (her çalıştırmada aynı) bir fason imalatçının kayıtları.
// Belge alanları programın kendi kaydettiği biçimde: ₺ belgede belgeTutar (₺) + € karşılıkları (tutar / araToplam …) ve kur.
// Bilerek konan durumlar (testler bunlara bakar):
//   - Müşteri A vadesinden ~17 gün, B ~11, C ~7, D ~3 gün geç öder (ödeme alışkanlığı, 13 haftalık nakit)
//   - CNC Torna 2 sık arızalanır (MTBF / MTTR); 2026-11-17 arıza günü üretim düşük (takvim)
//   - Kasım 2026 elektriği normalin ~2,2 katı, nakliyesi ~1,9 katı (olağandışı hareket)
//   - Ø40 çubuk temin süresinden önce biter: aralık teslimatı gelmedi (stok tükenme)
//   - Müşteri B siparişleri (arızalı makine) sık sık termin sonrası biter (teslim performansı)
//   - Mil C çapı son ölçümlerde nominalin üstüne kaydı (SPC 7 nokta kuralı)
//   - 07.12.2026 sevkiyatları henüz faturalanmadı (faturası kesilmemiş sevk)
'use strict';

const BUGUN = '2026-12-08';
const BASLANGIC = '2025-11-01';

function rng(tohum){ let a = tohum >>> 0; return function(){ a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const iso = d => d.toISOString().slice(0, 10);
const gun = s => new Date(s + 'T12:00:00Z');
const ekle = (s, n) => { const d = gun(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const haftaGunu = s => gun(s).getUTCDay(); // 0 pazar
const r2 = x => Math.round(x * 100) / 100;
const ayEkle = (ay, n) => new Date(Date.UTC(+ay.slice(0, 4), +ay.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
const aySonu = ay => iso(new Date(Date.UTC(+ay.slice(0, 4), +ay.slice(5, 7), 0)));
const AYLAR = (() => { const l = []; for (let a = BASLANGIC.slice(0, 7); a <= BUGUN.slice(0, 7); a = ayEkle(a, 1)) l.push(a); return l; })();

// Aylık € kuru (1 € = ₺): 2025-11'de 48,90'dan 2026-12'de 55,35'e
const KURLAR = AYLAR.map((a, i) => ({ tarih: a + '-01', kur: r2(48.9 + i * 0.5) })).concat([{ tarih: '2026-12-07', kur: 55.35 }]);
function kur(t){ let k = KURLAR[0].kur; for (const x of KURLAR){ if (x.tarih <= t) k = x.kur; else break; } return k; }

// Resmî tatiller: bu günlerde üretim yok
const TATIL = ['2026-01-01', '2026-03-20', '2026-04-23', '2026-05-01', '2026-05-19', '2026-05-27', '2026-05-28', '2026-05-29', '2026-07-15', '2026-08-30', '2026-10-29'];

function ornekVeri(){
  const R = rng(20261208), v = {};
  let sayac = 0;
  const koy = (col, id, data) => { v[col + '/' + id] = { data: Object.assign({ olusturma: (data.tarih || BASLANGIC) + 'T09:00:00.000Z' }, data) }; return id; };
  const yeniId = p => p + String(++sayac).padStart(5, '0');

  // ---------- tanımlar ----------
  // Aylık Kapasite planı: her ürün kendi makinesinde; çevrim süreleri günlük üretim hızına göre
  const PLAN = { urunler: [
      { id: 'k1', ad: 'Gövde A', stokId: 's1', makine: 1, cevrimSn: 270, fiyat: 180, pb: '₺', degisken: 0 },
      { id: 'k2', ad: 'Mil C', stokId: 's2', makine: 1, cevrimSn: 360, fiyat: 240, pb: '₺', degisken: 0 },
      { id: 'k3', ad: 'Kapak B', stokId: 's3', makine: 1, cevrimSn: 141, fiyat: 95, pb: '₺', degisken: 0 } ],
    giderler: [{ id: 'g0', ad: 'Kira', tur: 'ay', tutar: 114000 }],
    duzen: { gunduz: 9, cmt: 5, pazar: 0 } };
  koy('config', 'genel', { eurTryKuru: 55.35, kuruTarihi: '2026-12-07', paraBirimi: 'EUR', kurGecmisi: KURLAR, kapaliModuller: [], kapasitePlan: PLAN,
    teklifSayac: 0, siparisSayac: 0, irsaliyeSayac: 0, faturaSayac: 0, stokSayac: 0, musteriSayac: 0,
    teklifOnEk: 'TKL-', siparisOnEk: 'SIP-', irsaliyeOnEk: 'IRS-', faturaOnEk: 'FTR-', stokOnEk: 'STK-', musteriOnEk: 'CRI-' });

  const MAK = [['m1', 'CNC Torna 1', 'M01'], ['m2', 'CNC Torna 2', 'M02'], ['m3', 'Dik işlem merkezi', 'M03']];
  MAK.forEach(([id, ad, kod]) => koy('makineler', id, { ad, kod, durum: 'Aktif', tarih: BASLANGIC }));

  const PERS = [['p1', 'Operatör 1', 42000], ['p2', 'Operatör 2', 40000], ['p3', 'Operatör 3', 38000], ['p4', 'Operatör 4', 36000], ['p5', 'Operatör 5', 36000],
    ['p6', 'Operatör 6', 34000], ['p7', 'Usta', 62000], ['p8', 'Kalite', 45000], ['p9', 'Planlama', 50000]];
  PERS.forEach(([id, ad, net]) => koy('personel', id, { ad, rol: 'Operatör', netMaasTL: net, isverenMaliyetTL: 0, vardiya: '1. Vardiya', iseGiris: '2024-01-15', tarih: BASLANGIC }));
  const MAAS_AY = 690000; // geçmiş ayların maaş gideri (brüt + işveren payı), ay sonunda bankadan

  // müşteri: [id, ad, vade gün, ortalama gecikme gün]
  const MUS = [['c1', 'Müşteri A', 30, 17], ['c2', 'Müşteri B', 60, 11], ['c3', 'Müşteri C', 45, 7], ['c4', 'Müşteri D', 30, 3]];
  MUS.forEach(([id, ad, vade], i) => koy('musteriler', id, { kod: 'CRI-00' + (i + 1), ad, cariTipi: 'Müşteri', odemeVadesiGun: vade, tarih: BASLANGIC }));
  koy('musteriler', 't1', { kod: 'CRI-101', ad: 'Tedarikçi Çelik', cariTipi: 'Tedarikçi', odemeVadesiGun: 30, tarih: BASLANGIC });
  koy('musteriler', 't2', { kod: 'CRI-102', ad: 'Tedarikçi Takım', cariTipi: 'Tedarikçi', odemeVadesiGun: 30, tarih: BASLANGIC });

  // mamul: [id, ad, fason ücreti ₺, makine, günlük adet, müşteri]
  const URUN = [['s1', 'Gövde A', 180, 'm1', 120, 'c1'], ['s2', 'Mil C', 240, 'm2', 90, 'c2'], ['s3', 'Kapak B', 95, 'm3', 230, 'c3']];
  const KONTROL_PLANI = { s2: [{ karakteristik: 'Çap Ø20', nominal: 20, alt: 19.98, ust: 20.02, alet: 'Mikrometre' }, { karakteristik: 'Boy 120', nominal: 120, alt: 119.9, ust: 120.1, alet: 'Kumpas' }] };
  URUN.forEach(([id, ad, tl], i) => koy('stok', id, { kod: 'STK-00' + (i + 1), ad, tip: 'Mamul', birim: 'adet', aktif: 'Aktif', fasonUcretTl: tl, miktar: 0, kontrolPlani: KONTROL_PLANI[id] || [], tarih: BASLANGIC }));
  // hammadde: [id, ad, birim, temin süresi gün, maliyet €, hangi mamulde birim başına sarf]
  const HAM = [['h1', 'Ø40 St52 çubuk', 'kg', 15, 0.75, { s1: 0.9 }], ['h2', 'Ø25 C45 çubuk', 'kg', 10, 0.95, { s2: 0.6 }], ['h3', 'CNMG 120408 kesici uç', 'adet', 5, 3.2, { s1: 0.02, s2: 0.02, s3: 0.02 }]];

  // ---------- üretim ----------
  const uretimler = [];
  for (let t = '2025-11-03'; t < BUGUN; t = ekle(t, 1)){
    const hg = haftaGunu(t); if (hg === 0 || TATIL.includes(t)) continue;
    const oran = hg === 6 ? 0.5 : 1;
    URUN.forEach(([sid, , , mid, gunluk]) => {
      let carpan = oran * (0.86 + R() * 0.24);
      if (t === '2026-11-17' && mid === 'm2') carpan = 0.25; // arıza günü
      if (mid === 'm2' && R() < 0.04) carpan *= 0.55;       // sık arıza
      const adet = Math.round(gunluk * carpan);
      if (adet <= 0) return;
      const fire = R() < 0.3 ? Math.max(1, Math.round(adet * 0.01 * (1 + R() * 2))) : 0;
      const u = { tarih: t, bitisTarih: '', makineId: mid, urunId: sid, vardiya: '1. Vardiya', operasyon: '', adet, fireAdet: fire, fireNedeni: fire ? 'Ölçü dışı' : '',
        operatorId: '', giren: 'test', isEmriId: null, stokGiris: 0, stokId: '' };
      koy('uretim', yeniId('u'), u); uretimler.push(u);
    });
  }

  // banka hareketleri (açılış bakiyesi sonda bunlardan hesaplanır) ve aylık KDV
  const banka = [];
  const kdvAy = {};
  const kdvEkle = (t, alan, tl) => { const a = t.slice(0, 7); (kdvAy[a] = kdvAy[a] || { satis: 0, indirim: 0 })[alan] += tl; };

  // ---------- siparişler (müşteri × ürün × ay) ve sevkiyatlar ----------
  // Her cuma o haftanın üretimi sevk edilir ve aynı gün faturalanır; sevk o ayın siparişine yazılır.
  // Geçmiş ayların siparişi sevk edilen kadar ve tamamlanmış; termini ayın son cumasından 3 gün sonra, ara sıra (B'de sık) 4 gün önce.
  const sipAy = {}; let sno = 0, ino = 0;
  const siparis = (ay, sid) => {
    const k = ay + '|' + sid; if (sipAy[k]) return sipAy[k];
    const u = URUN.find(x => x[0] === sid), id = 'sp' + String(++sno).padStart(4, '0');
    return (sipAy[k] = { id, siparisNo: 'SIP-' + String(sno).padStart(4, '0'), musteriId: u[5], tarih: ay + '-01', durum: 'Bekliyor', termin: '', oncelik: 'Normal', musteriMalzemesi: 'Hayır',
      paraBirimi: 'TRY', kalemler: [{ stokId: sid, ad: u[1], miktar: 0, birim: 'adet', birimFiyat: u[2], sevkEdilen: 0 }], sevkler: [] });
  };
  const sevkEt = (tarih, sid, adet) => {
    const sp = siparis(tarih.slice(0, 7), sid), u = URUN.find(x => x[0] === sid), id = 'sv' + String(++ino).padStart(4, '0');
    koy('sevkiyatlar', id, { irsaliyeNo: 'IRS-' + String(ino).padStart(4, '0'), siparisId: sp.id, musteriId: u[5], tarih, durum: 'Teslim Edildi',
      kalemler: [{ stokId: sid, ad: u[1], miktar: adet, birim: 'adet' }], not_: '', plaka: '', sofor: '', teslimAlan: '', lotNo: '', koliAdedi: 0, brutKg: 0 });
    sp.kalemler[0].sevkEdilen += adet; sp.sevkler.push(tarih);
    return { sevkId: id, siparisId: sp.id };
  };

  // ---------- satış faturaları ve tahsilatlar ----------
  let fno = 0;
  const faturaKes = (tarih, mid, kalemler, bag) => {
    const m = MUS.find(x => x[0] === mid), k = kur(tarih);
    const ara = r2(kalemler.reduce((a, x) => a + x.tutar, 0)), kdv = r2(ara * 0.2), gen = r2(ara + kdv);
    const id = 'f' + String(++fno).padStart(4, '0');
    koy('faturalar', id, { faturaNo: 'FTR-' + String(fno).padStart(4, '0'), musteriId: mid, tarih, kalemler, brutToplam: r2(ara / k), iskontoOrani: 0,
      araToplam: r2(ara / k), kdvOrani: 20, kdvTutar: r2(kdv / k), genelToplam: r2(gen / k), tevkifatOrani: '', tevkifatTutar: 0,
      vadeTarihi: ekle(tarih, m[2]), kur: k, faturaTipi: 'Satış', eBelgeDurumu: 'Gönderildi', durum: 'Kesildi', resmiNo: 'ABC2026' + String(fno).padStart(9, '0'),
      paraBirimi: 'TRY', dovizKuru: 1, belgeTutar: { brutToplam: ara, araToplam: ara, kdvOrani: 20, kdvTutar: kdv, tevkifatTutar: 0, genelToplam: gen },
      siparisId: bag ? bag.siparisId : '', irsaliyeIdleri: bag ? [bag.sevkId] : [] });
    kdvEkle(tarih, 'satis', kdv);
    // tahsilat: vade + müşterinin ortalama gecikmesi (±3 gün); bugünden sonraya düşen tahsil edilmemiş sayılır
    const odeme = ekle(tarih, m[2] + m[3] + Math.round((R() - 0.5) * 6));
    if (odeme < BUGUN){
      koy('tahsilatlar', 'th' + id, { musteriId: mid, tarih: odeme, belgeTutar: gen, paraBirimi: 'TRY', dovizKuru: 1, tutar: r2(gen / kur(odeme)),
        yontem: 'Havale / EFT', faturaId: id, hesapId: 'hbanka', not_: '', belgeNo: '' });
      banka.push({ tarih: odeme, tl: gen });
    }
    return id;
  };
  // her ürünün o haftaki üretimi cuma günü sevk edilip müşterisine faturalanır; Müşteri D'ye ayda bir hizmet faturası (sevksiz)
  const adetArasi = (sid, bas, son) => uretimler.filter(u => u.urunId === sid && u.tarih > bas && u.tarih <= son).reduce((a, u) => a + u.adet, 0);
  let sonCuma = '';
  for (let t = '2025-11-07'; t < BUGUN; t = ekle(t, 7)){
    sonCuma = t;
    URUN.forEach(([sid, ad, tl, , , mid]) => {
      const haftaAdet = adetArasi(sid, ekle(t, -7), t);
      if (haftaAdet) faturaKes(t, mid, [{ stokId: sid, ad, miktar: haftaAdet, birim: 'adet', birimFiyat: tl, tutar: r2(haftaAdet * tl) }], sevkEt(t, sid, haftaAdet));
    });
  }
  // son cumadan sonraki üretim dün sevk edildi, faturası henüz kesilmedi
  const dun = ekle(BUGUN, -1);
  URUN.forEach(([sid]) => { const adet = adetArasi(sid, sonCuma, dun); if (adet) sevkEt(dun, sid, adet); });
  AYLAR.forEach(ay => { const t = ay + '-15'; if (t < BUGUN) faturaKes(t, 'c4', [{ stokId: '', ad: 'Kaplama hizmeti', miktar: 1, birim: 'adet', birimFiyat: 42000, tutar: 42000 }]); });
  Object.keys(sipAy).forEach(k => {
    const sp = sipAy[k], ay = k.slice(0, 7), sid = k.slice(8), kl = sp.kalemler[0];
    if (ay === BUGUN.slice(0, 7)){ // açık: ay boyunca beklenen adet
      kl.miktar = Math.round(URUN.find(x => x[0] === sid)[4] * 24); sp.termin = aySonu(ay); sp.durum = kl.sevkEdilen ? 'Kısmi Sevk' : 'Bekliyor';
    } else {
      kl.miktar = kl.sevkEdilen; sp.durum = 'Tamamlandı';
      const gec = R() < (sp.musteriId === 'c2' ? 0.4 : 0.12);
      sp.termin = ekle(sp.sevkler[sp.sevkler.length - 1], gec ? -4 : 3);
    }
    kl.tutar = r2(kl.miktar * kl.birimFiyat);
    const { sevkler, ...kayit } = sp;
    koy('siparisler', sp.id, Object.assign(kayit, { toplam: r2(kl.tutar / kur(sp.tarih)), teklifId: null, not_: '' }));
  });

  // ---------- alış faturaları, ödemeler, giderler ----------
  let ano = 0;
  const alis = (tarih, tid, tur, tl, ad) => {
    const k = kur(tarih), kdv = r2(tl * 0.2), id = 'a' + String(++ano).padStart(4, '0');
    koy('alisFaturalari', id, { faturaNo: 'AF' + String(ano).padStart(5, '0'), tedarikciId: tid, tarih, vadeTarihi: ekle(tarih, 30), giderTuru: tur, faturaTipi: 'Alış',
      araToplam: r2(tl / k), kdvOrani: 20, kdvTutar: r2(kdv / k), genelToplam: r2((tl + kdv) / k), kur: k, durum: 'Onaylandı',
      paraBirimi: 'TRY', dovizKuru: 1, belgeTutar: { araToplam: tl, kdvOrani: 20, kdvTutar: kdv, genelToplam: r2(tl + kdv) },
      kalemler: [{ ad, miktar: 1, birim: 'adet', birimFiyat: tl, tutar: tl, kdvOrani: 20 }] });
    kdvEkle(tarih, 'indirim', kdv);
    const od = ekle(tarih, 30);
    if (od < BUGUN){
      koy('odemeler', 'od' + id, { cariId: tid, alisFaturaId: id, tarih: od, belgeTutar: r2(tl + kdv), paraBirimi: 'TRY', dovizKuru: 1, tutar: r2((tl + kdv) / kur(od)), yontem: 'Havale / EFT', hesapId: 'hbanka' });
      banka.push({ tarih: od, tl: -r2(tl + kdv) });
    }
  };
  const gider = (tarih, tur, tl, aciklama, kdvOrani) => {
    const k = kur(tarih), oran = kdvOrani == null ? 20 : kdvOrani, kdv = r2(tl * oran / 100);
    koy('giderler', yeniId('g'), { tarih, tur, aciklama: aciklama || '', belgeTuru: 'Fatura', belgeNo: '', cariId: '', paraBirimi: 'TRY', belgeTutar: tl, belgeKdv: kdv, dovizKuru: 1,
      tutar: r2(tl / k), kdvOrani: oran, kdvTutar: r2(kdv / k), kur: k, makineId: '', odemeDurumu: 'Ödendi', odeyenOrtak: '', hesapId: 'hbanka', tekrar: 'Hayır', donemAy: 1, donemBaslangic: '' });
    if (kdv) kdvEkle(tarih, 'indirim', kdv);
    banka.push({ tarih, tl: -r2(tl + kdv) });
  };
  AYLAR.forEach(ay => {
    const buAy = ay === BUGUN.slice(0, 7), sapma = () => 0.92 + R() * 0.16, t = g => ay + '-' + String(g).padStart(2, '0');
    if (t(5) < BUGUN) alis(t(5), 't1', 'Hammadde / malzeme', Math.round(380000 * sapma()), 'Çubuk malzeme');
    if (t(3) < BUGUN) gider(t(3), 'Kira', 114000, 'Atölye kirası', 0);
    if (buAy) return;
    alis(t(20), 't2', 'Takım / sarf', Math.round(45000 * sapma()), 'Kesici uç');
    gider(t(10), 'Elektrik', ay === '2026-11' ? 132400 : Math.round(60000 * sapma()), 'Elektrik faturası');
    gider(t(12), 'Nakliye', ay === '2026-11' ? 11900 : Math.round(6400 * sapma()), 'Sevkiyat nakliyesi');
    gider(t(25), 'Diğer', Math.round(26000 * sapma()), 'Muhtelif');
    gider(aySonu(ay), 'Maaş', Math.round(MAAS_AY * (0.99 + R() * 0.02)), 'Aylık maaşlar (brüt + işveren payı)', 0);
  });

  // ---------- KDV ödemeleri: izleyen ayın 26'sında, devreden KDV düşülerek ----------
  let devreden = 0;
  AYLAR.forEach(ay => {
    const k = kdvAy[ay] || { satis: 0, indirim: 0 }, fark = r2(k.satis - k.indirim - devreden);
    devreden = fark < 0 ? -fark : 0;
    const odeme = ayEkle(ay, 1) + '-26';
    if (fark > 0 && odeme < BUGUN){
      koy('tanimKayitlari', yeniId('v'), { tur: 'vergiOdeme', kalem: 'KDV', donem: ay, tutar: fark, tarih: odeme, hesapId: 'hbanka', belgeNo: '' });
      banka.push({ tarih: odeme, tl: -fark });
    }
  });

  // Geçici vergi: tutarlar programın kendi tahakkukundan (vergiBorclari, kurumlar vergisi %25), son gününde ödendi.
  // Program bu dönemlerin kârını başka hesaplarsa Özet › Kasa & banka satırında "son gün geçti" farkı görünür ve testler yakalar.
  [['2026-03', '2026-05-18', 418635.25], ['2026-06', '2026-08-17', 329264.89], ['2026-09', '2026-11-17', 421524.87]].forEach(([donem, tarih, tutar]) => {
    koy('tanimKayitlari', yeniId('v'), { tur: 'vergiOdeme', kalem: 'Geçici vergi', donem, tutar, tarih, hesapId: 'hbanka', belgeNo: '' });
    banka.push({ tarih, tl: -tutar });
  });

  // ---------- duruşlar (arıza) ----------
  const durus = (tarih, mid, bas, bit, dk) => koy('duruslar', yeniId('d'), { makineId: mid, tarih, baslangic: bas, bitis: bit, sureDk: dk, neden: 'Arıza', planli: false, isEmriId: '', aciklama: 'Test arızası' });
  for (let t = '2026-09-01'; t < BUGUN; t = ekle(t, 1)){
    const hg = haftaGunu(t); if (hg === 0 || hg === 6) continue;
    if (R() < 0.07) durus(t, 'm2', '10:00', '14:15', 255);
    if (R() < 0.025) durus(t, 'm1', '09:30', '11:00', 90);
    if (R() < 0.01) durus(t, 'm3', '13:00', '13:50', 50);
  }
  durus('2026-11-17', 'm2', '08:30', '16:30', 480);

  // ---------- hammadde stok hareketleri (aylık kova belgelerinde) ----------
  // Açılışta ayın ihtiyacının bir kısmı; her ayın 5'inde o ayın sarfı kadar giriş; Ø40 çubuğun aralık teslimatı gelmedi.
  const kova = {};
  const hareket = (tarih, h, tur, miktar, bakiye, aciklama) => {
    const ay = tarih.slice(0, 7), did = ay + '-p1', d = kova[did] = kova[did] || { ay, parca: 1, olusturma: ay + '-01T00:00:00.001Z', kayitlar: {} };
    d.kayitlar['kh' + String(++sayac).padStart(5, '0')] = { tarih, tur, stokId: h[0], stokAd: h[1], miktar: r2(miktar), birim: h[2], depo: 'Hammadde', lotId: '', lotNo: '', kaynakTur: '', kaynakId: '',
      kaynakNo: '', aciklama: aciklama || '', bakiyeSonrasi: r2(bakiye), kullanici: 'test', birimMaliyet: tur === 'Giriş' ? h[4] : '', maliyetOnce: '', maliyetSonra: '', olusturma: tarih + 'T16:00:00.000Z', olusturan: 'test' };
  };
  HAM.forEach(h => {
    const sarfGun = {}; uretimler.forEach(u => { const k = h[5][u.urunId]; if (k) sarfGun[u.tarih] = (sarfGun[u.tarih] || 0) + u.adet * k; });
    const aySarf = {}; Object.keys(sarfGun).forEach(t => { aySarf[t.slice(0, 7)] = (aySarf[t.slice(0, 7)] || 0) + sarfGun[t]; });
    const ortAy = Object.values(aySarf).reduce((a, x) => a + x, 0) / Object.keys(aySarf).length;
    let b = Math.round(ortAy * (h[0] === 'h1' ? 0.5 : 1.2));
    hareket(BASLANGIC, h, 'Düzeltme (+)', b, b, 'Açılış sayımı');
    for (let t = BASLANGIC; t < BUGUN; t = ekle(t, 1)){
      if (t.slice(8) === '05'){
        const ay = t.slice(0, 7), buAy = ay === BUGUN.slice(0, 7);
        const gelen = buAy ? (h[0] === 'h1' ? 0 : Math.round(ortAy)) : Math.round(aySarf[ay] || 0);
        if (gelen){ b += gelen; hareket(t, h, 'Giriş', gelen, b, 'Alış teslimatı'); }
      }
      if (sarfGun[t]){ b -= sarfGun[t]; hareket(t, h, 'Üretime sarf', -sarfGun[t], b, 'Günlük üretim'); }
    }
    koy('stok', h[0], { kod: 'STK-10' + h[0].slice(1), ad: h[1], tip: 'Hammadde', birim: h[2], aktif: 'Aktif', teminSuresiGun: h[3], maliyet: h[4], miktar: r2(b), depoMiktar: { Hammadde: r2(b) }, tarih: BASLANGIC });
  });
  Object.keys(kova).forEach(did => koy('stokHareketleri', did, kova[did]));

  // ---------- kalite: Mil C proses kontrolleri (haftada 2), son 7 ölçümde çap nominalin üstüne kayar ----------
  const gauss = () => { let u = 0, w = 0; while (!u) u = R(); while (!w) w = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
  const kkGunler = []; for (let t = '2026-06-01'; t < BUGUN; t = ekle(t, 1)){ const hg = haftaGunu(t); if (hg === 2 || hg === 4) kkGunler.push(t); }
  kkGunler.forEach((t, i) => {
    const kayma = i >= kkGunler.length - 7 ? 0.009 : 0;
    const cap = Math.round((20.001 + kayma + gauss() * 0.004) * 1000) / 1000, boy = Math.round((120 + gauss() * 0.02) * 1000) / 1000;
    const ol = [[KONTROL_PLANI.s2[0], cap], [KONTROL_PLANI.s2[1], boy]].map(([p, v]) => Object.assign({}, p, { deger: v, sonuc: v >= p.alt && v <= p.ust ? 'Kabul' : 'Red' }));
    koy('kaliteKontroller', 'kk' + String(i + 1).padStart(4, '0'), { no: 'KK-' + String(i + 1).padStart(4, '0'), tur: 'Proses', tarih: t, isEmriId: '', stokId: 's2', lotNo: '', makineId: 'm2', siparisId: '',
      numune: 1, gorsel: 'Uygun', olcumler: ol, karar: ol.every(o => o.sonuc === 'Kabul') ? 'Kabul' : 'Red', not_: '', kontrolEden: 'test' });
  });

  // ---------- makine yatırım kredisi: 15.03.2026, 1.200.000 ₺, 24 ay eşit taksit, aylık %3,2 + %5 BSMV ----------
  {
    const P = 1200000, n = 24, r = 0.032, bs = 0.05, re = r * (1 + bs), T = P * re / (1 - Math.pow(1 + re, -n));
    let kalan = P; const taksitler = [];
    for (let i = 0; i < n; i++){
      const tarih = ayEkle('2026-04', i) + '-15', faiz = r2(kalan * r), bsmv = r2(faiz * bs), ana = i === n - 1 ? r2(kalan) : r2(T - faiz - bsmv);
      kalan = r2(kalan - ana);
      const t = { no: i + 1, tarih, anapara: ana, faiz, bsmv };
      if (tarih < BUGUN){ Object.assign(t, { odendi: true, odemeTarihi: tarih, odemeHesapId: 'hbanka', belgeNo: '' }); banka.push({ tarih, tl: -r2(ana + faiz + bsmv) }); }
      taksitler.push(t);
    }
    koy('tanimKayitlari', 'kr1', { tur: 'kredi', krediTuru: 'Banka kredisi', ad: 'Makine yatırım kredisi', hesapId: 'hbanka', tarih: '2026-03-15', sozlesmeNo: 'KR-1', anapara: P, masraf: 6000,
      odemeTipi: 'Eşit taksit', faizAylik: 3.2, bsmvOrani: 5, kdvOrani: 20, varlikHesabi: '253', vadeAy: n, ilkTaksit: '2026-04-15', aciklama: '', taksitler });
    banka.push({ tarih: '2026-03-15', tl: P - 6000 });
  }

  // ---------- hesaplar: banka açılışı, en düşük gün sonu bakiyesi ~150.000 ₺ olacak şekilde ----------
  banka.sort((a, b) => a.tarih.localeCompare(b.tarih));
  let bakiye = 0, enDusuk = 0;
  banka.forEach(x => { bakiye += x.tl; if (bakiye < enDusuk) enDusuk = bakiye; });
  const acilis = Math.round((150000 - enDusuk) / 1000) * 1000;
  koy('tanimKayitlari', 'hkasa', { tur: 'hesap', ad: 'Kasa', hesapTuru: 'Kasa', paraBirimi: 'TRY', acilis: 25000, tarih: BASLANGIC });
  koy('tanimKayitlari', 'hbanka', { tur: 'hesap', ad: 'Banka', hesapTuru: 'Banka', banka: 'Örnek Bankası', paraBirimi: 'TRY', acilis, tarih: BASLANGIC });

  return v;
}

module.exports = { ornekVeri, BUGUN };

if (require.main === module){
  const v = ornekVeri(), say = {};
  Object.keys(v).forEach(k => { const c = k.split('/')[0]; say[c] = (say[c] || 0) + 1; });
  console.log(say, 'banka açılış', v['tanimKayitlari/hbanka'].data.acilis);
}
