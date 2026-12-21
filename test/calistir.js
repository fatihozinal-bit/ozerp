// OzERP otomatik testleri
//   node test/calistir.js             ölçümleri beklenenle karşılaştırır, bütün sekmeleri açıp hata arar
//   node test/calistir.js --guncelle  test/beklenen.json'u şimdiki sonuçlarla yeniden yazar (bilerek yapılan bir değişiklikten sonra;
//                                     farkı `git diff test/beklenen.json` ile inceleyip öyle kaydedin)
//   node test/calistir.js --ekran     ayrıca test/ekran/ klasörüne her sekmenin ekran görüntüsünü yazar
// Program test sunucusunda (test/sunucu.js) örnek veriyle (test/ornek-veri.js) açılır; saat 08.12.2026 10:00 (İstanbul) sabittir.
// Gerçek veriye (Supabase / klasör) hiç bağlanmaz. Gereken: Node 18+, playwright (npm install && npx playwright install chromium).
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { baslat } = require('./sunucu');
const { ornekVeri } = require('./ornek-veri');
const OLCUMLER = require('./olcumler');

const BEKLENEN = path.join(__dirname, 'beklenen.json');
const SAAT = '2026-12-08T10:00:00+03:00';
const guncelle = process.argv.includes('--guncelle'), ekran = process.argv.includes('--ekran');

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
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(SAAT));
  p.on('pageerror', e => hatalar.push('sayfa hatası: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') hatalar.push('konsol: ' + m.text().slice(0, 300)); });
  p.on('dialog', d => d.dismiss().catch(() => {}));
  await p.goto('http://127.0.0.1:' + port + '/');
  await p.waitForFunction(() => window.__ozerp && window.__ozerp.state().config && document.querySelector('#ozetCards .card'), null, { timeout: 30000 });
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
  if (!m || m[0] !== '▾ Kartı aç' || m[1] !== '👁 Önizle') l.push('satış faturası sağ tık menüsü: ilk iki öğe "Kartı aç", "Önizle" olmalı (' + JSON.stringify(m && m.slice(0, 3)) + ')');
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

