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
  // r461: dönem şeridi ekranda göründüğü gibi ([dönem, yazı]), her dönemin çalışma günü (plan iş günü, geçen, çalışılan, kayıtsız iş günü,
  // hafta sonu / tatilde çalışılan, bugün dahil kalan) ve bu ayın gün gün adedi ve ₺ karşılığı (pencerede gösterilen)
  'ozet.serit': `(function(){
    var hucre = Array.from(document.querySelectorAll('#ozetDonemSeritIc .os-h')).map(function(h){ return [h.dataset.ozetdetay, h.innerText.replace(/\\s+/g, ' ').trim()]; });
    var gun = {}; ozetSeritDonemler().forEach(function(D){ var C = ozetCalismaGunu(D); gun[D.k] = { bas: D.bas, bit: D.bit, toplam: C.toplam, gecen: C.gecen, calisilan: C.calL.length, eksik: C.eksik, planDisi: C.planDisi, kalan: C.kalan }; });
    var D = ozetSeritDonemler()[4], v = ozetUretimKovala(function(g){ return g; }, D.bas, D.bit);
    return { hucre: hucre, gun: gun, buAy: Object.keys(v).sort().map(function(g){ return [g, v[g].adet, v[g].tl]; }) }; })()`,
  'ozet.tahmin': `(function(){ var k = ozetUrunleri().map(ozetUrunKatki), c = toplamla(k, function(x){ return x.top; }), t = ozetTahmin(c, ozetGiderTl()); delete t.kh; return t; })()`,
  'ozet.faturaGelir': `(function(){ var f = ozetFaturaGelir(); return { adet: f.kes.length, tl: f.tl, iadeTl: f.iadeTl, taslakTl: f.taslakTl, net: f.net }; })()`,
  'ozet.kasa': `(function(){ var k = ozetKasa(); return { simdi: k.simdi, nakit: k.nakit, kart: k.kart, hesaplar: k.l.map(function(x){ return [x.ad || (x.h && x.h.ad), x.tl != null ? x.tl : x.bakiye]; }) }; })()`,
  'kapasite.2026-12': `kpHesap('2026-12', kpPlan()).top`,
  // r485: Kâr Durumu: ay ay [ay, gelir, gider, amortisman, vergi, net, toplam], plan, başabaş faturası; bugünkü durum satır satır; r486: "Güncel" (başından
  // bugüne) ve geçen ay sonuna kadar gider grupları ile kasadan geçen para
  'karDurumu': `(function(){
    var V = kzVeri(), D = kzDurum(), f = function(x){ return [x.ay, x.gelir, x.gider, x.amort, x.vergi, x.net, x.toplam]; };
    var don = function(d){ var K = kzKasa(V, d), I = kzIs(V, d); return { net: I.net, gider: I.g, kasa: { bas: K.bas, son: K.son, once: K.v0, sonra: K.v1, kur: K.kur, l: K.l.map(function(x){ return [x.ad, x.tl]; }) } }; };
    return { ay: V.n, guncel: f(V.simdi), gecmis: V.G.map(f), bu: f(V.B), ileri: V.L.map(f), plan: V.P.map(f), basabas: V.bas,
      durum: { l: D.l.map(function(x){ return [x.ad, x.tl]; }), net: D.net, kredi: D.kredi, sonra: D.sonra, stok: D.stok, sevk: D.sevk }, bugun: don('bugun'), tam: don('tam') }; })()`,
  // r481: kaç günlük iş var. Gövde A'ya geçici olarak çubuk ölçüsü ve hammadde girişleri verilir: 1000 kg geldi, sonra 90 boy sayıldı, ertesi gün 3 m'lik 20 çubuk geldi
  'kapasite.kacGunlukIs': `(function(){ var st = state.stok, sp = state.siparisler;
    try { state.stok = st.map(function(s){ return s.id === 's1' ? Object.assign({}, s, { hamProfil: 'yuvarlak', hamA: 28.4, hamB: 0, hamMalzeme: '316Ti paslanmaz', yogunluk: 0, cubukBoy: 1000, parcaBoy: 37, alinPayi: 0, kesmePayi: 3, ucFire: 0 }) : s; });
      var h = function(o){ var r = kdIsSatir(Object.assign({ urun: 's1' }, o), kpPlan(), '10'); return { boy: r.boy, adet: r.adet, kg: r.kg, gun: r.gun, gunBoy: r.gunBoy, gunTam: r.gunTam, bit: r.bit, eksik: r.eksik.join(), boydan: r.g.boydan, makine: r.g.makine, gunluk: r.g.gunluk }; };
      var siparis = h({}); state.siparisler = [];
      return { siparisten: siparis, bos: h({}), adet: h({ miktar: 5000, birim: 'adet' }), boy: h({ miktar: 100, birim: 'boy' }), kg: h({ miktar: 1000, birim: 'kg' }), ton: h({ miktar: '1', birim: 'ton' }), altigen: h({ miktar: 1000, birim: 'kg', sekil: 'hex', a: '32' }), ucMetre: h({ miktar: 1000, birim: 'kg', boyMm: 3000 }), makine: h({ miktar: 1000, birim: 'kg', makine: 4 }), elle: h({ miktar: 5000, birim: 'adet', makine: 2, gunluk: '200' }), kayitsiz: h({ urun: '', miktar: 1000, birim: 'adet', gunluk: '80' }), olcusuz: h({ miktar: 1000, birim: 'kg', sekil: 'boru' }) };
    } finally { state.stok = st; state.siparisler = sp; } })()`,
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
  'ozet.selale': `ozetSelaleVeri(ozetFaturaGelir(), ozetGiderKayitlari())`,
  // r438 (A3): bugüne düşen plan (Aylık Kapasite) ve dün akşamına kadarki üretim
  'ozet.planPay': `(function(){ var P = ozetPlanPay(), t = ozetTahmin(toplamla(ozetUrunleri().map(ozetUrunKatki), function(x){ return x.top; }), 0); return { P: P, ciroOnce: t.ciroOnce, oran: P && P.planGecen ? t.ciroOnce / P.planGecen : null }; })()`,
  // r438 (C1): başabaş noktası (sabit gider ÷ katkı oranı), geçiş günü tahmini
  'ozet.basabas': `(function(){ var B = ozetBasabas(); return { sabitL: B.sabitL, sabit: B.sabit, degisken: B.degisken, kalanSabit: B.kalanSabit, F: B.F, fatura: B.fatura, ayL: B.ayL, vOran: B.vOran, katki: B.katki,
    bas: B.bas, oran: B.oran, gecildi: B.gecildi || null, tahminAy: B.tahminAy, tahminGecis: B.tahminGecis || null, tahminP10: B.tahminP10, tahminP90: B.tahminP90, gercek: B.gercek }; })()`,
  // r438 (C4): son 12 ayın müşteri yoğunlaşması ve ABC (müşteri, ürün)
  'ozet.yogunlasma': `(function(){ var Y = musteriYogunlasma(); return { basAy: Y.basAy, bitAy: Y.bitAy, top: Y.top, ilk3: Y.ilk3, m: Y.m.map(function(x){ return [x.id, x.tl, x.pay, x.sinif, x.n]; }), u: Y.u.map(function(x){ return [x.ad, x.tl, x.miktar, x.sinif]; }) }; })()`,
  // r438 (C5): son 90 günün arızaları, MTBF / MTTR ve 12 haftalık OEE (ya da kullanılabilirlik)
  'makine.guvenilirlik': `state.makineler.map(function(m){ var G = makineGuvenilirlik(m.id); return [m.ad, G.n, G.durusDk, G.calismaDk, G.mtbfSa, G.mttrSa, G.olcu, G.hafta.map(function(w){ return w[G.olcu]; })]; })`,
  // r438 (C6): üretim takvimi (12 hafta): haftanın günü ortalaması, en düşük günler, gün gün oran
  'ozet.takvimIsi': `(function(){ var T = ozetTakvimIsi(); return { bas: T.bas, planVar: T.planVar, pazar: T.pazar, hgOrt: T.hgOrt, dusuk: T.dusuk.map(function(x){ return [x.g, x.oran, x.durusDk]; }),
    gunler: T.gunler.map(function(x){ return [x.g, Math.round(x.tl), x.oran == null ? null : Math.round(x.oran * 1000) / 1000, x.tatil || '']; }) }; })()`,
  // r438 (C7): olağandışı hareketler (modifiye z-skor > 3,5)
  'uyari.olaganDisi': `olaganDisiHesap().map(function(x){ return [x.tur, x.ad, x.ay || x.g || '', x.x, x.med, x.z, x.metin]; })`,
  // r438 (C8): teslimat performansı (son 3 ay, önceki 3 ay, ay ay)
  'ozet.teslimat': `(function(){ var T = teslimatPerformansi(), f = function(o){ return { n: o.n, z: o.z, oran: o.oran, sure: o.sure, gec: o.gec }; }; return { son3: f(T.son3), onceki3: f(T.onceki3), acikGec: T.acikGec.length, aylar: T.aylar }; })()`,
  // r438 (B5): stok kaç gün yeter (60 günlük üretime sarf hızı, temin süresi, açık satınalma)
  'stok.yeterlilik': `stokYeterlilik().map(function(r){ return [r.s.id, r.gunluk, r.mik, r.gun, r.temin, r.zMik, r.gunY, r.durum]; })`,
  // r438: yeni uyarılar (olağandışı, stok bitiyor, müşteri yoğunlaşması)
  'uyari.r438': `(function(){ var l = [], e = function(sev, t, tab, id){ l.push([sev, t, tab, id]); }; olaganDisiUyarilari(e); stokYeterlilikUyarilari(e); musteriYogunlasmaUyarisi(e); return l; })()`,
  // r439 (B4): Aylık grafiğin 3 aylık eğilim tahmini (sönümlü Holt; fatura € bazında, bugünkü kurla ₺)
  'ozet.aylikTahmin': `(function(){ var T = ozetAylikTahminVeri(), f = function(t){ return t ? { yontem: t.yontem, n: t.n, m: t.m ? [t.m.a, t.m.b, t.m.f] : null, l: t.l.map(function(x){ return [x.h, x.orta, x.alt, x.ust]; }) } : null; };
    return { aylar: T.aylar, adet: f(T.adet), fatura: f(T.fatura) }; })()`,
  // r439 (C9): SPC — her parça / karakteristik için ortalama, σ (kısa / uzun), kontrol sınırları, Cpk / Ppk, sinyaller
  'kalite.spc': `(function(){ var o = {}; state.stok.filter(function(s){ return (s.kontrolPlani || []).length; }).forEach(function(s){ s.kontrolPlani.forEach(function(p){
    var N = spcNoktalar(s.id, p.karakteristik); if (N.length < 2){ o[s.id + '|' + p.karakteristik] = N.length; return; } var S = spcHesap(N);
    o[s.id + '|' + p.karakteristik] = { n: S.n, ort: S.ort, sk: S.sk, su: S.su, ucl: S.ucl, lcl: S.lcl, cpk: S.cpk, ppk: S.ppk, disari: S.disari, seri: S.seri.length, seriN: S.seriN || 0, seriYon: S.seriYon || 0, tolDis: S.tolDis }; }); }); return o; })()`,
  // r439 (C3): nakit dönüşüm süresi (ay sonları + bugün): alacak, borç, stok günleri
  'finans.nakitDonusum': `nakitDonusumSeri().map(function(x){ return [x.gun, x.alacak, x.satis, x.borc, x.alim, x.stok, x.cikis, x.dso, x.dpo, x.dio, x.ccc]; })`,
  // r439 (D2): veri sağlığı kontrolleri (ad, bulunan sayısı)
  'veri.saglik': `veriSagligi().map(function(k){ return [k.ad, k.n]; })`,
  // r439 (D3, D5, A4): geçici hedef / bütçe / TÜFE ile (ölçümden sonra eski ayar geri konur)
  'ozet.hedef': `(function(){ var eski = state.config; try {
    state.config = Object.assign({}, eski, { hedefler: { '2026-12': { uretim: 1900000, fatura: 1500000, gider: 1000000 } }, giderButce: { 'Elektrik': 20000, 'Kira': 50000 }, tufe: { '2026-09': 2.1, '2026-10': 2.5, '2026-11': 0.9 } });
    var D = hedefDurum(), l = [], e = function(sev, t, tab, id){ l.push([sev, t, tab, id]); }; hedefUyarilari(e);
    var kd = ozetKiyasDonemi();
    return { satir: D.satir.map(function(s){ return [s.ad, s.gercek, s.tahmin, s.hedef]; }), tur: D.tur, uyari: l, planPay: ozetPlanPay(), basabasHedef: ozetBasabas().hedef,
      tufe: [tufeKat('2026-10', '2026-12'), tufeKat('2025-12', '2026-12'), tufeKat('2026-09', '2026-11')], reel: ozReelSatirlar(kd, 344480, 345575, 353960) };
  } finally { state.config = eski; } })()`,
  // r439 (D6, D4, D7): sabah özeti metni, e-İrsaliye eşiği, rol düzenleri
  'ozet.sabah': `sabahOzetiMetin(sabahOzetiVeri())`,
  'ozet.eIrsaliye': `eIrsaliyeDurum()`,
  'ozet.rolDuzen': `['Yönetici', 'Muhasebe', 'Planlama', 'Operatör', 'Kalite', 'Satış'].map(function(r){ var k = ozetRolAnahtar(r); return [r, k, ozetRolDuzen(k).gizli]; })`,
  // r439: yeni uyarılar (SPC, e-İrsaliye eşiği; hedef uyarısı ozet.hedef'te)
  'uyari.r439': `(function(){ var l = [], e = function(sev, t, tab, id){ l.push([sev, t, tab, id]); }; spcUyarilari(e); eIrsaliyeUyarisi(e); hedefUyarilari(e); return l; })()`,
  // r440 (D5): TCMB EVDS'den gelen TÜFE (tufeResmi) ile elle girilenin (tufe) birleşimi: elle girilen ay öncelikli, eksik ay son bilinen oranla
  'ozet.tufe': `(function(){ var eski = state.config; try {
    state.config = Object.assign({}, eski, { tufeResmi: { '2026-08': 1.5, '2026-09': 2.0, '2026-10': 2.4, '2026-11': 0.85 }, tufe: { '2026-10': 2.5, '2026-12': '' } });
    return { tablo: tufeTablo(), kat: [tufeKat('2026-08', '2026-11'), tufeKat('2026-10', '2026-12'), tufeKat('2026-06', '2026-09')], oran: [tufeOran('2026-10'), tufeOran('2026-12'), tufeOran('2026-07')] };
  } finally { state.config = eski; } })()`,
  // r441: kredi / leasing faizi Özet giderinde; Özet kazancı → gelir tablosu köprüsü (fark = stoğa giren hammadde + tahmini maaş/kira + diğer)
  'ozet.krediFaiz': `ozetKrediFaizGiderleri().map(function(x){ return [x.tarih, x.tur, Math.round(x.tl * 100) / 100]; })`,
  'ozet.kazancMuhasebe': `(function(){ var fk = ozetFaturaGelir(), V = ozetKazancMuhasebeVeri(fk.net - ozetGiderTl()); return V && { kaz: Math.round(V.kaz), stok: Math.round(V.stok), tah: Math.round(V.tah), faiz: Math.round(V.faiz), diger: Math.round(V.diger), donemKar: Math.round(V.donemKar) }; })()`,
  // r442: ay sonu kâr tahmini adım adım — gelir (kesilen fatura + sevk + elimizdeki mamul stok + kalan üretim) → gider → FAVÖK → amortisman
  // → kurumlar vergisi → net kâr; KDV (ödenecek / devreden, geri gelen); kasaya etkisi; kalan üretimin ürün ürün adedi
  'ozet.aySonuKar': `(function(){ var c = toplamla(ozetUrunleri().map(ozetUrunKatki), function(x){ return x.top; }), R = ozetTahminAralik(ozetTahmin(c, ozetGiderTl())), K = R.kdv;
    return { tabanTl: R.tabanTl, stokTl: R.stokTl, stokAdet: R.stokAdet, gelir: R.gelir, giderTop: R.giderTop, favok: R.favok.p50, amort: R.amort, amortKaynak: R.amortKaynak, vergiOncesi: R.vergiOncesi.p50,
      vergiZincir: R.vergiZincir, vergi: R.vergi, net: R.net, kasa: R.kasa, kalanAdet: R.kalanAdet, urunAdet: R.urunAdet.map(function(x){ return [x.ad, x.adet, x.tl]; }),
      kdv: { H0: K.H0, I0: K.I0, dev: K.dev, oran: K.oran, Hek: K.Hek, Iek: K.Iek, odenecek: K.odenecek, devSonra: K.devSonra, geriGelen: K.geriGelen, kasada: K.kasada, sonGun: K.sonGun } }; })()`,
  // r442: örnek veride mamul stok ve sabit kıymet yok; geçici olarak (ölçümden sonra geri konur) stok 380 / 120 / 640 adet ve
  // (a) 15.03.2026'da ₺1.500.000'lık 10 yıllık sabit kıymet kartı, (b) kart yokken makine kartında ₺1.200.000 alış bedeli, 60 ay amortisman
  'ozet.aySonuKarStoklu': `(function(){ var eS = state.stok, eT = state.tanimKayitlari, eM = state.makineler; try {
    var m = { s1: 380, s2: 120, s3: 640 }; state.stok = eS.map(function(s){ return m[s.id] != null ? Object.assign({}, s, { miktar: m[s.id] }) : s; });
    var olc = function(){ var c = toplamla(ozetUrunleri().map(ozetUrunKatki), function(x){ return x.top; }), R = ozetTahminAralik(ozetTahmin(c, ozetGiderTl()));
      return { stok: R.stokL.map(function(x){ return [x.ad, x.q, x.tl]; }), tabanTl: R.tabanTl, favok: R.favok.p50, amort: R.amort, amortKaynak: R.amortKaynak, vergiZincir: R.vergiZincir, vergi: R.vergi.p50, net: R.net.p50, kasa: R.kasa,
        kdvHek: R.kdv.Hek, kdvOdenecek: R.kdv.odenecek, basabasTahmin: ozetBasabas().tahminAy, urunler: ozetAySonuUrunler(R).map(function(x){ return [x.ad, x.stok, Math.round(x.uretim)]; }) }; };
    state.tanimKayitlari = eT.concat([{ id: 'skTest', tur: 'sabitKiymet', ad: 'Dik işlem merkezi', hesap: '253', alisTarihi: '2026-03-15', bedel: 1500000, omurYil: 10, yontem: 'Normal', giderHesap: '730', makineId: 'm3', satisTarihi: '' }]);
    var a = olc(); state.tanimKayitlari = eT;
    state.makineler = eM.map(function(x){ return x.id === 'm3' ? Object.assign({}, x, { alisBedeliTl: 1200000, amortismanAy: 60, alisTarihi: '2026-03-15' }) : x; });
    return { sabitKiymet: a, makineKarti: olc() };
  } finally { state.stok = eS; state.tanimKayitlari = eT; state.makineler = eM; } })()`,
  // r445: ay sonu tahmininin kaynak sayfaları (her satırın "nasıl hesaplandı, veri nereden" sayfası): başlık, formül kutusu, tablo satır sayısı, belge bağlantıları
  'ozet.tahminSayfalar': `(function(){ var R = ozetTahminVeri().R, o = {};
    ['net', 'gelir', 'fatura', 'sevk', 'stok', 'uretim', 'gider', 'kalangider', 'favok', 'amort', 'vergi', 'kdv', 'kasa'].concat(ozetAySonuUrunler(R).map(function(x){ return 'urun:' + x.key; })).forEach(function(k){
      var d = ozetTahminSayfa('tahmin-' + k), e = document.createElement('div'); e.innerHTML = d.h; var f = e.querySelector('.oz-formul');
      o[k] = { t: d.t, formul: f ? f.textContent.replace(/\\s+/g, ' ').trim() : '', satir: e.querySelectorAll('tbody tr').length,
        belge: Array.prototype.map.call(e.querySelectorAll('a[href^="#"]'), function(a){ return a.getAttribute('href'); }).filter(function(h){ return h.indexOf('/') > 0; }).length };
    });
    return o; })()`,
  // r450: 4 kalemli yatırım faturası (kompresör) geçici olarak eklenir (ölçümden sonra geri konur): (a) kart yokken 4 kalem kartsız ve Özet amortismanında;
  // (b) makine kartından tek kart açılmışken (bedel toplamdan 0,03 ₺ farklı, kaynak yok) 4 kalem o karta toplamdan eşleşir, kartsız kalmaz, Özet'te bir kez sayılır
  'sabitKiymet.toplamEslesme': `(function(){ var eT = state.tanimKayitlari, eA = state.alisFaturalari; try {
    state.alisFaturalari = eA.concat([{ id: 'afSk', faturaNo: 'AF-SK-1', tedarikciId: 't1', tarih: '2026-10-23', faturaTipi: 'Alış', giderTuru: 'Yatırım (makine)', paraBirimi: 'TRY', dovizKuru: 1, kur: 52.4,
      araToplam: 2984.73, kdvOrani: 20, kdvTutar: 596.95, genelToplam: 3581.68, belgeTutar: { araToplam: 156400, kdvOrani: 20, kdvTutar: 31280, genelToplam: 187680 }, kalemli: true,
      kalemler: [{ ad: 'Kompresör', miktar: 1, tutar: 79440 }, { ad: 'Kurutucu', miktar: 1, tutar: 29790 }, { ad: 'Hava tankı', miktar: 1, tutar: 39720 }, { ad: 'Filtre', miktar: 1, tutar: 7450 }] }]);
    var olc = function(){ var e = skEslestir(), A = ozetAySonuAmortisman('2026-12');
      return { kartsiz: e.kartsiz.map(function(a){ return [a.ad, a.bedel]; }), fark: e.fark.length, grup: e.adaylar.filter(function(a){ return a.grup; }).map(function(a){ return [a.ad, a.kart.id, a.grup.adet, a.grup.top]; }),
        amort: A.l.map(function(x){ return [x.ad, x.tl]; }), amortTl: A.tl }; };
    var kartYok = olc();
    state.tanimKayitlari = eT.concat([{ id: 'skKomp', tur: 'sabitKiymet', ad: 'Kompresör (makineden)', hesap: '253', alisTarihi: '2026-10-23', bedel: 156400.03, omurYil: 15, yontem: 'Normal', giderHesap: '730', makineId: 'm1', satisTarihi: '', not_: 'Makineden aktarıldı' }]);
    return { kartYok: kartYok, makineKarti: olc() };
  } finally { state.tanimKayitlari = eT; state.alisFaturalari = eA; } })()`,
  // r452 (kullanıcı: "özette uyarılarda tamamladığım şeyler hâlâ görünüyor: eylül SGK, geçici vergi, ekim muhtasar, KDV"): vergi / SGK uyarıları
  // (vergiUyarilari + takvimUyarilari) ve Beyan rehberi kartları; kayıtlar geçici olarak değiştirilir, ölçümden sonra geri konur.
  // isaretli: Takvim / Beyan rehberi'nde "Yapıldı" denen dönem uyarılmaz · kurus: 0,40 ₺ eksik ödeme ödendi sayılır · eksik: 5.000 ₺ eksik ödeme
  // "Eksik ödeme" (uyarı), Yapıldı denince kalkar · yanlisDonem: Ekim KDV ödemesi Kasım'a girilmiş, Ekim'in uyarısı bunu söyler
  // (r453'ten beri: eksik ödeme de ödendi sayılır, kart farkı gösterir; Kasım'a girilen ödeme tarihinden Ekim'e sayılır, uyarı yok)
  'uyari.vergiYapildi': `(function(){ var eT = state.tanimKayitlari; try {
    var uy = function(){ var l = [], e = function(sev, t, tab, id){ l.push([sev, t, tab, id]); }; vergiUyarilari(e); takvimUyarilari(e); return l; };
    var kart = function(ay){ return beyanKartlari(ay).map(function(o){ return [o.k, o.durum.c, o.durum.y, o.dugme.join('').indexOf('data-byisaret') > -1]; }); };
    var isaret = function(a){ return { id: 'tk-' + a, tur: 'takvimIsaret', anahtar: a, baslik: a, sonGun: '', yapildi: true, isaretTarihi: '2026-12-01', isaretleyen: 'Test', olusturma: '2026-12-01T09:00:00.000Z' }; };
    var kdvEkim = function(v){ return v.tur === 'vergiOdeme' && v.kalem === 'KDV' && v.donem === '2026-10'; }, kdvDegis = function(f){ return eT.map(function(v){ return kdvEkim(v) ? Object.assign({}, v, f(v)) : v; }); };
    var r = { once: uy(), kartOnce: { '2026-09': kart('2026-09'), '2026-10': kart('2026-10') } };
    state.tanimKayitlari = eT.concat(['sgk:2026-09', 'muhtasar:2026-10', 'sgk:2026-10'].map(isaret));
    r.isaretli = uy(); r.kartIsaretli = { '2026-09': kart('2026-09'), '2026-10': kart('2026-10') };
    state.tanimKayitlari = kdvDegis(function(v){ return { tutar: v.tutar - 0.4 }; }); r.kurus = uy();
    state.tanimKayitlari = kdvDegis(function(v){ return { tutar: v.tutar - 5000 }; }); r.eksik = uy(); r.kartEksik = kart('2026-10');
    state.tanimKayitlari = state.tanimKayitlari.concat([isaret('kdv:2026-10')]); r.eksikIsaretli = uy(); r.kartEksikIsaretli = kart('2026-10');
    state.tanimKayitlari = kdvDegis(function(){ return { donem: '2026-11' }; }); r.yanlisDonem = uy();
    return r;
  } finally { state.tanimKayitlari = eT; } })()`,
  // r453 (kullanıcı: "yapıldı dememe ne gerek var, zaten işlem yapmışım"): ödeme programın neresine girildiyse dönem kendiliğinden kapanır.
  // tarihDonem: Ekim KDV ödemesi (26.11) "Kasım" seçilerek girilmiş → ödeme tarihinden Ekim'e sayılır · eskiDonem: "Eylül" seçilmiş (Ekim'den sonra
  // ödenmiş) → yeniden atanmaz, Ekim uyarılır, ipucu var · gider / odeme / defter / kod: vergiOdeme yok, ödeme Giderler'de, Kasa & Banka › Ödemeler'de,
  // Hesap Defteri'nde, banka koduyla → kapalı · takip: ilk bordro Kasım → Eylül / Ekim SGK ve muhtasar sorulmaz · metin: yazıdan kalem ve dönem
  'uyari.vergiIzi': `(function(){ var eT = state.tanimKayitlari, eG = state.giderler, eO = state.odemeler; try {
    var uy = function(){ var l = [], e = function(sev, t, tab, id){ l.push([sev, t, tab, id]); }; vergiUyarilari(e); takvimUyarilari(e); return l; };
    var kart = function(ay, k){ var o = beyanKartlari(ay).filter(function(x){ return x.k === k; })[0]; return o ? [o.durum.c, o.durum.y, o.dugme.join('').indexOf('data-byisaret') > -1] : null; };
    var tk = function(a){ var o = takvimOgeleri('2026-01-01', '2027-03-31').filter(function(x){ return x.anahtar === a; })[0]; return o ? [!!o.oto, o.oto || '', !!o.borc] : null; };
    var kdvEkim = function(v){ return v.tur === 'vergiOdeme' && v.kalem === 'KDV' && v.donem === '2026-10'; };
    var ekim = eT.filter(kdvEkim)[0], kdvsiz = eT.filter(function(v){ return !kdvEkim(v); });
    var g = function(tur, aciklama, tarih, tl){ return { id: 'gT' + tarih + tur.length, tarih: tarih, tur: tur, aciklama: aciklama, belgeTuru: 'Dekont', belgeNo: '', cariId: '', paraBirimi: 'TRY', belgeTutar: tl, belgeKdv: 0, dovizKuru: 1,
      tutar: tl, kdvOrani: 0, kdvTutar: 0, kur: 1, makineId: '', odemeDurumu: 'Ödendi', odeyenOrtak: '', hesapId: 'hbanka', tekrar: 'Hayır', donemAy: 1, donemBaslangic: '' }; };
    var r = { ekimTutar: ekim.tutar };
    state.tanimKayitlari = eT.map(function(v){ return kdvEkim(v) ? Object.assign({}, v, { donem: '2026-11' }) : v; });
    r.tarihDonem = { donem: vergiOdemeDonem(state.tanimKayitlari.filter(function(v){ return v.id === ekim.id; })[0]), uy: uy(), kart: kart('2026-10', 'kdv'), tk: tk('kdv:2026-10') };
    state.tanimKayitlari = eT.map(function(v){ return kdvEkim(v) ? Object.assign({}, v, { donem: '2026-09' }) : v; });
    r.eskiDonem = uy().filter(function(x){ return /KDV/.test(x[1]); });
    state.tanimKayitlari = kdvsiz; r.kayitsiz = uy().filter(function(x){ return /KDV/.test(x[1]); });
    state.giderler = eG.concat([g('Vergi / harç', 'Ekim KDV ödemesi', '2026-11-26', ekim.tutar), g('Maaş', 'Kasım maaşları (SGK işveren payı dahil)', '2026-11-30', 500000)]);
    r.gider = { uy: uy(), kart: kart('2026-10', 'kdv'), tk: tk('kdv:2026-10'), sgkKasim: vergiDisOdemeIzi('SGK primleri', '2026-10').length };
    state.giderler = eG;
    state.odemeler = eO.concat([{ id: 'odT1', cariId: '', tarih: '2026-11-26', belgeTutar: 81000, paraBirimi: 'TRY', dovizKuru: 1, tutar: 81000, yontem: 'Havale / EFT', hesapId: 'hbanka', aciklama: 'MUHSGK Ekim 2026' },
      { id: 'odT2', cariId: '', tarih: '2026-11-26', belgeTutar: ekim.tutar, paraBirimi: 'TRY', dovizKuru: 1, tutar: ekim.tutar, yontem: 'Havale / EFT', hesapId: 'hbanka', aciklama: 'GIB VERGI ODEMESI 0015 2026/10' }]);
    r.odeme = { uy: uy(), muhtasar: kart('2026-10', 'muhtasar'), kdv: kart('2026-10', 'kdv'), tk: tk('muhtasar:2026-10') };
    state.odemeler = eO;
    state.tanimKayitlari = kdvsiz.concat([{ id: 'vgT1', tur: 'virgo', tarih: '2026-10-30', hareket: 'Harcama', odeyen: '', kaynak: 'Otomatik', kategori: 'Resmî & finans', aciklama: 'Eylül SGK primi', belgeNo: '', odemeSekli: 'Banka / EFT', durum: 'Ödendi', vade: '', paraBirimi: '₺', tutarTuru: 'KDV hariç', tutar: 92000, kdvOrani: '0', fatura: 'Otomatik', kur: '' }]);
    r.defter = { uy: uy().filter(function(x){ return /2026-09/.test(x[3]); }), kart: kart('2026-09', 'sgk'), tk: tk('sgk:2026-09') };
    state.tanimKayitlari = eT.concat([{ id: 'brT1', tur: 'bordro', ay: '2026-11', calisanlar: [] }]);
    r.takip = { uy: uy(), sgk09: tk('sgk:2026-09'), kart: kart('2026-10', 'sgk'), bordro: kart('2026-10', 'bordro') };
    state.tanimKayitlari = eT;
    r.metin = [['Ekim SGK', '2026-10-30'], ['Aralık SGK primi', '2027-01-20'], ['Geçici vergi 3. dönem', '2026-11-17'], ['Kurumlar geçici 2026/2', '2026-08-17'], ['Geçici vergi 09/2026', '2026-11-17'], ['Elektrik faturası KDV dahil', '2026-11-10'],
      ['MUHSGK', '2026-11-26'], ['KDV 2 tevkifat Ekim', '2026-11-26'], ['Muhasebeci ücreti KDV', '2026-11-05'], ['ABC Ltd fatura ödemesi KDV', '2026-11-05'], ['Eylül maaş SGK prim ödemesi', '2026-10-31'],
      ['Damga vergisi Kasım', '2026-12-26'], ['Ekim KDV', '2026-12-01']].map(function(a){ var n = vergiMetinNorm(a[0]);
      return [a[0]].concat(vergiMetinKalemleri(n).map(function(k){ return k + ' ' + vergiMetinDonem(n, k, a[1]); })); });
    return r;
  } finally { state.tanimKayitlari = eT; state.giderler = eG; state.odemeler = eO; } })()`
};
