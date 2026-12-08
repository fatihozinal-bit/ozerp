// Testin karşılaştırdığı ölçümler: her biri program içinde (window.__ozerp.hesapla) değerlendirilen bir ifade.
// Sonuçlar test/beklenen.json'daki değerlerle karşılaştırılır (sayılar 2 basamağa yuvarlanır).
// Yeni bir hesap eklendiğinde buraya ölçümü yazın, sonra `node test/calistir.js --guncelle` ile beklenen değeri kaydedip farkı inceleyin.
'use strict';

module.exports = {
  // Özet kartları ekranda göründüğü gibi: [etiket, değer, alt satır]
  'ozet.kartlar': `Array.from(document.querySelectorAll('#ozetCards .card')).map(function(c){
    var t = function(s){ var e = c.querySelector(s); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : ''; };
    return [t('.label'), t('.value'), t('.sub')]; })`,
  'ozet.gider': `ozetGiderGruplari()`,
  'ozet.tahmin': `(function(){ var k = ozetUrunleri().map(ozetUrunKatki), c = toplamla(k, function(x){ return x.top; }), t = ozetTahmin(c, ozetGiderTl()); delete t.kh; return t; })()`,
  'ozet.faturaGelir': `(function(){ var f = ozetFaturaGelir(); return { adet: f.kes.length, tl: f.tl, iadeTl: f.iadeTl, taslakTl: f.taslakTl, net: f.net }; })()`,
  'ozet.kasa': `(function(){ var k = ozetKasa(); return { simdi: k.simdi, nakit: k.nakit, kart: k.kart, hesaplar: k.l.map(function(x){ return [x.ad || (x.h && x.h.ad), x.tl != null ? x.tl : x.bakiye]; }) }; })()`,
  'kapasite.2026-12': `kpHesap('2026-12', kpPlan()).top`,
  'vergi.borclar': `vergiBorclari()`,
  'kdv.2026-10': `(function(){ var k = muhKdvDonem('2026-10'); return { H: k.H, I: k.I, devreden: k.devreden, odenecek: k.odenecek, sonrakiDevreden: k.sonrakiDevreden }; })()`,
  'kdv.2026-11': `(function(){ var k = muhKdvDonem('2026-11'); return { H: k.H, I: k.I, devreden: k.devreden, odenecek: k.odenecek, sonrakiDevreden: k.sonrakiDevreden }; })()`,
  'gelirTablosu.2026-01..11': `(function(){ var G = muhGelirTablosu('2026-01-01', '2026-11-30'), o = {}; Object.keys(G).forEach(function(k){ if (typeof G[k] === 'number') o[k] = G[k]; }); return o; })()`,
  'cari.acikAlacak': `(function(){ var k = faturaKalanlari(), o = {}; state.faturalar.forEach(function(f){ if ((k[f.id] || 0) > 0.005) o[f.musteriId] = (o[f.musteriId] || 0) + k[f.id]; }); return o; })()`,
  'sevkFatura.durum': `(function(){ var d = sevkFaturaVerisi().durum; return { faturasizAdet: d.faturasizAdet, acikTl: d.acikTl, acik: d.acik.length, gecikmis: d.gecikmis.length, acikSip: d.acikSip.length, sevkBekleyen: d.sevkBekleyen, tamam: d.tamam.length }; })()`,
  'stok.miktar': `state.stok.map(function(s){ return [s.id, s.miktar]; }).sort()`,
  'kredi.kalan': `krediler().map(function(k){ return [k.ad, krediKalan(k)]; })`,
  // r437 (A1): kart rozetinin karşılaştırdığı dönemler: bu ay bugüne kadar, geçen ayın aynı günleri
  'ozet.rozet': `(function(){ var kd = ozetKiyasDonemi(), f = function(x){ return { gider: x.gider, fatura: x.fatura, iade: x.iade, kazanc: x.kazanc, fireOran: x.fireOran, adet: x.fn }; };
    return { yazi: kd.yazi, kesimOnce: kd.kesimOnce, yil: kd.yil, bu: f(ozetAyDeger(kd.ay, todayISO())), once: f(ozetAyDeger(kd.once, kd.kesimOnce)), kasaAyBasi: ozetKasaGunleri([muhAySonu(kd.once)])[0] }; })()`,
  // r437 (A2): kartlardaki 12 aylık mini grafiklerin değerleri [ay, gider, fatura, kazanç, fire %, ay sonu kasa]
  'ozet.mini': `(function(){ var a = ozetMiniAylar(), k = ozetKasaGunleri(a.map(muhAySonu)); return a.map(function(x, i){ var v = ozetAyDeger(x, ''); return [x, v.gider, v.fatura, v.kazanc, v.fireOran, k[i]]; }); })()`,
  // r437 (B1): ay sonu tahmin aralığı (son 40 çalışma günü, 5 günlük bloklar, 2.000 deneme, sabit tohum)
  'ozet.tahminAralik': `(function(){ var c = toplamla(ozetUrunleri().map(ozetUrunKatki), function(x){ return x.top; }), R = ozetTahminAralik(ozetTahmin(c, ozetGiderTl()));
    return { taban: R.taban, ornekGun: R.ornekGun, merkez: R.merkez, yeterli: R.yeterli, gerceklesen: R.gerceklesen, planAy: R.planAy, kalanGun: R.kalanGun, kalanSa: R.kalanSa,
      kalanUretim: R.kalanUretim, uretim: R.uretim, planOlasilik: R.planOlasilik, faturaNet: R.faturaNet, sevkTl: R.sevkTl, sevkAdet: R.sevkAdet, gider: R.gider,
      kalanGider: R.kalanGider, kalanGiderL: R.kalanGiderL, net: R.net }; })()`,
  // r437 (B2): 13 haftalık nakit projeksiyonu [hafta başı, giriş, çıkış, hafta sonu bakiye]
  'ozet.nakit13': `(function(){ var N = ozetNakit13(); return { bas: N.bas, esik: N.esik, enDusuk: N.enDusuk, giris: N.giris, cikis: N.cikis, son: N.son, tur: N.tur, suphe: N.suphe.length,
    hafta: N.H.map(function(h){ return [h.bas, h.giris, h.cikis, h.bakiye]; }) }; })()`,
  // r437 (B3): müşterinin ödeme alışkanlığı (kapanmış faturalar, tutarla ağırlıklı)
  'cari.odemeAliskanligi': `(function(){ var a = cariOdemeAliskanligi(), o = {}; Object.keys(a).sort().forEach(function(id){ var c = a[id];
    o[id] = { n: c.n, ortGun: c.ortGun, ortGecikme: c.ortGecikme, yeni: [c.yeni.n, c.yeni.ortGecikme], eski: [c.eski.n, c.eski.ortGecikme], kotulesme: c.kotulesme }; }); return o; })()`,
  // r437: yeni uyarılar (ödeme gecikmesi kötüleşen müşteri, nakit projeksiyonu eşik altı)
  'uyari.r437': `(function(){ var l = [], e = function(sev, t, tab, id){ l.push([sev, t, tab, id]); }; odemeAliskanlikUyarilari(e); nakit13Uyarisi(e); return l; })()`,
  // r437 (C2): kazanç şelalesi (kesilen fatura → iade, maaş, kira, malzeme, enerji, diğer gider → kazanç)
  'ozet.selale': `ozetSelaleVeri(ozetFaturaGelir(), ozetGiderKayitlari())`
};
