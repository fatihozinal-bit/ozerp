// OzERP test sunucusu: programın "klasör modu"ndaki yerel sunucuyu (OzERP.command) taklit eder.
// Depodaki dosyaları sunar; /api/durum, /api/veri, /api/yaz, /api/surum, /api/tcmb-kur uçlarını bellekteki örnek veriyle yanıtlar.
// Program localhost'tan açıldığı için Supabase'e (gerçek veriye) hiç bağlanmaz; durum.test = true olduğundan "TEST ORTAMI" yazar.
// Kullanım: node test/sunucu.js [port]   (varsayılan 8095; örnek veri test/ornek-veri.js'den)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const KOK = path.resolve(__dirname, '..');
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.css': 'text/css; charset=utf-8' };
const SABIT_KUR = { tarih: '2026-12-07', bulten: '2026/230', alindi: '2026-12-07T12:50:53Z', USD: { alis: 50.9287, satis: 51.0205 }, EUR: { alis: 55.2517, satis: 55.3512 } };
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

function baslat(veri, port){
  let surum = 1;
  const bellek = JSON.parse(JSON.stringify(veri || {}));
  const json = (res, kod, nesne) => { res.writeHead(kod, { 'Content-Type': TUR['.json'], 'Cache-Control': 'no-store' }); res.end(JSON.stringify(nesne)); };
  const sunucu = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const yol = decodeURIComponent(url.pathname);
    if (yol === '/api/durum') return json(res, 200, { ok: true, test: true, bos: false, bekleyenAktarim: 0 });
    if (yol === '/api/veri') return json(res, 200, { veri: bellek, surum });
    if (yol === '/api/surum') return json(res, 200, { surum });
    if (yol === '/api/ping.gif'){ res.writeHead(200, { 'Content-Type': 'image/gif' }); return res.end(GIF); }
    // depodaki kur.json her gün değiştiği için test sabit bülteni kullanır (sonuçlar günden güne aynı kalsın)
    if (yol === '/api/tcmb-kur') return json(res, 200, SABIT_KUR);
    if (yol === '/api/yaz' && req.method === 'POST'){
      let govde = '';
      req.on('data', p => { govde += p; });
      req.on('end', () => {
        try {
          const islemler = (JSON.parse(govde || '{}').islemler) || {};
          Object.keys(islemler).forEach(k => { if (islemler[k] === null) delete bellek[k]; else bellek[k] = islemler[k]; });
          surum++;
          json(res, 200, { surum });
        } catch (e){ json(res, 400, { hata: String(e && e.message || e) }); }
      });
      return;
    }
    if (yol.startsWith('/api/')) return json(res, 404, { hata: 'test sunucusunda yok: ' + yol });
    let dosya = path.join(KOK, yol === '/' ? 'index.html' : yol);
    if (!dosya.startsWith(KOK)){ res.writeHead(403); return res.end(); }
    fs.readFile(dosya, (err, icerik) => {
      if (err){ res.writeHead(404); return res.end('yok'); }
      res.writeHead(200, { 'Content-Type': TUR[path.extname(dosya)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(icerik);
    });
  });
  return new Promise(coz => sunucu.listen(port || 0, '127.0.0.1', () => coz({ sunucu, port: sunucu.address().port, bellek })));
}

module.exports = { baslat };

if (require.main === module){
  const { ornekVeri } = require('./ornek-veri');
  const port = Number(process.argv[2]) || 8095;
  baslat(ornekVeri(), port).then(s => console.log('OzERP test sunucusu: http://localhost:' + s.port + '/  (Ctrl+C ile kapatın)'));
}
