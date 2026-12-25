// r480: program dosyasının cihazdan açılması (sw.js). Küçük bir taklit programla, yavaşlatılabilen bir sunucuda denenir; gerçek siteye gidilmez.
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');

async function programDene(tarayici){
  const l = []; let n = 0;
  const tut = (ad, bulunan, beklenen) => { n++; if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); };
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'));
  // Her senaryo kendi sunucusu ve temiz tarayıcı profiliyle
  async function ortam(){
    const D = { surum: 1, bas: 0, govde: 0, kod: 200, kopuk: false, yonlen: false, kosulsuz: false, istek: [], indirilen: 0 };
    const sunucu = http.createServer((q, r) => {
      const yol = new URL(q.url, 'http://x').pathname;
      if (D.kopuk) return q.socket.destroy();
      if (yol === '/ozerp/giris-sayfasi' || yol === '/ozerp/baska.html'){ r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<title>otel</title>'); }
      if (yol === '/ozerp/sw.js'){ r.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }); return r.end(sw); }
      if (yol === '/ozerp/' || yol === '/ozerp/index.html'){
        const surum = D.surum, et = '"s' + surum + '"'; D.istek.push(surum);
        return setTimeout(() => {
          if (D.yonlen){ r.writeHead(302, { location: '/ozerp/giris-sayfasi' }); return r.end(); }
          if (D.kod !== 200){ r.writeHead(D.kod, { 'content-type': 'text/html' }); return r.end('<title>hata</title>'); }
          if (!D.kosulsuz && q.headers['if-none-match'] === et){ r.writeHead(304, { etag: et, 'cache-control': 'max-age=600' }); return r.end(); }
          D.indirilen++; r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', etag: et, 'cache-control': 'max-age=600' });
          r.write('<!doctype html><title>s' + surum + '</title>' + ' '.repeat(3000)); setTimeout(() => r.end('<p>son</p>'), D.govde);
        }, D.bas);
      }
      if (/\.json$/.test(yol)){ r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{"surum":' + D.surum + '}'); }
      if (/\.(png|webmanifest)$/.test(yol)){ r.writeHead(200, { 'content-type': 'image/png' }); return r.end('x' + D.surum); }
      r.writeHead(404); r.end();
    });
    await new Promise(c => sunucu.listen(0, '127.0.0.1', c));
    const kok = 'http://127.0.0.1:' + sunucu.address().port + '/ozerp/', ctx = await tarayici.newContext(), p = await ctx.newPage();
    D.ac = async yol => { const t = Date.now(); let hata = ''; await p.goto(kok + (yol || ''), { timeout: 15000 }).catch(e => { hata = 'açılmadı'; }); return { baslik: hata || await p.title(), ms: Date.now() - t }; };
    D.kur = async () => { await D.ac(); await p.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })); }); D.istek.length = 0; D.indirilen = 0; };
    D.sakli = () => p.evaluate(async () => { const c = await caches.open('ozerp-kabuk-v1'), r = await c.match('./index.html'), k = await c.keys(); return { baslik: r ? /<title>(.*?)</.exec(await r.text())[1] : '', adlar: k.map(x => x.url.split('/ozerp/')[1]).sort() }; });
    D.p = p; D.bekle = ms => p.waitForTimeout(ms); D.kapat = async () => { await ctx.close(); sunucu.closeAllConnections && sunucu.closeAllConnections(); sunucu.close(); };
    return D;
  }
  const senaryolar = [
    async function hizli(){
      const D = await ortam(); await D.kur(); tut('kurulunca program saklanır', await D.sakli(), { baslik: 's1', adlar: ['index.html', 'manifest.webmanifest', 'simge/apple-touch-icon.png', 'simge/simge-192.png', 'simge/simge-512.png'] });
      tut('aynı sürüm açılır, yeniden inmez', [(await D.ac()).baslik, D.indirilen], ['s1', 0]);
      // tarayıcı kendi önbelleğini boşaltmış (sunucu dosyayı baştan yolluyor): sürüm aynıysa inmesi beklenmez
      D.kosulsuz = true; D.govde = 3000; const ayni = await D.ac(); tut('aynı sürümde inmesi beklenmez', [ayni.baslik, ayni.ms < 1400], ['s1', true]); D.kosulsuz = false; D.govde = 0;
      D.surum = 2; tut('hızlı internette yeni sürüm hemen açılır', (await D.ac()).baslik, 's2'); await D.bekle(200); tut('yeni sürüm saklanır', (await D.sakli()).baslik, 's2');
      D.surum = 3; tut('index.html adresiyle de', (await D.ac('index.html')).baslik, 's3'); tut('sorgulu adresle de', (await D.ac('?x=1#/ozet')).baslik, 's3');
      D.kod = 503; tut('sunucu hata verirse son sürüm', (await D.ac()).baslik, 's3'); D.kod = 200; tut('hata sayfası saklanmaz', (await D.sakli()).baslik, 's3');
      D.yonlen = true; tut('başka sayfaya yönlendiren ağda son sürüm', [(await D.ac()).baslik, (await D.sakli()).baslik], ['s3', 's3']); D.yonlen = false;
      D.kopuk = true; tut('internet yoksa son sürüm', (await D.ac()).baslik, 's3'); await D.kapat();
    },
    async function yavasYanit(){
      const D = await ortam(); await D.kur(); D.surum = 2; D.bas = 3500; const a = await D.ac();
      tut('yanıt gecikirse son sürüm açılır', a.baslik, 's1'); tut('beklemesi 1,5 saniye', a.ms > 1300 && a.ms < 3000, true);
      await D.bekle(3000); tut('yenisi arkada iner', (await D.sakli()).baslik, 's2'); D.surum = 2; tut('sonraki açılışta gelir', (await D.ac()).baslik, 's2'); await D.kapat();
    },
    async function yavasInis(){
      const D = await ortam(); await D.kur(); D.surum = 2; D.govde = 3500; const a = await D.ac();
      tut('dosya yavaş inerse son sürüm açılır', [a.baslik, a.ms > 1300 && a.ms < 3000], ['s1', true]); tut('yarım dosya saklanmaz', (await D.sakli()).baslik, 's1');
      await D.bekle(3000); tut('tam inince saklanır', (await D.sakli()).baslik, 's2'); await D.kapat();
    },
    async function baskaDosyalar(){
      const D = await ortam(); await D.kur(); await D.ac('surum.json'); tut('aynı klasördeki başka sayfa kendisi açılır', [(await D.ac('baska.html')).baslik, (await D.sakli()).baslik], ['otel', 's1']); await D.ac('../ozerp/'); await D.bekle(200);
      await D.p.evaluate(async () => { await fetch('kur.json?t=1'); await fetch('kur.json?t=2'); await fetch('simge/simge-192.png'); }); await D.bekle(200);
      tut('başka dosya programın yerine geçmez, kur saklanmaz', await D.sakli(), { baslik: 's1', adlar: ['index.html', 'manifest.webmanifest', 'simge/apple-touch-icon.png', 'simge/simge-192.png', 'simge/simge-512.png'] });
      // sayfanın önceden indirmesi: tam inince saklanır, süre sınırı yok
      D.surum = 2; D.govde = 2000; tut('önceden indirme', await D.p.evaluate(() => fetch(location.pathname, { cache: 'no-cache' }).then(r => r.text()).then(t => /<title>(.*?)</.exec(t)[1] + t.includes('son'))), 's2true');
      await D.bekle(100); tut('önceden inen saklanır', (await D.sakli()).baslik, 's2'); D.bas = 4000; tut('yenileyince yeni sürüm, internet yavaş olsa da', (await D.ac()).baslik, 's2'); await D.kapat();
    },
    async function ilkAcilis(){
      // cihazda program yok (saklanan silinmiş): yavaş da olsa beklenir. Eski sürümden kalan fazlalıklar temizlenir
      const D = await ortam(); await D.ac(); await D.p.evaluate(async () => { const c = await caches.open('ozerp-kabuk-v1'); await c.put('./', new Response('<title>eski</title>')); await c.put('./kur.json?t=5', new Response('{}')); await caches.open('ozerp-kabuk-v0'); });
      await D.kur(); await D.bekle(300); tut('eski sürümden kalanlar silinir', [(await D.sakli()).adlar.length, await D.p.evaluate(() => caches.keys())], [5, ['ozerp-kabuk-v1']]);
      await D.p.evaluate(() => caches.delete('ozerp-kabuk-v1')); D.surum = 2; D.bas = 2500; tut('cihazda yoksa beklenir', (await D.ac()).baslik, 's2'); await D.bekle(300); tut('ve saklanır', (await D.sakli()).baslik, 's2'); await D.kapat();
    }
  ];
  await Promise.all(senaryolar.map(s => s().catch(e => l.push(s.name + ' çalışamadı: ' + (e && e.message || e)))));
  return { l, n };
}
module.exports = { programDene };
if (require.main === module) (async () => { const { chromium } = require('playwright'); const b = await chromium.launch(), t = Date.now(); const s = await programDene(b); console.log(s.n + ' denetim, ' + s.l.length + ' hata, ' + (Date.now() - t) + ' ms\n' + s.l.join('\n')); await b.close(); process.exit(s.l.length ? 1 : 0); })();
