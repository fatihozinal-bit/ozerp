// OzERP otomatik testleri
//   node test/calistir.js             ölçümleri beklenenle karşılaştırır, bütün sekmeleri açıp hata arar
//   node test/calistir.js --guncelle  test/beklenen.json'u şimdiki sonuçlarla yeniden yazar (bilerek yapılan bir değişiklikten sonra;
//                                     farkı `git diff test/beklenen.json` ile inceleyip öyle kaydedin)
//   node test/calistir.js --ekran     ayrıca test/ekran/ klasörüne her sekmenin ekran görüntüsünü yazar
//   node test/calistir.js --parca 1/3  testin üçte biri; 1/3, 2/3 ve 3/3 aynı anda ayrı pencerelerde çalıştırılırsa tam test üçte bir sürede biter
// Program test sunucusunda (test/sunucu.js) örnek veriyle (test/ornek-veri.js) açılır; saat 08.12.2026 10:00 (İstanbul) sabittir.
// Gerçek veriye (Supabase / klasör) hiç bağlanmaz. Gereken: Node 18+, playwright (npm install && npx playwright install chromium).
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { baslat } = require('./sunucu');
const { ornekVeri } = require('./ornek-veri');
const OLCUMLER = require('./olcumler');
const cam = require('./cam');
const { cncDene } = require('./cnc');
const { listeDene } = require('./liste');
const { telefonDene } = require('./telefon');
const { gezinmeDene } = require('./gezinme');
const { seritDene } = require('./serit');
const { yanyanaDene } = require('./yanyana');
const { kopyaDene } = require('./kopya');
const { programDene } = require('./program');
const { tasarimDene } = require('./tasarim');
const { geceDene } = require('./gece');
const { grafikDene } = require('./grafik');
const { karDene } = require('./kardurumu');
const { anaDene, acilisDene } = require('./anasayfa');
const { kapasiteDene } = require('./kapasite');
const { ikiCihazDene } = require('./ikicihaz');
const { dovizDene } = require('./doviz');
const { maasDene } = require('./maas');
const { numaraDene } = require('./numara');
const { aramaDene } = require('./arama');
const { hesapDene } = require('./hesap');

const BEKLENEN = path.join(__dirname, 'beklenen.json');
const SAAT = '2026-12-08T10:00:00+03:00';
const guncelle = process.argv.includes('--guncelle'), ekran = process.argv.includes('--ekran');
// --parca 2/3: aşağıdaki numaralı bölümlerin yalnız o parçası (her parça kendi sunucusu ve tarayıcısıyla); üçü birlikte tam testtir
const PARCALAR = [[1, 2, 3, 4, 8, 9, 13, 22], [5, 6, 7, 10, 11, 12, 16], [14, 15, 17, 18, 19, 20, 21]];
const parca = process.argv.includes('--parca') ? Number(process.argv[process.argv.indexOf('--parca') + 1].split('/')[0]) : 0;
if (parca && !PARCALAR[parca - 1] || PARCALAR.flat().sort((a, b) => a - b).join() !== Array.from({ length: 22 }, (_, i) => i + 1).join()) throw new Error('--parca 1/3, 2/3 ya da 3/3 olmalı');
const bu = no => !parca || PARCALAR[parca - 1].includes(no);

// Sayılar 2 basamağa yuvarlanır (kayan nokta gürültüsü fark sayılmasın)
function yuvarla(x){
  if (typeof x === 'number') return Math.round(x * 100) / 100 + 0; // -0 → 0
  if (Array.isArray(x)) return x.map(yuvarla);
  if (x && typeof x === 'object'){ const o = {}; Object.keys(x).sort().forEach(k => { o[k] = yuvarla(x[k]); }); return o; }
  return x;
}
function farklar(a, b, yol, l){
  if (JSON.stringify(a) === JSON.stringify(b)) return l;
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)){
    new Set(Object.keys(a).concat(Object.keys(b))).forEach(k => farklar(a[k], b[k], yol + (Array.isArray(a) ? '[' + k + ']' : '.' + k), l));
    return l;
  }
  l.push(yol + ': beklenen ' + JSON.stringify(b) + ', bulunan ' + JSON.stringify(a));
  return l;
}

