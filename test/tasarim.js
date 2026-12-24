// r472: tek görünüm dili — yazı boyutu, köşe, gölge ve renk yalnız :root'taki değişkenlerden gelir; sayfada tek mavi (ana) düğme vardır;
// düğmelerde emoji değil çizgi simge kullanılır; para işaretli tutar tam sayı ya da iki hanelidir. Yazdırma stilleri bu kuralların dışındadır.
'use strict';
const fs = require('fs');
const path = require('path');
const DOSYA = path.resolve(__dirname, '..', 'index.html');
const YAZDIRMA = /printArea|oniz-kagit|etiket-kutu|print-|firma-baslik|kagit|\.cikti-(?:not|imza|altbilgi)|\.ck-|\.pdf-/;
const EMOJI = '[\\u{1F300}-\\u{1FAFF}⚙☀✉✎⇩⬇⛶☑⏸☰▦⧉]';

function stilDene(){
  const l = [], html = fs.readFileSync(DOSYA, 'utf8');
  let css = html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>')).replace(/\/\*[\s\S]*?\*\//g, '');
  const tanimli = new Set(Array.from(css.matchAll(/(--[\w-]+)\s*:/g), m => m[1]).concat(Array.from(html.matchAll(/setProperty\('(--[\w-]+)'/g), m => m[1]), Array.from(html.matchAll(/style="[^"]*?(--[\w-]+)\s*:/g), m => m[1])));
  for (const m of html.matchAll(/var\((--[\w-]+)\s*\)/g)) if (!tanimli.has(m[1])) l.push('tanımsız renk / ölçü değişkeni: ' + m[1]);
  css = css.replace(/@page[^{]*\{[^}]*\}/g, '');
  // @media print bloğu çıkarılır
  for (let i; (i = css.search(/@media\s+print/)) > -1;){ let d = 0, j = css.indexOf('{', i); do { if (css[j] === '{') d++; else if (css[j] === '}') d--; j++; } while (d && j < css.length); css = css.slice(0, i) + css.slice(j); }
  let n = 0;
  for (const m of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)){
    const sec = m[1].trim().replace(/\s+/g, ' '); if (/^:root/.test(sec) || YAZDIRMA.test(sec)) continue;
    n++;
    const bak = (ad, re, uygun) => { for (const x of m[2].matchAll(re)) if (!uygun(x[1].trim())) l.push(sec.slice(0, 70) + ' → ' + ad + ': ' + x[1].trim().slice(0, 60)); };
    bak('yazı boyutu', /font-size\s*:\s*([^;]+)/g, v => /^(var\(--y|calc\(var\(--y|clamp\(var\(--y|inherit|0(?: !important)?$|\d*\.?\d+em|100%)/.test(v));
    bak('köşe', /border-radius\s*:\s*([^;]+)/g, v => v.replace(/!important/, '').trim().split(/\s+/).every(x => /^(0|50%|inherit|var\(--k\d\))$/.test(x)));
    bak('gölge', /box-shadow\s*:\s*([^;]+)/g, v => /^(none|var\(--g\d\))/.test(v) || /^inset\b/.test(v) || /^0 (?:0 0 \d|1px 0 var\()/.test(v));
    bak('renk', /(?:^|[;\s])(?:color|background|background-color|border(?:-\w+)*|fill|stroke|outline)\s*:\s*([^;]+)/g, v => !/#[0-9a-f]{3,8}\b|rgba?\(/i.test(v));
  }
  for (const m of html.slice(html.indexOf('</style>')).matchAll(new RegExp('<button(?:[^<>]|=>)*?>\\s*' + EMOJI, 'gu'))) l.push('düğmede emoji: ' + m[0].slice(-60));
  return { l, n };
}

async function tasarimDene(p, sekmeler){
  const { l, n } = stilDene();
  for (const s of sekmeler){
    await p.evaluate(s => document.querySelector('.navbtn[data-tab="' + s + '"]').click(), s);
    await p.waitForTimeout(120);
    const r = await p.evaluate(emoji => {
      const a = document.querySelector('.panel.active'), gor = e => e.offsetParent !== null, re = new RegExp(emoji, 'u'), t = [];
      const ana = [...a.querySelectorAll('.btn:not(.secondary):not(.danger)')].filter(gor).map(b => b.textContent.trim());
      if (ana.length > 1) t.push(ana.length + ' ana düğme (' + ana.slice(0, 4).join(', ') + ')');
      [...document.querySelectorAll('button')].filter(gor).forEach(b => { if (re.test(b.textContent)) t.push('düğmede emoji: ' + b.textContent.trim().slice(0, 30)); });
      const w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
      for (let x; (x = w.nextNode());){ const m = /[€₺]\s?[−-]?\d[\d.]*,\d(?!\d)(?! ?(?:Mn|bin))/.exec(x.nodeValue); if (m && gor(x.parentElement) && !/kur/i.test((x.parentElement.closest('table') || x.parentElement).textContent)) t.push('tek haneli kuruş: ' + x.nodeValue.trim().slice(0, 40)); }
      return [...new Set(t)].slice(0, 5);
    }, EMOJI);
    r.forEach(x => l.push(s + ': ' + x));
  }
  return { l, n };
}
module.exports = { tasarimDene, stilDene };
if (require.main === module){ const r = stilDene(); console.log(r.n + ' kural', r.l.length ? r.l : 'temiz'); }
