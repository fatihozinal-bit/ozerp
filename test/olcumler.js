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
  'kredi.kalan': `krediler().map(function(k){ return [k.ad, krediKalan(k)]; })`
};