async function programiAc(tarayici, port, hatalar){
  const ctx = await tarayici.newContext({ viewport: { width: 1400, height: 1000 }, timezoneId: 'Europe/Istanbul', locale: 'tr-TR', serviceWorkers: 'block' });
  // dış kaynaklar (yazı tipi, kütüphaneler) yüklenmez: test ağsız ve her yerde aynı çalışsın
  await ctx.route(u => u.hostname !== '127.0.0.1', r => r.fulfill({ status: 200, body: '' }));
  // PDF okuyucu (pdf.js) dışarıdan değil test/node_modules'ten gelir; sürümü index.html'deki CAM_PDFJS ile aynı olmalı
  await ctx.route(/\/pdf\.js\/3\.11\.174\/pdf(\.worker)?\.min\.js$/, r => r.fulfill({ path: path.join(__dirname, 'node_modules/pdfjs-dist/build', r.request().url().split('/').pop()), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(SAAT));
  p.on('pageerror', e => hatalar.push('sayfa hatası: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') hatalar.push('konsol: ' + m.text().slice(0, 300)); });
  p.on('dialog', d => d.dismiss().catch(() => {}));
  await p.goto('http://127.0.0.1:' + port + '/');
  await p.waitForFunction(() => window.__ozerp && window.__ozerp.state().config && document.querySelector('#anaSimge .ana-s'), null, { timeout: 30000 });
  await p.evaluate(() => document.querySelector('.navbtn[data-tab="ozet"]').click()); // r493: program Ana Sayfa ile açılır; aşağıdaki denemeler Özet'ten başlar
  await p.waitForSelector('#ozetCards .card', { state: 'attached', timeout: 30000 });
  await p.waitForTimeout(800);
  return p;
}

// Sağ tık (fare olayı sayfanın içinde üretilir; giriş ekranı açıkken de çalışır). Menü açıldıysa öğeleri, açılmadıysa null döner.
async function sagTikla(p, secici){
  return p.evaluate(sec => {
    const el = typeof sec === 'string' ? document.querySelector(sec) : null; if (!el) return undefined;
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 2, clientX: r.left + 5, clientY: r.top + 5 }));
    const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.left + 5, clientY: r.top + 5 });
    el.dispatchEvent(e);
    const m = document.querySelector('.islem-menu');
    return e.defaultPrevented && m ? Array.from(m.querySelectorAll('button')).map(b => b.textContent) : null;
  }, secici);
}
const menuKapat = p => p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
const menudenSec = (p, re) => p.evaluate(src => { const b = [...document.querySelectorAll('.islem-menu button')].find(x => new RegExp(src).test(x.textContent)); if (b) b.click(); return !!b; }, re);

async function fatura(p){
  const l = [], durum = () => p.evaluate(() => ({ kart: !!document.querySelector('#panel-faturalar .tg .recordrow'), oniz: !!document.querySelector('#onizOverlay.open'), form: !!document.querySelector('#formOverlay.open') }));
  const tikla = (detay) => p.evaluate(d => { const tr = document.querySelector('#panel-faturalar tr.tg-satir'); tr.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: d })); }, detay);
  await p.evaluate(() => document.querySelector('.navbtn[data-tab="faturalar"]').click());
  await p.waitForTimeout(250);
  if (!await p.$('#panel-faturalar tr.tg-satir')) return ['satış faturaları tablo görünümünde açılmadı'];
  await tikla(1); await p.waitForTimeout(100);
  let d = await durum();
  if (!d.kart || d.oniz) l.push('satış faturası: tıklayınca kart açılmalı, önizleme açılmamalı (' + JSON.stringify(d) + ')');
  await tikla(1); await p.waitForTimeout(100); // kartı kapat
  const m = await sagTikla(p, '#panel-faturalar tr.tg-satir');
  if (!m || m[0] !== '▾ Kartı aç' || m[1] !== 'Önizle') l.push('satış faturası sağ tık menüsü: ilk iki öğe "Kartı aç", "Önizle" olmalı (' + JSON.stringify(m && m.slice(0, 3)) + ')');
  else {
    await menudenSec(p, 'Önizle'); await p.waitForTimeout(150);
    if (!(await durum()).oniz) l.push('satış faturası: menüdeki Önizle önizlemeyi açmadı');
    await p.evaluate(() => window.__ozerp.hesapla('onizKapat(), 0'));
  }
  await tikla(1); await tikla(2); await p.waitForTimeout(150); // çift tıklama: ilk tık satırı yeniden çizdiği için dblclick gelmez
  d = await durum();
  if (!d.form || d.kart) l.push('satış faturası: çift tıklama düzenlemeyi açmalı, kart kapalı kalmalı (' + JSON.stringify(d) + ')');
  await p.evaluate(() => { const b = document.getElementById('formIptal'); if (b) b.click(); const v = document.getElementById('confirmVazgec'); if (v && document.querySelector('#confirmOverlay.open')) v.click(); });
  return l;
}

