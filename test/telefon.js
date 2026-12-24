// r473: sade liste sayfaları ve telefon düzeni — araç satırındaki menüler, tarihle arama, kaydırma yeri, telefondaki iki satırlık özet.
'use strict';

async function telefonDene(p, sekmeler){
  const l = [], bekle = ms => p.waitForTimeout(ms), E = x => p.evaluate(x => window.__ozerp.hesapla(x), x), F = '#panel-faturalar ';
  const tut = (ad, bulunan, beklenen) => { if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  const git = async s => { await E('gitSekme(' + JSON.stringify(s) + '), 0'); await bekle(120); };
  const tikla = sec => p.evaluate(s => { const b = document.querySelector(s); if (b) b.click(); return !!b; }, sec);
  const menu = () => p.evaluate(() => Array.from(document.querySelectorAll('.islem-menu .islem-menu-ad')).map(b => b.textContent));
  const menuSec = ad => p.evaluate(ad => { const b = Array.from(document.querySelectorAll('.islem-menu button')).find(b => b.textContent.replace('✓ ', '').indexOf(ad) === 0); if (b) b.click(); return !!b; }, ad);
  const ara = async (panel, q) => { await p.evaluate(a => { const i = document.querySelector('#panel-' + a[0] + ' .liste-arac input[type=search]'); i.value = a[1]; i.dispatchEvent(new Event('input')); }, [panel, q]); await bekle(30); };
  const sayi = panel => p.evaluate(x => { const m = document.querySelector('#panel-' + x + ' .liste-arac .sayac').textContent.match(/^(\d+)(?: \/ (\d+))? kayıt/); return m ? Number(m[1]) : -1; }, panel);

  // --- Bilgisayar: tarih ekranda yazdığı gibi aranır
  await git('faturalar');
  const g = await E('(function(){ var t = state.faturalar[0].tarih; return { iso: t, tr: kvTarihTR(t), n: state.faturalar.filter(function(f){ return f.tarih === t || f.vadeTarihi === t; }).length }; })()');
  for (const q of [g.tr, g.iso, g.tr.replace(/^0/, '')]){ await ara('faturalar', q); tut('faturalarda "' + q + '" araması', await sayi('faturalar'), g.n); }
  await ara('faturalar', '');
  // liste yeniden çizilince (başka kullanıcının kaydı gibi) tablo kutusu yerinde kalır; sayfa yeniden açılınca başa döner
  const kutu = () => p.evaluate(() => document.querySelector('#panel-faturalar .tg-kutu').scrollTop);
  await p.evaluate(() => { document.querySelector('#panel-faturalar .tg-kutu').scrollTop = 420; }); await bekle(60);
  await E('renderAllNow(), 0'); await bekle(80); tut('yeniden çizimde tablo kutusunun yeri', await kutu(), 420);
  await git('ozet'); await git('faturalar'); tut('sayfa yeniden açılınca tablo kutusu', await kutu(), 0);
  // İndir ve Görünüm menüleri; Excel (kütüphane yokmuş gibi: aynı satırlar CSV'ye düşer)
  await tikla(F + '.la-indir'); tut('İndir menüsü', await menu(), ['Excel (.xlsx)', 'CSV']);
  await E('islemMenuKapat(), 0');
  const excel = id => E('(function(){ var y = [disaAktarCSV, excelKutuphanesi, toast]; window.__cikan = null; disaAktarCSV = function(a, r){ window.__cikan = r; }; toast = function(){}; excelKutuphanesi = function(){ return { then: function(ok, red){ red(); } }; }; try { listeExcel(byId("' + id + '")); } finally { disaAktarCSV = y[0]; excelKutuphanesi = y[1]; toast = y[2]; } return window.__cikan ? { n: window.__cikan.length, bas: window.__cikan[0].join("|"), ilk: window.__cikan[1] } : null; })()');
  const x1 = await excel('faturaListesi'); tut('faturalar Excel satırı', x1 && x1.n, await E('state.faturalar.length') + 1);
  await tikla(F + '.la-gor'); const gm = await menu();
  ['✓ Tablo', 'Kart', 'Toplu seçim', 'Sütunlar…', 'Sütun filtresi satırı', '+ Bu görünümü kaydet…'].forEach(x => { if (gm.indexOf(x) < 0) l.push('Görünüm menüsünde yok: ' + x); });
  await menuSec('Sütun filtresi'); await bekle(60);
  tut('sütun filtresi satırı', await p.evaluate(() => document.querySelectorAll('#panel-faturalar tr.tg-filtre input').length > 5), true);
  await p.evaluate(() => { const i = document.querySelector('#panel-faturalar [data-fk=no]'); i.value = 'yok-böyle-bir-no'; i.dispatchEvent(new Event('input')); }); await bekle(260);
  tut('sütun filtresi süzer', await sayi('faturalar'), 0);
  await tikla(F + '.la-temizle'); await bekle(60); tut('Filtreleri temizle', await sayi('faturalar'), await E('state.faturalar.length'));
  await tikla(F + '.la-gor'); await menuSec('Sütun filtresi'); await bekle(40);
  await git('kayitlar'); const x2 = await excel('kayitTablo');
  tut('üretim kayıtları Excel satırı', x2 && [x2.n, /Düzenle|Sil/.test(x2.bas), typeof x2.ilk[5]], [await E('byId("kayitTablo")._parca.liste.length') + 1, false, 'string']);
  // sayfa başlığı: "+ Yeni" düğmesi başlıkta, form bloğu ondan açılır
  await git('faturalar'); const form = () => p.evaluate(() => !!document.querySelector('#fSiparis').offsetParent);
  tut('Yeni fatura formu başta kapalı', await form(), false); await tikla(F + '.ph-isler .ph-ana'); await bekle(40); tut('başlıktaki düğme formu açar', await form(), true);
  await tikla(F + '[data-formac]'); await bekle(40); tut('Kapat formu gizler', await form(), false);

  // satıra sağ tıklayınca sayfa başlığındaki düğmeler de menüde
  for (const [s, sec, ad] of [['faturalar', F + 'tr.tg-satir td.tg-oz, ' + F + 'tr.tg-satir td:nth-child(3)', '+ Yeni fatura'], ['alisfatura', '#panel-alisfatura tr.tg-satir td:nth-child(3)', 'Hızlı giriş'], ['duruslar', '#durusListe .recordrow', '+ Duruş kaydı']]){
    await git(s);
    await p.evaluate(q => { const e = document.querySelector(q), c = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: c.left + 5, clientY: c.top + 5 })); }, sec); await bekle(40);
    if (!(await menu()).some(x => x.indexOf(ad) === 0)) l.push(s + ' satırının sağ tık menüsünde yok: ' + ad);
    await E('islemMenuKapat(), 0');
  }

  // --- Bütün sayfalar: ekranda 2026-12-07 biçiminde tarih kalmamalı; başlıktaki sayfa düğmeleri tek satırda
  const iso = [];
  for (const s of sekmeler){
    await git(s);
    const r = await p.evaluate(() => { const P = document.querySelector('section.panel.active'), w = document.createTreeWalker(P, 4); for (let n = w.nextNode(); n; n = w.nextNode()){ const e = n.parentElement; if (!e || !e.offsetParent || /^(OPTION|SCRIPT|STYLE|PRE|CODE|TEXTAREA)$/.test(e.tagName)) continue; const m = n.nodeValue.match(/(^|[\s(:])20\d\d-\d\d-\d\d(?=$|[\s):.,])/); if (m) return n.nodeValue.trim().slice(0, 60); } return ''; });
    if (r) iso.push(s + ' "' + r + '"');
  }
  if (iso.length) l.push('tarih gg.aa.yyyy yazılmamış: ' + iso.join(', '));

  // --- Telefon (390 × 844)
  const eski = p.viewportSize(); let ozetli = 0;
  try {
    await p.setViewportSize({ width: 390, height: 844 }); await bekle(150);
    await git('faturalar');
    // Bitti ölçüsü: ilk ekranda (alttaki 56 px'lik çubuk hariç) en az 6 fatura tutarıyla
    const gorunen = await p.evaluate(() => Array.from(document.querySelectorAll('#panel-faturalar tr.tg-satir')).filter(r => { const c = r.getBoundingClientRect(), t = r.querySelector('.oz-t'); return t && t.offsetWidth && /\d,\d\d$/.test(t.textContent.trim()) && c.top >= 0 && c.bottom <= innerHeight - 56; }).length);
    if (gorunen < 6) l.push('telefonda ilk ekranda tutarıyla görünen fatura: ' + gorunen + ' (en az 6 olmalı)');
    await tikla(F + '.la-tel'); const tm = await menu();
    ['Sırala…', 'Toplu seçim', '✓ Özet', 'Tablo', 'Kart', 'Excel (.xlsx)', 'CSV'].forEach(x => { if (tm.indexOf(x) < 0) l.push('telefon ⋯ menüsünde yok: ' + x); });
    await menuSec('Toplu seçim'); await bekle(60);
    await p.evaluate(() => { const r = document.querySelectorAll('#panel-faturalar tr.tg-satir .tg-oz'); r[0].click(); r[1].click(); }); await bekle(40);
    tut('telefonda satıra dokunarak seçim', await E('Object.keys(tgDurum("faturaListesi").secili).length'), 2);
    const cubuk = () => p.evaluate(() => { const r = document.querySelector('#panel-faturalar .tg-secim').getBoundingClientRect(); return r.height > 0 && r.top > 0 && r.bottom <= innerHeight - 56; });
    tut('seçim çubuğu ekranda, menü çubuğunun üstünde', await cubuk(), true);
    await tikla(F + '.tg-sec-temizle'); await bekle(40);
    tut('seçim kalkınca çubuk kapanır', await cubuk(), false);
    // satıra dokununca kart düğmeleriyle açılır
    await tikla(F + 'tr.tg-satir .tg-oz'); await bekle(80);
    tut('telefonda açılan kartın düğmesi görünür', await p.evaluate(() => { const b = document.querySelector('#panel-faturalar tr.tg-ac [data-yazdirftr]'); return !!(b && b.offsetParent); }), true);
    await tikla(F + 'tr.tg-satir .tg-oz'); await bekle(40);
    // özet dışarı aktarmayı değiştirmez
    const x3 = await excel('faturaListesi'); tut('telefonda Excel aynı sütunlar', x3 && x3.bas, x1 && x1.bas);
    // düz tablo: iki satırlık özet, dokununca bütün sütunlar ve düğmeler
    await git('kayitlar');
    tut('üretim kayıtları özet satırı', await p.evaluate(() => { const r = document.querySelector('#kayitTablo tbody tr'); return r.offsetHeight < 60 && !r.querySelector('[data-kayitedit]').offsetParent; }), true);
    await tikla('#kayitTablo tbody tr td'); await bekle(40);
    tut('dokununca Düzenle çıkar', await p.evaluate(() => !!document.querySelector('#kayitTablo tbody tr [data-kayitedit]').offsetParent), true);
    // hiçbir liste sayfası telefonda yana taşmaz
    const tasan = [];
    for (const s of sekmeler){
      await git(s);
      const r = await p.evaluate(() => { const P = document.querySelector('section.panel.active'); const t = Array.from(P.querySelectorAll('.liste-arac, .tg-ozet tr.tg-satir, .tablo-oz tr, .pagehead, .ph-isler')).filter(e => e.offsetParent && e.getBoundingClientRect().right > document.documentElement.clientWidth + 1); return { t: t.length ? t[0].className || t[0].tagName : '', oz: P.querySelectorAll('.tg-ozet, .tablo-oz').length }; });
      if (r.t) tasan.push(s + ' (' + r.t + ')'); if (r.oz) ozetli++;
    }
    if (tasan.length) l.push('telefonda sağdan taşan: ' + tasan.join(', '));
  } finally { await p.setViewportSize(eski); await bekle(120); }
  await git('faturalar'); tut('bilgisayar genişliğine dönünce tablo', await p.evaluate(() => !!document.querySelector('#panel-faturalar .tg:not(.tg-ozet) thead th[data-k]')), true);
  return { l, ozetli };
}
module.exports = { telefonDene };
