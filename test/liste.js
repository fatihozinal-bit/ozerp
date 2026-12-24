// r471: hızlı listeler — uzun listenin yalnız başı çizilir; arama, toplam, sayaç, CSV ve kayda gitme yine bütün kayıtlarda çalışmalı.
// Ayrıca yayındaki sürümü bildiren surum.json, index.html'deki sürüm yazısıyla aynı olmalı (yoksa "Yeni sürüm yayınlandı" bildirimi yanılır).
'use strict';
const fs = require('fs');
const path = require('path');
const KOK = path.resolve(__dirname, '..');

async function listeDene(p){
  const l = [], bekle = ms => p.waitForTimeout(ms), E = x => p.evaluate(x => window.__ozerp.hesapla(x), x);
  const tut = (ad, bulunan, beklenen) => { if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };

  const yazi = /id="surumYazi"[^>]*>\s*sürüm:\s*[0-9-]*r(\d+)/.exec(fs.readFileSync(path.join(KOK, 'index.html'), 'utf8'));
  tut('surum.json', JSON.parse(fs.readFileSync(path.join(KOK, 'surum.json'), 'utf8')).surum, yazi ? Number(yazi[1]) : null);

  // Üretim Kayıtları (düz tablo)
  await E('gitSekme("kayitlar"), 0'); await bekle(150);
  const n = await E('byId("kayitTablo")._parca.liste.length');
  const satir = () => p.evaluate(() => document.querySelectorAll('#kayitTablo tbody tr').length);
  const sayac = () => p.evaluate(() => document.querySelector('#panel-kayitlar .liste-arac .sayac').textContent);
  const toplam = () => p.evaluate(() => { const r = document.querySelector('#kayitToplam').rows; return r[r.length - 1].cells[0].textContent; });
  if (n < 300) l.push('örnek veride yeterli üretim kaydı yok: ' + n);
  tut('kayıtlar, ilk çizim', await satir(), 100);
  tut('kayıtlar, sayaç', await sayac(), n + ' kayıt');
  tut('kayıtlar, toplam satırı', await toplam(), 'Toplam (' + n + ' kayıt)');
  tut('kayıtlar, CSV satırı (başlıkla)', await E('(function(){ var y = disaAktarCSV, s = 0; disaAktarCSV = function(a, r){ s = r.length; }; try { listeCSV(byId("kayitTablo")); } finally { disaAktarCSV = y; } return s; })()'), n + 1);
  await E('gitSekme("ozet"), gitSekme("kayitlar"), 0'); await bekle(150);
  const ara = q => p.evaluate(q => { const i = document.querySelector('#panel-kayitlar .liste-arac input[type=search]'); i.value = q; i.dispatchEvent(new Event('input')); }, q);
  // en eski kaydın tarihi: ilk 100 satırda yok, aramada bulunmalı
  const eski = await E('(function(){ var t = kvTarihTR(byId("kayitTablo")._parca.liste.slice(-1)[0].tarih); return { t: t, n: byId("kayitTablo")._parca.liste.filter(function(k){ return kvTarihTR(k.tarih) === t; }).length }; })()');
  await ara(eski.t); tut('kayıtlar, çizilmemiş kaydı arama (' + eski.t + ')', [await satir(), await sayac(), await toplam()], [eski.n, eski.n + ' / ' + n + ' kayıt', 'Toplam (' + eski.n + ' kayıt)']);
  // süzgeç gizlerken kayda gitme: süzgeç kalkar, satır çizilir ve ekrana gelir
  const hedef = await E('byId("kayitTablo")._parca.liste[' + Math.floor(n / 2) + '].id');
  const ekranda = sec => p.evaluate(s => { const r = document.querySelector(s); if (!r) return 'satır yok'; const c = r.getBoundingClientRect(); return c.height > 0 && c.top >= 0 && c.bottom <= innerHeight; }, sec);
  await E('gitKayit("kayitlar", ' + JSON.stringify(hedef) + '), 0'); await bekle(300);
  tut('kayıtlar, kayda gitme', [await ekranda('#kayitTablo tr[data-rid="' + hedef + '"]'), await sayac()], [true, n + ' kayıt']);
  for (let i = 0; i < 12 && await satir() < n; i++){ await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await bekle(120); }
  tut('kayıtlar, sona kaydırınca', await satir(), n);
  const yer = await p.evaluate(() => { window.scrollTo(0, 9000); return window.scrollY; }); await E('renderAllNow(), 0'); await bekle(60);
  tut('kayıtlar, yeniden çizimde yer', [await p.evaluate(() => window.scrollY), await satir()], [yer, n]);

  // Satış Faturaları (tablo görünümü; kartlar istenince dolar)
  await E('gitSekme("faturalar"), 0'); await bekle(150);
  const f = await E('state.faturalar.length'), tg = () => p.evaluate(() => document.querySelectorAll('#panel-faturalar tr.tg-satir').length);
  tut('faturalar, ilk çizim', await tg(), 100);
  tut('faturalar, boş kart', await p.evaluate(() => Array.from(document.querySelectorAll('#faturaListesi > .recordrow')).filter(k => !k.firstChild).length), f);
  const fid = await E('byId("faturaListesi")._tgSuzulmus[' + (f - 20) + '].rid');
  await E('gitKayit("faturalar", ' + JSON.stringify(fid) + '), 0'); await bekle(300);
  tut('faturalar, kayda gitme', await ekranda('#panel-faturalar tr.tg-satir[data-rid="' + fid + '"]'), true);
  tut('faturalar, kart düğmeleri', await E('islemDugmeleri(tgKartEl(byId("faturaListesi"), ' + JSON.stringify(fid) + ')).some(function(b){ return b.matches("[data-yazdirftr]"); })'), true);
  // kart görünümüne geçince bütün kartlar dolu
  const mod = ad => p.evaluate(ad => { document.querySelector('#panel-faturalar .la-gor').click(); Array.from(document.querySelectorAll('.islem-menu button')).find(b => b.textContent === ad).click(); }, ad); // r474: Görünüm ▾ menüsü
  await mod('Kart'); await bekle(80);
  tut('faturalar, kart görünümü', await p.evaluate(() => Array.from(document.querySelectorAll('#faturaListesi > .recordrow')).filter(k => k.offsetParent && k.querySelector('.rtitle') && k.querySelector('[data-ftronizle]')).length), f);
  await mod('Tablo'); await bekle(80);
  tut('faturalar, tabloya dönüş', await p.evaluate(() => !!document.querySelector('#panel-faturalar .tg tr.tg-satir')), true);
  return { l, n, f };
}
module.exports = { listeDene };