// r447: Kasa & Banka bakiye grafiği — son nokta hesap bakiyesiyle, toplamın bugünü Özet'teki "Kasa & banka" ile aynı;
// üzerine gelince günün ipucu çıkar, bir güne tıklayınca aşağıdaki tablo o günün hareketlerine süzülür.
// Olaylar sayfanın içinde üretilir (giriş ekranı açıkken de çalışır).
async function kasaGrafik(p){
  const l = [], H = e => p.evaluate(e => window.__ozerp.hesapla(e), e);
  const sec = v => p.evaluate(v => { const s = document.getElementById('kbgHesap'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  const fare = (tur, i) => p.evaluate(([tur, i]) => {
    const G = window.__ozerp.hesapla('KBG.geo'), svg = document.querySelector('#kbgBlok svg'), hit = svg.querySelector('.kbg-hit'), r = svg.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, clientX: r.left + (G.pl + i * (G.W - G.pl - G.pr) / (G.n - 1)) * r.width / G.W, clientY: r.top + r.height / 2, pointerType: 'mouse' };
    hit.dispatchEvent(tur === 'click' ? new MouseEvent('click', o) : new PointerEvent(tur, o));
  }, [tur, i]);
  await p.evaluate(() => document.querySelector('.navbtn[data-tab="kasabanka"]').click());
  await p.waitForTimeout(300);
  if (!await p.$('#kbgBlok svg path')) return { l: ['kasa & banka: bakiye grafiği çizilmedi'], n: 0 };
  await p.evaluate(() => document.querySelector('[data-kbgdonem="3a"]').click()); await p.waitForTimeout(200);
  const top = await H('[KBG.son.P[KBG.son.bugunI].v, ozetKasaGunleri([todayISO()])[0]]');
  if (Math.abs(top[0] - top[1]) > 0.01) l.push('bakiye grafiği: bugünkü toplam ' + top[0] + ', Özet\'teki kasa & banka ' + top[1]);
  const hl = await H('hesaplar().map(function(h){ return h.id; })');
  for (const id of hl){
    await sec(id); await p.waitForTimeout(150);
    const r = await H('[KBG.son.P[KBG.son.P.length - 1].v, hesapBakiye(hesaplar().find(function(h){ return h.id === ' + JSON.stringify(id) + '; })), document.getElementById("hhHesap").value]');
    if (Math.abs(r[0] - r[1]) > 0.01) l.push('bakiye grafiği (' + id + '): son nokta ' + r[0] + ', hesap bakiyesi ' + r[1]);
    if (r[2] !== id) l.push('bakiye grafiği: hesap seçimi aşağıdaki hareketlere geçmedi');
  }
  await sec(''); await p.waitForTimeout(150);
  // hareketli son gün: üzerine gel, tıkla
  const g = await H('(function(){ var P = KBG.son.P; for (var i = KBG.son.bugunI; i >= 0; i--) if (P[i].n) return { i: i, g: kvTarihTR(P[i].g), n: P[i].n }; })()');
  await fare('pointermove', g.i); await p.waitForTimeout(100);
  const ip = await p.$eval('#kbgBlok .kbg-ipucu', e => e.hidden ? '' : e.textContent);
  if (!ip.startsWith(g.g)) l.push('bakiye grafiği: üzerine gelince ' + g.g + ' ipucu çıkmadı (' + ip.slice(0, 40) + ')');
  await fare('pointerdown', g.i); await fare('click', g.i); await p.waitForTimeout(250);
  const t = await p.evaluate(() => Array.from(document.querySelectorAll('#hhTablo tbody tr')).filter(r => r.style.display !== 'none').map(r => r.cells[0].textContent));
  if (t.length !== g.n || t.some(d => d !== g.g)) l.push('bakiye grafiği: ' + g.g + ' tıklanınca tabloda o günün ' + g.n + ' hareketi görünmeli (' + JSON.stringify(t.slice(0, 5)) + ')');
  await H('LISTE_FILTRE.hhTablo = "", HH.limit = 200, hhYaz(), 0');
  return { l, n: hl.length };
}

// r460: hesaplanan rakamlar tıklanınca nereden geldiği ve nasıl hesaplandığı açılır (data-kaynak → kaynakSayfa). Her sayfadaki ve
// Özet ayrıntı pencerelerindeki anahtarlar ve onların sayfalarındaki iç anahtarlar açılır: sayfa çıkmalı, hata olmamalı. Tek rakamlı
// öğede (hücre, kart değeri) o rakam sayfanın formül satırında geçmeli (±1: formülde yuvarlanmış olabilir). Ayrıca gerçek tıklama:
// Özet › Gider kartının Maaş satırı → kayıt satırı → geri.
async function kaynakTara(p, sekmeler){
  const hatalar = [], anah = {}, tek = [];
  const topla = () => p.evaluate(kok => {
    const sayilar = s => (String(s).match(/\d[\d.]*(,\d+)?/g) || []);
    return Array.from(document.querySelectorAll(kok)).map(el => { const l = sayilar(el.textContent); return [el.dataset.kaynak || el.dataset.ozdetayac, l.length === 1 ? l[0] : null]; });
  }, '.panel.active [data-kaynak], #ozetCards [data-kaynak]');
  for (const sekme of sekmeler){
    await p.evaluate(t => { const b = document.querySelector('.navbtn[data-tab="' + t + '"]'); if (b) b.click(); }, sekme);
    await p.waitForTimeout(150);
    (await topla()).forEach(([k, n]) => { if (k.indexOf('k:') !== 0) return; (anah[k] = anah[k] || []).push(sekme); if (n) tek.push([k, n, sekme]); });
  }
  await p.evaluate(() => document.querySelector('.navbtn[data-tab="ozet"]').click()); await p.waitForTimeout(200);
  const kartlar = await p.$$eval('#ozetCards [data-ozetdetay]', l => l.map(e => e.dataset.ozetdetay).filter(k => k !== 'faturalar'));
  for (const k of kartlar){
    await p.evaluate(k => window.__ozerp.hesapla('ozetDetay(' + JSON.stringify(k) + '), 0'), k); await p.waitForTimeout(80);
    const l = await p.evaluate(() => document.querySelector('#formOverlay.open') ? Array.from(document.querySelectorAll('#formFields [data-ozdetayac^="k:"], #formFields [data-kaynak]')).map(e => e.dataset.ozdetayac || e.dataset.kaynak) : []);
    l.forEach(x => { (anah[x] = anah[x] || []).push('Özet › ' + k); });
    await p.evaluate(() => { const b = document.getElementById('formIptal'); if (document.querySelector('#formOverlay.open') && b) b.click(); });
  }
  const ilk = Object.keys(anah).filter(k => k.indexOf('k:') === 0);
  const r = await p.evaluate(([ilk, tek]) => {
    const H = e => window.__ozerp.hesapla(e), sayi = s => Number(String(s).replace(/\./g, '').replace(',', '.'));
    const kuyruk = ilk.slice(), gor = {}, kotu = [], sayfa = {}; ilk.forEach(k => { gor[k] = 1; });
    while (kuyruk.length && Object.keys(sayfa).length < 800){
      const k = kuyruk.shift(); let x = null;
      try { x = H('kaynakSayfa(' + JSON.stringify(k) + ')'); } catch (e){ kotu.push(k + ': ' + e.message); continue; }
      if (!x || !x.t || !x.h){ kotu.push(k + ': sayfa çıkmadı'); continue; }
      sayfa[k] = (x.h.match(/class="oz-formul">([\s\S]*?)<\/div>/) || ['', ''])[1].replace(/<[^>]+>/g, ' ');
      const re = /data-(?:ozdetayac|kaynak)="(k:[^"]+)"/g; let m;
      while ((m = re.exec(x.h))){ const kk = m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'); if (!gor[kk]){ gor[kk] = 1; kuyruk.push(kk); } }
    }
    const uyumsuz = tek.filter(([k, n]) => sayfa[k] != null && !(sayfa[k].match(/\d[\d.]*(,\d+)?/g) || []).some(x => Math.abs(sayi(x) - sayi(n)) <= 1))
      .map(([k, n, t]) => t + ': ' + n + ' → ' + k + ' sayfasının formülünde yok (' + sayfa[k].replace(/\s+/g, ' ').trim().slice(0, 90) + ')');
    return { n: Object.keys(sayfa).length, kotu: kotu, uyumsuz: uyumsuz, log: H('errorLog.slice()') };
  }, [ilk, tek]);
  r.kotu.forEach(x => hatalar.push('kaynak ' + x + ' ← ' + ((anah[x.split(':').slice(0, 3).join(':')] || ['iç sayfa']).slice(0, 2).join(', '))));
  r.uyumsuz.slice(0, 20).forEach(x => hatalar.push(x));
  if (r.log.length) hatalar.push('kaynak sayfalarında ekrandaki hata kaydı: ' + r.log.join(' | '));
  // tıklama (olay sayfanın içinde üretilir: giriş ekranı açıkken de çalışır): Özet › Gider › Maaş → satır → geri
  const tikla = sec => p.evaluate(sec => { const el = document.querySelector(sec); if (el) el.click(); return !!el; }, sec);
  const baslik = () => p.evaluate(() => document.querySelector('#formOverlay.open') ? document.getElementById('formTitle').textContent : '');
  await p.evaluate(() => document.querySelector('.navbtn[data-tab="ozet"]').click()); await p.waitForTimeout(200);
  if (await p.$('#ozetCards [data-kaynak^="k:gidergrup:maas"]')){
    await tikla('#ozetCards [data-kaynak^="k:gidergrup:maas"]'); await p.waitForTimeout(250);
    const b1 = await baslik();
    if (!/gider › Maaş/.test(b1)) hatalar.push('Özet › Gider › Maaş satırı tıklanınca kaynak sayfası açılmadı (' + b1 + ')');
    else if (await p.$('#formFields tr[data-ozdetayac^="k:"]')){
      await tikla('#formFields tr[data-ozdetayac^="k:"] td:first-child'); await p.waitForTimeout(250);
      const b2 = await baslik(), geri = await p.$('#formFields [data-ozgeri]');
      if (!b2 || b2 === b1 || !geri) hatalar.push('kaynak sayfasında satıra tıklayınca alt sayfa ve "← geri" açılmadı (' + b2 + ')');
      else { await tikla('#formFields [data-ozgeri]'); await p.waitForTimeout(250); const b3 = await baslik(); if (b3 !== b1) hatalar.push('"← geri" önceki kaynak sayfasına dönmedi (' + b3 + ')'); }
    }
    await p.evaluate(() => { const b = document.getElementById('formIptal'); if (document.querySelector('#formOverlay.open') && b) b.click(); });
  } else hatalar.push('Özet › Gider kartında Maaş satırı tıklanır (data-kaynak) değil');
  return { hatalar, n: r.n, yer: ilk.length, tek: tek.length };
}

// Her sayfada belli başlı yerlere sağ tık: kayıt, tablo satırı, belge bağlantısı, sayfa başlığı, bölüm başlığı, Özet kartı, menüdeki sayfa
async function sagTikTara(p, sekmeler){
  const hatalar = [], YERLER = ['tr.tg-satir', '.recordrow[data-rid]', 'tbody tr', '[data-git]', '.pagehead h1', '.block-head h3', '.card'];
  let sayi = 0;
  for (const sekme of sekmeler){
    await p.evaluate(t => { const b = document.querySelector('.navbtn[data-tab="' + t + '"]'); if (b) b.click(); }, sekme);
    await p.waitForTimeout(120);
    for (const y of YERLER){
      const sec = await p.evaluate(([t, y]) => { const el = Array.from(document.querySelectorAll('#panel-' + t + ' ' + y)).find(e => e.offsetParent !== null); if (!el) return null; el.setAttribute('data-sagtik-test', '1'); return '[data-sagtik-test]'; }, [sekme, y]);
      if (!sec) continue;
      sayi++;
      const m = await sagTikla(p, sec);
      if (!m || !m.length) hatalar.push(sekme + ': "' + y + '" üstünde sağ tık programın menüsünü açmadı');
      await menuKapat(p);
      await p.evaluate(() => { const e = document.querySelector('[data-sagtik-test]'); if (e) e.removeAttribute('data-sagtik-test'); });
    }
    const kayit = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit.length) hatalar.push(sekme + ': sağ tıkta ekrandaki hata kaydı: ' + kayit.join(' | '));
    await p.evaluate(() => window.__ozerp.hesapla('errorLog.length = 0, 0'));
  }
  const m = await sagTikla(p, '.sidebar .navbtn[data-tab="stok"]'); sayi++;
  if (!m || m[0] !== '↗ Aç') hatalar.push('menüdeki sayfaya sağ tık: "Aç" ile başlamalı (' + JSON.stringify(m) + ')');
  await menuKapat(p);
  return { hatalar, sayi };
}

