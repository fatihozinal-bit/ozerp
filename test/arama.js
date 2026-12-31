// r500: her yerde arama (belgelerin satırları dahil) ve sağda açılan kayıt görünümü (m29_fis).
'use strict';
const { gecmisAc } = require('./gezinme');

// Örnek veride olmayan türler: yalnız sayfanın belleğine eklenir, sonunda eski listeler geri konur
const EK = {
  teklifler: [{ id: 'atk1', teklifNo: 'TKL-9001', revizyon: 1, musteriId: 'c1', tarih: '2026-11-20', gecerlilik: '2026-12-20', durum: 'Onaylandı', paraBirimi: 'USD', toplam: 1500, kalemler: [{ stokId: 's1', ad: 'Gövde A', miktar: 100, birim: 'adet', birimFiyat: 15, iskonto: 10, kdvOrani: 20, tutar: 1500, aciklama: 'siyah eloksal kaplama' }] }],
  lotlar: [{ id: 'alt1', lotNo: 'LOT-9001', heatNo: 'H7781', stokId: 'h1', cariId: 't1', tarih: '2026-11-01', gelenMiktar: 500, kalan: 120, birim: 'kg', kaliteDurum: 'Kabul' }],
  satinalmaSiparisleri: [{ id: 'asa1', no: 'SAS-9001', tedarikciId: 't1', tarih: '2026-11-10', termin: '2026-11-25', durum: 'Onaylandı', toplam: 950, kalemler: [{ stokId: 'h1', ad: 'Ø40 St52 çubuk', miktar: 1000, birim: 'kg', birimFiyat: .95, tutar: 950, teslimAlinan: 500 }], kabuller: [] }],
  satinalmaTalepleri: [{ id: 'ata1', no: 'TLP-9001', stokId: 'h2', miktar: 300, tarih: '2026-11-05', ihtiyacTarihi: '2026-11-30', neden: 'Stok azaldı', durum: 'Bekliyor', teklifler: [{ tedarikciId: 't1', birimFiyat: 1.1, paraBirimi: 'EUR', teslimGun: 7, not_: 'nakliye dahil' }] }],
  irsaliyeler: [{ id: 'air1', no: 'IRD-9001', resmiNo: 'IRS2026000009001', tip: 'Satış irsaliyesi', cariId: 'c2', tarih: '2026-12-01', durum: 'Sevk edildi', plaka: '34 XYZ 123', kaynakDepo: 'Mamul', kalemler: [{ stokId: 's2', ad: 'Kapak B', miktar: 40, birim: 'adet', lotNo: 'L-9' }] }],
  satisIadeleri: [{ id: 'asi1', no: 'SIR-9001', cariId: 'c1', tarih: '2026-12-02', neden: 'Ölçü hatası', faturaId: 'f0169', araToplam: 100, kdvOrani: 20, kdvTutar: 20, genelToplam: 120, kalemler: [{ stokId: 's1', ad: 'Gövde A', miktar: 10, birimFiyat: 10, tutar: 100 }] }],
  isemirleri: [{ id: 'aie1', isEmriNo: 'IE-9001', siparisId: 'sp0040', musteriId: 'c1', stokId: 's1', urunAdi: 'Gövde A', planlanan: 500, tarih: '2026-12-01', termin: '2026-12-20', durum: 'Açık', lotNo: 'LOT-9001' }],
  muhasebeFisleri: [{ id: 'amf1', no: 'MF-9001', tarih: '2026-12-03', tur: 'Mahsup', aciklama: 'Düzeltme', satirlar: [{ hesap: '780', aciklama: 'EFT masrafı aralık', borc: 125.5, alacak: 0 }, { hesap: '102', aciklama: 'Banka', borc: 0, alacak: 125.5 }] }],
  fasonSiparisleri: [{ id: 'afs1', no: 'FSN-9001', fasoncuId: 't1', stokId: 's1', operasyon: 'çinko kaplama', adet: 200, birimFiyat: .4, termin: '2026-12-15', tarih: '2026-12-01', gonderimler: [{ tarih: '2026-12-02', adet: 200, lotNo: 'L1' }], kabuller: [{ tarih: '2026-12-06', adet: 150, fire: 2 }] }],
  fasonIadeler: [{ id: 'afi1', no: 'FIR-9001', cariId: 'c2', tarih: '2026-11-15', kalemler: [{ stokId: 'h1', ad: 'Ø40 St52 çubuk', miktar: 20, birim: 'kg' }] }],
  ncr: [{ id: 'anc1', no: 'NCR-9001', tarih: '2026-12-04', kaynak: 'Müşteri', stokId: 's1', cariId: 'c1', tanim: 'Çapak ve çizik var', durum: 'Açık', karar: 'Karar bekliyor', adet: 5 }],
  cekSenet: [{ id: 'ack1', tur: 'Çek', yon: 'Alınan (müşteriden)', cariId: 'c1', banka: 'Deneme Bank', seriNo: '778899', vade: '2027-02-01', tutar: 50000, paraBirimi: 'TRY', durum: 'Portföyde', tarih: '2026-12-01' }],
  projeler: [{ id: 'apr1', ad: 'Yeni tezgah kurulumu', durum: 'Devam ediyor', tarih: '2026-10-01' }],
  projeGorevleri: [{ id: 'apg1', projeId: 'apr1', baslik: 'Elektrik panosu çekilecek', sorumlu: 'Usta', durum: 'Yapılıyor', tarih: '2026-10-05' }],
  bakimKayitlari: [{ id: 'abk1', no: 'BKM-9001', makineId: 'm1', tur: 'Arıza', tarih: '2026-11-26', tanim: 'Mil rulmanı ses yapıyor', maliyet: 86421.35, durum: 'Tamamlandı' }],
  dokumanlar: [{ id: 'adk1', no: 'DOK-9001', tur: 'Teknik resim', aciklama: 'Montaj resmi', tarih: '2026-01-01', stokId: 's1' }],
  tanimKayitlari: [{ id: 'agr1', tur: 'gorusme', tarih: '2026-12-05', cariId: 'c1', konu: 'Yıllık fiyat görüşmesi', notlar: 'Yeni yılda artış istendi', teklifId: 'atk1' }, { id: 'atm1', tur: 'teminat', mektupNo: 'TM-9001', banka: 'Deneme Bank', lehdarCariId: 'c1', tutar: 20000, paraBirimi: 'TRY', durum: 'Yürürlükte' }],
  stokHareketleri: [{ id: 'ash1', tarih: '2026-12-04', tur: 'Satış irsaliyesi', stokId: 's1', stokAd: 'Gövde A', miktar: -635, birim: 'adet', depo: 'Mamul', kaynakTur: 'irsaliye', kaynakId: 'sv0169', kaynakNo: 'IRS-0169', bakiyeSonrasi: 12, olusturma: '2026-12-04T09:00:00Z', birimMaliyet: 97531.86 }]
};
// aranan → bulunması gereken kayıt ve listede yazan yeri (belgenin satırı ya da alanı)
const SATIRLAR = [['siyah eloksal', 'atk1', 'eloksal'], ['eft masrafı', 'amf1', 'EFT'], ['elektrik panosu', 'apr1', 'Elektrik'], ['nakliye dahil', 'ata1', 'nakliye'], ['34 xyz 123', 'air1', 'Plaka'], ['rulman', 'abk1', 'rulman'], ['778899', 'ack1', ''], ['TM-9001', 'atm1', '']];