// r462: akıcı arayüz katmanı (giriş yapılınca çalışır): açık sayfalar şeridi, kaydırma hafızası (şerit ve Geri), menüden açılan sayfa
// başından, konum yolu, sabit üst çubuk, Alt+1 / Alt+W, ? penceresi, şeritte sağ tık. Test sunucusunda ilk yönetici hesabı açılarak girilir.
async function akiciArayuz(p){
  const l = [];
  const git = t => p.evaluate(t => document.querySelector('.navbtn[data-tab="' + t + '"]').click(), t);
  const aktif = () => p.evaluate(() => document.querySelector('.navbtn.active[data-tab]').dataset.tab);
  const sy = () => p.evaluate(() => Math.round(scrollY));
  if (await p.evaluate(() => document.getElementById('userGateOverlay').classList.contains('open'))){
    await p.fill('#ilkAd', 'Test Yönetici'); await p.fill('#ilkParola', 'test1234'); await p.fill('#ilkParola2', 'test1234');
    await p.click('#ilkOlusturBtn'); await p.waitForTimeout(800);
  }
  if (await p.evaluate(() => document.getElementById('userGateOverlay').classList.contains('open'))) return ['giriş yapılamadı (ilk yönetici hesabı)'];
  await p.evaluate(() => localStorage.removeItem('ozerp_acik_sayfalar_v1'));
  await git('ozet'); await p.waitForTimeout(150);
  await git('stok'); await p.waitForTimeout(150);
  await git('tanimlar'); await p.waitForTimeout(250);
  const seritte = await p.evaluate(() => Array.from(document.querySelectorAll('#acikSayfalar [data-assekme]')).map(e => e.dataset.assekme));
  if (['ozet', 'stok', 'tanimlar'].some(t => !seritte.includes(t))) l.push('şerit: açılan sayfalar sekme olmalı (' + JSON.stringify(seritte) + ')');
  const yol = await p.evaluate(() => { const e = document.querySelector('#panel-tanimlar > #sayfaYolu'); return e && !e.hidden ? e.textContent : null; });
  if (yol !== 'Parametreler') l.push('konum yolu: Tanımlar\'da "Parametreler" yazmalı (' + JSON.stringify(yol) + ')');
  await git('faturalar'); await p.waitForTimeout(150);
  const yol2 = await p.evaluate(() => { const e = document.getElementById('sayfaYolu'); return e && !e.hidden && e.parentNode.id === 'panel-faturalar' ? e.textContent : null; });
  if (yol2 !== 'Hareketler›Faturalar') l.push('konum yolu: Satış Faturaları\'nda "Hareketler › Faturalar" yazmalı (' + JSON.stringify(yol2) + ')');
  await git('tanimlar'); await p.waitForTimeout(200);
  await p.evaluate(() => window.scrollTo(0, 1200)); await p.waitForTimeout(250);
  const y0 = await sy();
  if (y0 < 600) l.push('Tanımlar kaydırılamadı (' + y0 + ')');
  // sabit üst çubuk: kaydırınca menünün hemen altında
  const ust = await p.evaluate(() => { const tb = document.querySelector('main > .topbar'), sb = document.querySelector('.sidebar'); return { tb: Math.round(tb.getBoundingClientRect().top), sb: Math.round(sb.getBoundingClientRect().bottom) }; });
  if (Math.abs(ust.tb - ust.sb) > 2) l.push('üst çubuk kaydırınca menünün altında sabit kalmalı (' + JSON.stringify(ust) + ')');
  await p.click('#acikSayfalar [data-assekme="stok"]'); await p.waitForTimeout(300);
  if (await aktif() !== 'stok' || await sy() !== 0) l.push('şeritten Stok açılmalı, sayfa başından (' + await aktif() + ', ' + await sy() + ')');
  await p.click('#acikSayfalar [data-assekme="tanimlar"]'); await p.waitForTimeout(350);
  const y1 = await sy();
  if (await aktif() !== 'tanimlar' || Math.abs(y1 - y0) > 3) l.push('şeritten dönülen sayfa kaldığı yerden açılmalı (' + y0 + ' → ' + y1 + ')');
  await git('musteriler'); await p.waitForTimeout(200);
  await p.goBack(); await p.waitForTimeout(450);
  const y2 = await sy();
  if (await aktif() !== 'tanimlar' || Math.abs(y2 - y0) > 3) l.push('Geri ile dönülen sayfa kaldığı yerden açılmalı (' + await aktif() + ', ' + y0 + ' → ' + y2 + ')');
  await git('stok'); await p.waitForTimeout(150); await git('tanimlar'); await p.waitForTimeout(250);
  if (await sy() !== 0) l.push('menüden açılan sayfa başından açılmalı (' + await sy() + ')');
  await p.keyboard.press('Alt+Digit1'); await p.waitForTimeout(250);
  if (await aktif() !== 'ozet') l.push('Alt+1 şeritteki ilk sayfayı (Özet) açmalı (' + await aktif() + ')');
  await git('stok'); await p.waitForTimeout(200);
  await p.keyboard.press('Alt+KeyW'); await p.waitForTimeout(250);
  const kapandi = await p.evaluate(() => !document.querySelector('#acikSayfalar [data-assekme="stok"]') && document.querySelector('.navbtn.active[data-tab]').dataset.tab !== 'stok');
  if (!kapandi) l.push('Alt+W bulunulan sayfayı şeritten kapatıp yandakini açmalı');
  await p.keyboard.press('Shift+Slash'); await p.waitForTimeout(200);
  if (!await p.evaluate(() => !!document.querySelector('.ks-overlay.open'))) l.push('? klavye kısayolları penceresini açmalı');
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  if (await p.evaluate(() => !!document.querySelector('.ks-overlay.open'))) l.push('Esc kısayol penceresini kapatmalı');
  const m = await sagTikla(p, '#acikSayfalar .as-sekme');
  if (!m || m[0] !== '↗ Aç' || !m.some(x => /Kapat/.test(x))) l.push('şeritteki sekmeye sağ tık: "Aç" ve "Kapat" olmalı (' + JSON.stringify(m) + ')');
  await menuKapat(p);
  await p.click('#gorunumBtn'); await p.waitForTimeout(150);
  await p.click('[data-gpyogun="rahat"]'); await p.waitForTimeout(150);
  if (!await p.evaluate(() => document.body.classList.contains('yogun-rahat'))) l.push('Görünüm › Rahat seçilince yoğunluk değişmeli');
  await p.click('[data-gpyogun="siki"]'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  if (await p.evaluate(() => !document.getElementById('gorunumPop').hidden)) l.push('Esc Görünüm penceresini kapatmalı');
  const kayit = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
  if (kayit.length) l.push('ekrandaki hata kaydı: ' + kayit.join(' | '));
  return l;
}

(async () => {
  const s = await baslat(ornekVeri(), 0);
  const tarayici = await chromium.launch();
  const hatalar = [];
  let sonuc = 0;
  try {
    const p = await programiAc(tarayici, s.port, hatalar);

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

    // 2) bütün sekmeler açılır; her birinde sayfa / konsol hatası ya da ekrandaki hata kaydı aranır
    const sekmeler = await p.$$eval('.navbtn[data-tab]', l => l.map(b => b.dataset.tab));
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

    // 3) r446: satış faturasına tıklama kartı açar (önizleme yalnız menüden), çift tıklama düzenler; sağ tık her sayfada programın menüsünü açar
    const tikHata = await fatura(p);
    const sagTik = await sagTikTara(p, sekmeler);
    const l3 = tikHata.concat(sagTik.hatalar, hatalar.splice(0));
    console.log((l3.length ? '✗' : '✓') + ' fatura tıklaması ve sağ tık: ' + sagTik.sayi + ' yerde menü denendi' + (l3.length ? ', ' + l3.length + ' hata:\n  ' + l3.join('\n  ') : ', hata yok'));
    if (l3.length) sonuc = 1;

    // 4) r447: Kasa & Banka bakiye grafiği
    const kg = await kasaGrafik(p);
    const l4 = kg.l.concat(hatalar.splice(0));
    const kayit4 = await p.evaluate(() => window.__ozerp.hesapla('errorLog.slice()'));
    if (kayit4.length) l4.push('ekrandaki hata kaydı: ' + kayit4.join(' | '));
    console.log((l4.length ? '✗' : '✓') + ' kasa & banka grafiği: toplam ve ' + kg.n + ' hesabın bakiyesi' + (l4.length ? ', ' + l4.length + ' hata:\n  ' + l4.join('\n  ') : ' tutuyor, üzerine gelme ve güne tıklama çalışıyor'));
    if (l4.length) sonuc = 1;

    // 5) r460: hesaplanan rakamların kaynak sayfaları
    const ky = await kaynakTara(p, sekmeler);
    const l5 = ky.hatalar.concat(hatalar.splice(0));
    console.log((l5.length ? '✗' : '✓') + ' kaynak sayfaları: ' + ky.yer + ' tıklanır rakamdan ' + ky.n + ' sayfa açıldı, ' + ky.tek + ' rakam sayfasıyla karşılaştırıldı' + (l5.length ? ', ' + l5.length + ' hata:\n  ' + l5.join('\n  ') : ', hepsi tutuyor; tıklama ve geri çalışıyor'));
    if (l5.length) sonuc = 1;

    // 6) r462: akıcı arayüz (en sonda: test sunucusunda ilk yönetici hesabını açıp giriş yapar)
    const l6 = (await akiciArayuz(p)).concat(hatalar.splice(0));
    console.log((l6.length ? '✗' : '✓') + ' akıcı arayüz: açık sayfalar şeridi, kaydırma hafızası, konum yolu, sabit üst çubuk, kısayollar' + (l6.length ? ', ' + l6.length + ' hata:\n  ' + l6.join('\n  ') : ' çalışıyor'));
    if (l6.length) sonuc = 1;
  } catch (e){
    console.log('✗ test çalışamadı: ' + (e && e.stack || e));
    sonuc = 1;
  } finally {
    await tarayici.close();
    s.sunucu.close();
  }
  process.exit(sonuc);
})();