(async () => {
  const s = await baslat(ornekVeri(), 0);
  const tarayici = await chromium.launch();
  const hatalar = [];
  let sonuc = 0;
  try {
    const p = await programiAc(tarayici, s.port, hatalar);

    const sekmeler = await p.$$eval('.navbtn[data-tab]', l => l.map(b => b.dataset.tab));
    if (bu(1)){
    // 1) ölçümler
    const bulunan = {};
    for (const ad of Object.keys(OLCUMLER)){
      const r = await p.evaluate(ifade => { try { return { d: JSON.parse(JSON.stringify(window.__ozerp.hesapla(ifade))) }; } catch (e){ return { hata: String(e && e.message || e) }; } }, OLCUMLER[ad]);
      if (r.hata) hatalar.push(ad + ': ' + r.hata);
      bulunan[ad] = r.hata ? { HATA: r.hata } : yuvarla(r.d === undefined ? null : r.d);
    }
    if (guncelle){
      fs.writeFileSync(BEKLENEN, JSON.stringify(bulunan, null, 1) + '\n');
      console.log('beklenen.json yazıldı: ' + Object.keys(bulunan).length + ' ölçüm');
    } else {
      const beklenen = fs.existsSync(BEKLENEN) ? JSON.parse(fs.readFileSync(BEKLENEN, 'utf8')) : {};
      const l = [];
      Object.keys(bulunan).forEach(ad => { if (!(ad in beklenen)) l.push(ad + ': beklenen değer yok (--guncelle ile ekleyin)'); else farklar(bulunan[ad], beklenen[ad], ad, l); });
      Object.keys(beklenen).forEach(ad => { if (!(ad in bulunan)) l.push(ad + ': ölçüm kaldırılmış (--guncelle ile silin)'); });
      if (l.length){ sonuc = 1; console.log('✗ ' + l.length + ' fark:\n  ' + l.slice(0, 60).join('\n  ') + (l.length > 60 ? '\n  …' : '')); }
      else console.log('✓ ' + Object.keys(bulunan).length + ' ölçüm beklenenle aynı');
    }

    // 1b) mali müşavirin elle doğruladığı örnekler (test/musavir.json): --guncelle bunlara dokunmaz, tolerans içinde eşit olmalı
    const MUSAVIR = path.join(__dirname, 'musavir.json');
    const ornekler = fs.existsSync(MUSAVIR) ? JSON.parse(fs.readFileSync(MUSAVIR, 'utf8')) : [];
    const musavirFark = [];
    for (const o of ornekler){
      const r = await p.evaluate(ifade => { try { return { d: JSON.parse(JSON.stringify(window.__ozerp.hesapla(ifade))) }; } catch (e){ return { hata: String(e && e.message || e) }; } }, o.ifade);
      if (r.hata){ musavirFark.push(o.ad + ': ' + r.hata); continue; }
      const tol = o.tolerans == null ? 0.01 : o.tolerans;
      const esit = (x, y) => typeof y === 'number' ? typeof x === 'number' && Math.abs(x - y) <= tol
        : y && typeof y === 'object' ? x && typeof x === 'object' && Object.keys(y).every(k => esit(x[k], y[k])) : x === y;
      if (!esit(r.d, o.beklenen)) musavirFark.push(o.ad + ' (' + (o.kaynak || 'müşavir') + '): beklenen ' + JSON.stringify(o.beklenen) + ', program ' + JSON.stringify(yuvarla(r.d)));
    }
    if (ornekler.length){
      if (musavirFark.length){ sonuc = 1; console.log('✗ müşavir örnekleri: ' + musavirFark.length + ' fark:\n  ' + musavirFark.join('\n  ')); }
      else console.log('✓ ' + ornekler.length + ' müşavir örneği tutuyor');
    }
    }

    if (bu(2)){
    // 2) bütün sekmeler açılır; her birinde sayfa / konsol hatası ya da ekrandaki hata kaydı aranır
    if (ekran) fs.mkdirSync(path.join(__dirname, 'ekran'), { recursive: true });
    for (const sekme of sekmeler){
      const once = hatalar.length;
      await p.evaluate(t => { const b = document.querySelector('.navbtn[data-tab="' + t + '"]'); if (b) b.click(); }, sekme);
      await p.waitForTimeout(250);
      const kayit = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
      if (kayit.length) hatalar.push(sekme + ': ekrandaki hata kaydı: ' + kayit.join(' | '));
      await p.evaluate(() => window.__ozerp.hesapla('errorLog.length = 0, 0'));
      for (let i = once; i < hatalar.length; i++) if (!hatalar[i].startsWith(sekme + ':')) hatalar[i] = sekme + ': ' + hatalar[i];
      if (ekran) await p.screenshot({ path: path.join(__dirname, 'ekran', sekme + '.png') });
    }
    console.log((hatalar.length ? '✗' : '✓') + ' ' + sekmeler.length + ' sekme açıldı' + (hatalar.length ? ', ' + hatalar.length + ' hata:\n  ' + hatalar.join('\n  ') : ', hata yok'));
    if (hatalar.length) sonuc = 1;
    }

    if (bu(3)){
    // 3) r446: satış faturasına tıklama kartı açar (önizleme yalnız menüden), çift tıklama düzenler; sağ tık her sayfada programın menüsünü açar
    const tikHata = await fatura(p);
    const sagTik = await sagTikTara(p, sekmeler);
    const l3 = tikHata.concat(sagTik.hatalar, hatalar.splice(0));
    console.log((l3.length ? '✗' : '✓') + ' fatura tıklaması ve sağ tık: ' + sagTik.sayi + ' yerde menü denendi' + (l3.length ? ', ' + l3.length + ' hata:\n  ' + l3.join('\n  ') : ', hata yok'));
    if (l3.length) sonuc = 1;
    }

    if (bu(4)){
    // 4) r447: Kasa & Banka bakiye grafiği
    const kg = await kasaGrafik(p);
    const l4 = kg.l.concat(hatalar.splice(0));
    const kayit4 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit4.length) l4.push('ekrandaki hata kaydı: ' + kayit4.join(' | '));
    console.log((l4.length ? '✗' : '✓') + ' kasa & banka grafiği: toplam ve ' + kg.n + ' hesabın bakiyesi' + (l4.length ? ', ' + l4.length + ' hata:\n  ' + l4.join('\n  ') : ' tutuyor, üzerine gelme ve güne tıklama çalışıyor'));
    if (l4.length) sonuc = 1;
    }

    if (bu(5)){
    // 5) r460: hesaplanan rakamların kaynak sayfaları
    const ky = await kaynakTara(p, sekmeler);
    const l5 = ky.hatalar.concat(hatalar.splice(0));
    console.log((l5.length ? '✗' : '✓') + ' kaynak sayfaları: ' + ky.yer + ' tıklanır rakamdan ' + ky.n + ' sayfa açıldı, ' + ky.tek + ' rakam sayfasıyla karşılaştırıldı' + (l5.length ? ', ' + l5.length + ' hata:\n  ' + l5.join('\n  ') : ', hepsi tutuyor; tıklama ve geri çalışıyor'));
    if (l5.length) sonuc = 1;
    }

    if (bu(6)){
    // 6) r465: CNC programı (CAM) — çizim okuma, NC metni, benzetim
    const cm = await cam(p);
    const l6 = cm.l.concat(hatalar.splice(0));
    const kayit6 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit6.length) l6.push('ekrandaki hata kaydı: ' + kayit6.join(' | '));
    console.log((l6.length ? '✗' : '✓') + ' CNC programı (CAM): ' + cm.n + ' denetim' + (l6.length ? ', ' + l6.length + ' hata:\n  ' + l6.join('\n  ') : ', hata yok'));
    if (l6.length) sonuc = 1;
    }

    if (bu(7)){
    // 7) r468: CNC canlı izleme (sahte köprü verisiyle)
    const l7 = (await cncDene(p)).concat(hatalar.splice(0));
    const kayit7 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit7.length) l7.push('ekrandaki hata kaydı: ' + kayit7.join(' | '));
    console.log((l7.length ? '✗' : '✓') + ' CNC canlı izleme: köprü verisi, duruş nedeni, üretime aktarma, köprü susunca uyarı' + (l7.length ? ', ' + l7.length + ' hata:\n  ' + l7.join('\n  ') : ' tutuyor'));
    if (l7.length) sonuc = 1;
    }

    if (bu(8)){
    // 8) r471: hızlı listeler (parça parça çizim, istenince dolan kart) ve surum.json
    const ls = await listeDene(p), l8 = ls.l.concat(hatalar.splice(0));
    const kayit8 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit8.length) l8.push('ekrandaki hata kaydı: ' + kayit8.join(' | '));
    console.log((l8.length ? '✗' : '✓') + ' hızlı listeler: ' + ls.n + ' üretim kaydı, ' + ls.f + ' fatura' + (l8.length ? ', ' + l8.length + ' hata:\n  ' + l8.join('\n  ') : '; arama, toplam, CSV, kayda gitme ve kaydırma bütün kayıtlarda çalışıyor'));
    if (l8.length) sonuc = 1;
    }

    if (bu(9)){
    // 9) r472: tek görünüm dili (ölçüler ve renkler değişkenden, sayfada tek ana düğme, düğmede emoji yok, iki haneli tutar)
    const ts = await tasarimDene(p, sekmeler), l9 = ts.l.concat(hatalar.splice(0));
    console.log((l9.length ? '✗' : '✓') + ' görünüm: ' + ts.n + ' stil kuralı, ' + sekmeler.length + ' sayfa' + (l9.length ? ', ' + l9.length + ' hata:\n  ' + l9.join('\n  ') : '; ölçü ve renkler tek yerden, sayfada tek ana düğme, tutarlar iki haneli'));
    if (l9.length) sonuc = 1;
    }

    if (bu(10)){
    // 10) r474: sade liste sayfaları ve telefon düzeni
    const tl = await telefonDene(p, sekmeler), l10 = tl.l.concat(hatalar.splice(0));
    const kayit10 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit10.length) l10.push('ekrandaki hata kaydı: ' + kayit10.join(' | '));
    console.log((l10.length ? '✗' : '✓') + ' sade listeler ve telefon: ' + tl.ozetli + ' sayfada iki satırlık özet' + (l10.length ? ', ' + l10.length + ' hata:\n  ' + l10.join('\n  ') : '; tarihle arama, menüler, indirme ve seçim çalışıyor'));
    if (l10.length) sonuc = 1;
    }

    if (bu(11)){
    // 11) r476: akıcı gezinme (kaldığı yerden açılma, sabit üst çubuk)
    const gz = await gezinmeDene(p, sekmeler), l11 = gz.l.concat(hatalar.splice(0));
    const kayit11 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit11.length) l11.push('ekrandaki hata kaydı: ' + kayit11.join(' | '));
    console.log((l11.length ? '✗' : '✓') + ' akıcı gezinme: ' + gz.n + ' geri dönüş' + (l11.length ? ', ' + l11.length + ' hata:\n  ' + l11.join('\n  ') : ' kaldığı yerden; üst çubuk sabit'));
    if (l11.length) sonuc = 1;
    }

    if (bu(12)){
    // 12) r477: açık sayfalar şeridi ve klavye kısayolları
    const sr = await seritDene(p), l12 = sr.l.concat(hatalar.splice(0));
    const kayit12 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit12.length) l12.push('ekrandaki hata kaydı: ' + kayit12.join(' | '));
    console.log((l12.length ? '✗' : '✓') + ' açık sayfalar şeridi ve kısayollar: ' + sr.n + ' denetim' + (l12.length ? ', ' + l12.length + ' hata:\n  ' + l12.join('\n  ') : ', hata yok'));
    if (l12.length) sonuc = 1;
    }

    if (bu(13)){
    // 13) r478: geniş ekranda liste solda, seçilen kayıt sağda
    const yy = await yanyanaDene(p, sekmeler), l13 = yy.l.concat(hatalar.splice(0));
    const kayit13 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit13.length) l13.push('ekrandaki hata kaydı: ' + kayit13.join(' | '));
    console.log((l13.length ? '✗' : '✓') + ' liste solda, kayıt sağda: ' + yy.n + ' denetim' + (l13.length ? ', ' + l13.length + ' hata:\n  ' + l13.join('\n  ') : ', hata yok'));
    if (l13.length) sonuc = 1;
    }

    if (bu(14)){
    // 14) r479: cihazdaki veri kopyasıyla hızlı açılış (kendi tarayıcı profillerinde, taklit bulut veritabanıyla)
    const kp = await kopyaDene(tarayici, SAAT);
    console.log((kp.l.length ? '✗' : '✓') + ' cihazdaki kopyayla açılış: ' + kp.n + ' denetim' + (kp.l.length ? ', ' + kp.l.length + ' hata:\n  ' + kp.l.join('\n  ') : '; yalnız yöneticide durur, eski veriyle kayıt yapılmaz'));
    if (kp.l.length) sonuc = 1;
    }

    if (bu(15)){
    // 15) r480: yavaş internette program dosyasının cihazdan açılması (sw.js; taklit programla, yerel sunucuda)
    const pr = await programDene(tarayici);
    console.log((pr.l.length ? '✗' : '✓') + ' program dosyası: ' + pr.n + ' denetim' + (pr.l.length ? ', ' + pr.l.length + ' hata:\n  ' + pr.l.join('\n  ') : '; internet 1,5 saniyede vermezse cihazdaki son sürüm açılır'));
    if (pr.l.length) sonuc = 1;
    }

    if (bu(16)){
    // 16) r483: gece modu (düğme, her sayfada okunurluk, beyaz kâğıt)
    const gc = await geceDene(p, sekmeler), l16 = gc.l.concat(hatalar.splice(0));
    console.log((l16.length ? '✗' : '✓') + ' gece modu: ' + gc.n + ' sayfa' + (l16.length ? ', ' + l16.length + ' hata:\n  ' + l16.join('\n  ') : ' okunur; önizleme ve yazıcı çıktısı beyaz kalır'));
    if (l16.length) sonuc = 1;
    }

    if (bu(17)){
    // 17) r484: Üretim Kayıtları ve Duruş Kayıtları'ndaki grafik
    const gr = await grafikDene(p), l17 = gr.l.concat(hatalar.splice(0));
    const kayit17 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit17.length) l17.push('ekrandaki hata kaydı: ' + kayit17.join(' | '));
    console.log((l17.length ? '✗' : '✓') + ' üretim ve duruş grafikleri: ' + gr.n + ' denetim' + (l17.length ? ', ' + l17.length + ' hata:\n  ' + l17.join('\n  ') : '; toplamlar Özet ve listeyle aynı, tıklayınca liste süzülür'));
    if (l17.length) sonuc = 1;
    }

    if (bu(18)){
    // 18) r485: Kâr Durumu (kazanıyor muyuz, ne durumdayız, ne geldi ne gitti)
    const kr = await karDene(p), l18 = kr.l.concat(hatalar.splice(0));
    const kayit18 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit18.length) l18.push('ekrandaki hata kaydı: ' + kayit18.join(' | '));
    console.log((l18.length ? '✗' : '✓') + ' kâr durumu: ' + kr.n + ' denetim' + (l18.length ? ', ' + l18.length + ' hata:\n  ' + l18.join('\n  ') : '; rakamlar Özet\'le aynı, tahmin yok'));
    if (l18.length) sonuc = 1;
    }

    if (bu(19)){
    // 19) r493: Ana Sayfa (simgeler, bekleyen işler, Atölye, yetki) ve programın hangi sayfayla açıldığı
    const an = await Promise.all([anaDene(p), acilisDene(tarayici, SAAT)]), l19 = an[0].l.concat(an[1].l, hatalar.splice(0));
    const kayit19 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit19.length) l19.push('ekrandaki hata kaydı: ' + kayit19.join(' | '));
    console.log((l19.length ? '✗' : '✓') + ' ana sayfa: ' + (an[0].n + an[1].n) + ' denetim' + (l19.length ? ', ' + l19.length + ' hata:\n  ' + l19.join('\n  ') : '; sayılar Özet\'le aynı, tutar yazmaz, sıra Üretim Planı\'yla aynı, düzen kişinin kaydında'));
    if (l19.length) sonuc = 1;
    }

    if (bu(20)){
    // 20) r497: Aylık Kapasite: net kâr + amortisman + KDV'den kalan = elde kalan
    const ak = await kapasiteDene(p), l20 = ak.l.concat(hatalar.splice(0));
    const kayit20 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit20.length) l20.push('ekrandaki hata kaydı: ' + kayit20.join(' | '));
    console.log((l20.length ? '✗' : '✓') + ' aylık kapasite: ' + ak.n + ' denetim' + (l20.length ? ', ' + l20.length + ' hata:\n  ' + l20.join('\n  ') : '; elle hesapla aynı, tablonun sonu toplanınca elde kalan'));
    if (l20.length) sonuc = 1;
    }

    if (bu(21)){
    // 21-24, 26) r498: iki cihazda aynı anda kayıt, ₺ / $ sipariş faturası, yıl yıl maaş hesabı; r499: belge numarası; r501: giriş hesapları (kendi pencerelerinde; numara sonra: makine yavaşlamasın)
    const r498 = await Promise.all([ikiCihazDene(tarayici, SAAT), dovizDene(tarayici, SAAT), maasDene(tarayici)]); r498.push(...await Promise.all([numaraDene(tarayici, SAAT), hesapDene(tarayici, SAAT)]));
    [['iki cihazda kayıt', '; ikisinin satırı da kalır, stok ikisini de sayar'], ['₺ / $ / € sipariş', '; fatura, irsaliye, iade ve risk kendi para biriminden çevrilir'], ['maaş hesabı', '; her ay kendi yılının asgari ücreti ve dilimleriyle'], ['belge numarası', '; aynı numara iki kez verilmez, kaydedilemeyen numara boşa gitmez'], ['giriş hesapları', '; herkesin hesabı kendi kaydında, çıkış yalnız o cihazı kapatır']].forEach(([ad, son], i) => {
      const x = r498[i]; console.log((x.l.length ? '✗ ' : '✓ ') + ad + ': ' + x.n + ' denetim' + (x.l.length ? ', ' + x.l.length + ' hata:\n  ' + x.l.join('\n  ') : son)); if (x.l.length) sonuc = 1;
    });
    }

    if (bu(22)){
    // 25) r500: her yerde arama (belgelerin satırları dahil) ve sağda açılan kayıt
    const ar = await aramaDene(p), l25 = ar.l.concat(hatalar.splice(0));
    const kayit25 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit25.length) l25.push('ekrandaki hata kaydı: ' + kayit25.join(' | '));
    console.log((l25.length ? '✗' : '✓') + ' her yerde arama: ' + ar.n + ' denetim' + (l25.length ? ', ' + l25.length + ' hata:\n  ' + l25.join('\n  ') : '; belgenin satırı bulunur, kayıt sayfadan çıkmadan sağda açılır, yetkisiz kayıt çıkmaz'));
    if (l25.length) sonuc = 1;
    }
  } catch (e){
    console.log('✗ test çalışamadı: ' + (e && e.stack || e));
    sonuc = 1;
  } finally {
    await tarayici.close();
    s.sunucu.close();
  }
  process.exit(sonuc);
})();
