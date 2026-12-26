// r483: gece modu — düğme rengi değiştirir ve seçim sayfa yenilenince durur; her sayfada yazı zemininden ayrılır (karşıtlık en az 4,5);
// önizleme kâğıdı ve yazıcı çıktısı gece de gündüz renklerindedir. Bilerek soluk yazılanlar (pasif düğme, yarı saydam öğe) sayılmaz.
'use strict';

// Sayfada çalışır: karşıtlığı 4,5'in altında kalan yazılar
function solukYazilar(){
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), bellek = {}, cik = {};
  const rgba = c => { if (bellek[c]) return bellek[c]; cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return bellek[c] = [d[0], d[1], d[2], d[3] / 255]; };
  const ust = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const isik = c => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const zemin = e => { const y = []; for (let x = e; x; x = x.parentElement){ const c = rgba(getComputedStyle(x).backgroundColor); if (c[3] > 0) y.push(c); if (c[3] > .999) break; } return y.reverse().reduce((a, c) => ust(c, a), rgba(getComputedStyle(document.documentElement).backgroundColor)); };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());){
    const t = n.nodeValue.trim(), e = n.parentElement;
    if (!t || /^(script|style|title|option)$/i.test(e.tagName) || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    let solgun = false; for (let x = e; x; x = x.parentElement) if (+getComputedStyle(x).opacity < 1 || x.disabled){ solgun = true; break; }
    if (solgun) continue;
    const svg = e instanceof SVGElement, cs = getComputedStyle(e), z = zemin(svg ? e.ownerSVGElement.parentElement : e), a = isik(ust(rgba(svg ? cs.fill : cs.color), z)), b = isik(z), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (k < 4.5) cik[e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '') + ' «' + t.slice(0, 25) + '» ' + k.toFixed(1)] = 1;
  }
  return Object.keys(cik);
}

async function geceDene(p, sekmeler){
  const l = [], tema = () => p.evaluate(() => [document.documentElement.getAttribute('data-tema') || '', localStorage.getItem('ozerp_tema') || '', getComputedStyle(document.documentElement).colorScheme].join(' '));
  const tikla = sec => p.evaluate(s => document.querySelector(s).click(), sec), git = s => tikla('.navbtn[data-tab="' + s + '"]');
  const esit = (ad, bulunan, beklenen) => { if (String(bulunan) !== String(beklenen)) l.push(ad + ': beklenen ' + beklenen + ', bulunan ' + bulunan); };
  esit('açılış gündüz', await tema(), '  light');
  await tikla('#temaBtn'); esit('düğme geceye geçirir', await tema(), 'koyu koyu dark');
  let n = 0;
  for (const s of sekmeler){
    await git(s); await p.waitForTimeout(80); n++;
    (await p.evaluate(solukYazilar)).slice(0, 5).forEach(x => l.push(s + ': gece modunda okunmuyor: ' + x));
  }
  await git('faturalar'); await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('#panel-faturalar tr.tg-satir').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))); await p.waitForTimeout(200);
  await p.evaluate(() => { const b = document.querySelector('#panel-faturalar [data-ftronizle]'); if (b) b.click(); }); await p.waitForTimeout(400);
  esit('önizleme kâğıdı beyaz', await p.evaluate(() => { const k = document.querySelector('#onizOverlay.open .oniz-kagit'), c = k && getComputedStyle(k); return c && [c.backgroundColor, c.color, c.getPropertyValue('--ink').trim()].join(' '); }), 'rgb(255, 255, 255) rgb(0, 0, 0) #15202B');
  await p.evaluate(() => window.__ozerp.hesapla('onizKapat(), 0'));
  await p.emulateMedia({ media: 'print' });
  esit('yazıcıya gündüz renkleri', await p.evaluate(() => { const c = getComputedStyle(document.documentElement); return c.getPropertyValue('--surface').trim() + ' ' + c.colorScheme; }), '#FFFFFF light');
  await p.emulateMedia({ media: null });
  // yenileyince ilk çizimden önce uygulanır: seçim <head>'deki satırdan gelir
  esit('açılıştaki satır stilden önce', await p.evaluate(async () => { const h = await (await fetch('/')).text(), i = h.indexOf("localStorage.getItem('ozerp_tema')"); return i > 0 && i < h.indexOf('<style>'); }), true);
  await tikla('#temaBtn'); esit('düğme gündüze döndürür', await tema(), ' acik light');
  await p.evaluate(() => localStorage.removeItem('ozerp_tema'));
  return { l, n };
}
module.exports = { geceDene };