async function aramaDene(p){
  const l = [], bekle = ms => p.waitForTimeout(ms), E = x => p.evaluate(x => { const d = window.__ozerp.hesapla(x); return d === undefined ? null : JSON.parse(JSON.stringify(d)); }, x); let n = 0;
  const tut = (ad, bulunan, beklenen) => { n++; if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  const git = async s => { await E('gitSekme(' + JSON.stringify(s) + '), 0'); await bekle(150); };
  const ara = q => E('(function(){ var r = komutAra(' + JSON.stringify(q) + ', ""); return { toplam: r.toplam, turler: r.turler, l: r.l.map(function(x){ return { tur: x.tur, tab: x.tab, id: x.id, daha: x.daha, skor: x.skor, neden: x.neden }; }) }; })()');
  const yaz = async q => { await p.keyboard.press('Control+k'); await p.keyboard.type(q); await bekle(120); };
  const panel = () => p.evaluate(() => { const f = document.getElementById('fisPanel'), acik = !!f && f.classList.contains('acik'), y = s => acik && f.querySelector(s) ? f.querySelector(s).textContent.trim() : '';
    return { acik, tur: y('.fis-tur'), ad: y('h2'), bulunan: acik ? [...f.querySelectorAll('tr.bulunan td:first-child')].map(e => e.textContent) : [], genel: y('.fis-toplam tr.genel td:last-child'), bolum: acik ? [...f.querySelectorAll('.fis-bolum h3')].map(e => e.firstChild.textContent.trim()) : [], geri: !!(acik && f.querySelector('[data-fisgeri]')), sayfa: document.querySelector('section.panel.active').id.slice(6), liste: document.getElementById('aramaSonuc').classList.contains('acik') }; });
  const tikla = s => p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, s);
  const birak = await gecmisAc(p);
  await E('(window.__araS = {}, window.__araKapi = showUserGate, showUserGate = function(){}, 0)'); // giriş yapılmamış: veri yenilenince giriş ekranı fareyi tutmasın
  try {
    await p.setViewportSize({ width: 1440, height: 900 }); await git('siparisler');

    // 1) belgenin içindeki satır: listelerden elle sayılan kadar sonuç
    const af = await E('(function(){ var l = state.alisFaturalari.filter(function(f){ return /çubuk malzeme/i.test(JSON.stringify(f)); }); return l.length; })()');
    let r = await ara('çubuk malzeme');
    tut('alış faturasının satırı bulunur', [af > 5, r.turler.find(t => t.tur === 'Alış faturası')], [true, { tur: 'Alış faturası', n: af }]);
    tut('bulunan satır listede işaretli', r.l.filter(x => x.id && x.tur === 'Alış faturası').every(x => /<mark>Çubuk<\/mark>/.test(x.neden[0])), true);
    const F = await E('(function(){ var f = state.faturalar.find(function(x){ return x.faturaNo === "FTR-0169"; }), T = f.belgeTutar || f; return { id: f.id, sat: fmtP(T.araToplam), top: pbFmt(T.genelToplam, belgePB(f)), duz: String(T.araToplam), resmi: f.resmiNo, sip: f.siparisId }; })()');
    for (const [ad, q] of [['satır tutarı', F.sat], ['satır tutarı, noktasız', F.duz], ['resmi no', F.resmi]]) tut(ad + ' ile satış faturası', (await ara(q)).l.filter(x => x.tur === 'Satış faturası').map(x => x.id), [F.id]);
    r = await ara('gövde'); tut('tür sayılarının toplamı', r.turler.reduce((a, t) => a + t.n, 0), r.toplam);
    tut('kart önce, üretim ve stok hareketi sonda', [r.l[0].tur, ['Üretim kaydı', 'Stok hareketi'].includes(r.turler[r.turler.length - 1].tur), r.turler.findIndex(t => t.tur === 'Satış faturası') < r.turler.findIndex(t => t.tur === 'Üretim kaydı')], ['Stok', true, true]);
    r = await ara('müşteri a'); tut('firma adı: önce carinin kendisi', [r.l[0].tur, r.l[0].id], ['Cari', 'c1']);
    tut('olmayan', (await ara('qzxqzx')).toplam, 0);

    // 2) yazıp Enter: sayfa değişmeden sağda; kalem işaretli, toplam ve muhasebe fişi yazılı
    await yaz(F.sat); await p.keyboard.press('Enter'); await bekle(150); let d = await panel();
    tut('sağda açılır, sayfa değişmez, liste durur', [d.acik, d.tur, d.sayfa, d.liste, d.ad.startsWith('FTR-0169')], [true, 'Satış faturası', 'siparisler', true, true]);
    tut('satırı işaretli, toplamı doğru', [d.bulunan.length, /Gövde A/.test(d.bulunan[0]), d.genel], [1, true, F.top]);
    tut('bağlı kayıtlar ve muhasebe fişi', ['Kalemler', 'Bağlı kayıtlar', 'Muhasebe fişi'].every(b => d.bolum.includes(b)), true);
    tut('muhasebe fişi denk', await p.evaluate(() => { const t = document.querySelectorAll('#fisPanel tr.toplam td.num'); return t.length === 2 && t[0].textContent === t[1].textContent && t[0].textContent.length > 3; }), true);
    tut('panel ekranın sağında, içi taşmaz', await p.evaluate(() => { const f = document.getElementById('fisPanel'), r = f.getBoundingClientRect(); return [Math.round(r.right) === innerWidth, r.left > innerWidth / 2, f.scrollWidth <= f.clientWidth + 1]; }), [true, true, true]);
    tut('Enter\'dan sonra yazı seçili (barkod okuyucu)', await p.evaluate(() => { const i = document.getElementById('globalArama'); return [document.activeElement === i, i.selectionStart, i.selectionEnd === i.value.length]; }), [true, 0, true]);
    // bağlı kayda geç, ‹ ile dön
    await tikla('#fisPanel [data-fis="siparisler|' + F.sip + '"]'); await bekle(80); d = await panel(); tut('bağlı sipariş aynı yerde', [d.tur, d.geri, d.sayfa], ['Sipariş', true, 'siparisler']);
    await tikla('#fisPanel [data-fisgeri]'); await bekle(80); d = await panel(); tut('‹ faturaya döner', [d.tur, d.geri], ['Satış faturası', false]);
    // tür düğmesi: yalnız o tür; sonuca tıkla
    await p.keyboard.type('gövde'); await bekle(120); await p.click('#aramaSonuc [data-aratur="Sipariş"]'); await bekle(80);
    const sip = await E('state.siparisler.filter(function(s){ return (s.kalemler || []).some(function(k){ return /gövde/i.test((araStok(k.stokId) || {}).ad || k.ad || ""); }); }).length');
    tut('tür düğmesi süzer', await p.$$eval('#aramaSonuc button[data-i] .tur', x => [x.length, x.every(e => e.textContent === 'Sipariş')]), [sip, true]);
    await p.click('#aramaSonuc button[data-i="1"]'); await bekle(100); d = await panel(); tut('sonuca tıklayınca sağda', [d.tur, d.liste, await p.$$eval('#aramaSonuc button.acik', x => x.length)], ['Sipariş', true, 1]);
    // canlı veri: panel yenilenir, kayıt silinirse kapanır
    await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Escape'); await bekle(80); tut('Esc kapatır', (await panel()).acik, false);
    await E('fisAc("faturalar", ' + JSON.stringify(F.id) + '), 0'); await git('stok'); tut('sayfa değişince kapanır', (await panel()).acik, false);
    await E('(__araS.faturalar = state.faturalar, fisAc("faturalar", ' + JSON.stringify(F.id) + '), state.faturalar = state.faturalar.filter(function(f){ return f.id !== ' + JSON.stringify(F.id) + '; }), renderAllNow(), 0)'); await bekle(100); tut('silinen kayıt kapanır', (await panel()).acik, false);
    await E('(state.faturalar = __araS.faturalar, delete __araS.faturalar, renderAllNow(), 0)');

    // 3) her türden bir kayıt: panel eksiksiz açılır, "Sayfasında aç" kaydı bulur
    await p.evaluate(([ek]) => { window.__araEk = ek; }, [EK]);
    await E('(Object.keys(window.__araEk).forEach(function(c){ __araS[c] = state[c]; state[c] = (state[c] || []).concat(window.__araEk[c]); }), renderAllNow(), 0)');
    for (const [q, id, yer] of SATIRLAR){ const x = (await ara(q)).l.find(x => x.id === id); tut('"' + q + '"', x ? [id, !yer || (x.neden || []).join(' ').replace(/<[^>]+>/g, '').includes(yer)] : null, [id, true]); }
    const kay = await E('aramaKaynaklari().map(function(k){ var x = (k.list || []).slice(-1)[0]; return x && [k.tur, k.tab, x.id]; }).filter(Boolean)'), bozuk = []; tut('aranan tür sayısı', kay.length >= 35, true);
    for (const [tur, tab, id] of kay){
      const a = await p.evaluate(([tab, id]) => { const H = window.__ozerp.hesapla; H('fisAc(' + JSON.stringify(tab) + ',' + JSON.stringify(id) + '), 0'); const f = document.getElementById('fisPanel'), m = f.innerText; const s = [f.classList.contains('acik'), f.scrollWidth <= f.clientWidth + 1, !/undefined|NaN|\[object|\bnull\b/.test(m), !/86\.421|97\.531/.test(m)]; const b = f.querySelector('[data-fisgit]'); if (b) b.click(); return s; }, [tab, id]);
      await bekle(180);
      const b = await p.evaluate(([tab, id]) => [document.querySelector('section.panel.active').id === 'panel-' + tab, ['rid', 'kayitedit', 'muhfisac', 'camac'].some(x => document.querySelector('#panel-' + tab + ' [data-' + x + '="' + id + '"]')), !document.body.classList.contains('fis-acik')], [tab, id]);
      if (a.concat(b).includes(false)) bozuk.push([tur, a, b]);
    }
    tut('her türden kayıt: [açıldı, taşmıyor, metin düzgün, maliyet yok], [sayfası, kaydı, panel kapandı]', bozuk, []); n += kay.length;

    // 4) yetki: göremediği sayfanın kaydı, maliyet ve maaş aranmaz, açılmaz
    tut('maliyet aranmaz', [(await ara('86421')).toplam, (await ara('97531')).toplam], [0, 0]);
    tut('maaş aranmaz', await E('(function(){ return state.personel.concat(state.stok).reduce(function(a, x){ Object.keys(x).forEach(function(k){ if (/maas|ucret|maliyet/i.test(k) && Number(x[k]) > 0) a.push([k, x[k]]); }); return a; }, []).filter(function(y){ var k = aramaKaynaklari().filter(function(s){ return s.col === "personel" || s.col === "stok"; }), m = araSayiMetni(y[1]); return k.some(function(s){ return araDizin(s).some(function(D){ return (" " + D.t + " ").indexOf(" " + aramaNorm(m).split(" ")[0] + " ") > -1 && /maas|ucret/i.test(y[0]); }); }); }); })()'), []);
    const rol = is => E('(function(){ var e = sekmeIzinli; sekmeIzinli = function(t){ return ["ozet", "siparisler", "stok"].indexOf(t) > -1; }; try { return ' + is + '; } finally { sekmeIzinli = e; } })()');
    tut('yetkisiz türler listede yok', await rol('komutAra("gövde", "").turler.map(function(t){ return t.tur; }).sort()'), ['Sipariş', 'Stok']);
    tut('yetkisiz kayıt açılmaz', await rol('(fisAc("faturalar", ' + JSON.stringify(F.id) + '), fisAcik())'), false); await E('(errorLog.length = 0, 0)'); // "yetkiniz yok" bildirimi beklenen
    tut('açılan siparişte yetkisiz bölüm yok', await rol('(fisAc("siparisler", ' + JSON.stringify(F.sip) + '), (function(){ var f = byId("fisPanel"), r = [f.querySelectorAll(\'[data-fis^="faturalar"], [data-fis^="sevkiyat"], [data-fis^="musteriler"]\').length, /Muhasebe fişi|Satış faturası/.test(f.textContent)]; fisKapat(true); return r; })())'), [0, false]);
    // oturum kapanınca açık kayıt ve sonuçlar kalkar (sonra giren kişinin yetkisi az olabilir)
    await yaz('gövde'); await E('fisAc("faturalar", ' + JSON.stringify(F.id) + '), 0'); const once = await panel(); await E('(window.__araKapi(), 0)'); await bekle(80);
    tut('oturum kapanınca arama ve kayıt kapanır', await p.evaluate(a => [a, document.getElementById('fisPanel').innerHTML, document.getElementById('globalArama').value, document.getElementById('aramaSonuc').innerHTML], [once.acik, once.liste]), [[true, true], '', '', '']);
    await p.evaluate(() => document.getElementById('userGateOverlay').classList.remove('open')); await bekle(60);

    // 5) telefon: tam ekran, tutar kesilmez, kapatınca liste geri gelir; Geri önce kaydı kapatır
    await p.setViewportSize({ width: 390, height: 844 }); await git('siparisler');
    await p.evaluate(() => document.getElementById('globalArama').focus()); await p.keyboard.type('çubuk malzeme'); await bekle(150); await p.click('#aramaSonuc button[data-i="0"]'); await bekle(150);
    const tel = () => p.evaluate(() => { const f = document.getElementById('fisPanel'), r = f.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width) === innerWidth, [...f.querySelectorAll('.tablewrap')].filter(e => e.scrollWidth > e.clientWidth + 1).length]; });
    tut('telefonda tam ekran, tablo kesilmez', [(await panel()).tur, await tel()], ['Alış faturası', [0, true, 0]]);
    await tikla('#fisPanel [data-fiskapat]'); await bekle(100); d = await panel(); tut('telefonda kapatınca liste geri gelir', [d.acik, d.liste], [false, true]);
    for (const [tab, id] of [['musteriler', 'c1'], ['stok', 'h1'], ['faturalar', F.id]]){ await E('fisAc(' + JSON.stringify(tab) + ', ' + JSON.stringify(id) + '), 0'); await bekle(60); tut('telefonda ' + tab + ' kesilmez', await tel(), [0, true, 0]); }
    await p.evaluate(() => history.back()); await bekle(480); d = await panel(); tut('telefonda Geri önce kaydı kapatır', [d.acik, d.sayfa], [false, 'siparisler']);
  } catch (e){ l.push('deneme yarıda kaldı: ' + String(e && e.message || e).slice(0, 400)); }
  finally {
    await E('(fisKapat(true), aramaListesi.temizle(), Object.keys(__araS).forEach(function(c){ state[c] = __araS[c]; }), delete window.__araS, delete window.__araEk, showUserGate = window.__araKapi, delete window.__araKapi, renderAllNow(), 0)');
    await birak();
  }
  return { l, n };
}
module.exports = { aramaDene };
