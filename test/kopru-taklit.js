// Köprü testinin taklitleri: Fanuc kontrol (FOCAS2 / Ethernet), sinyal modülü (Modbus TCP) ve OzERP'nin köprüye açık iki kapısı (cnc_ayar, cnc_yaz)
//   node test/kopru-taklit.js        8193 portunda taklit bir Fanuc açar: "node kopru/ozerp-kopru.js dene 127.0.0.1" ile denenebilir
'use strict';
const net = require('net'), http = require('http');

const dinle = (s, port, ip) => new Promise((t, r) => { s.once('error', r); s.listen(port || 0, ip || '127.0.0.1', () => t(s.address().port)); });
// Açık bağlantılarla birlikte kapanan sunucu: "makinenin şalteri indi"
function kapatici(s){ const l = new Set(); s.on('connection', c => { l.add(c); c.on('close', () => l.delete(c)); }); return () => new Promise(t => { s.close(t); l.forEach(c => c.destroy()); }); }

// ---------- Fanuc ----------
// m: kontrolün hâli; test değiştirir. eski: yeni parametre okuması (0x8d) yok · parametresiz: hiç parametre okunamıyor · parcala: yanıt bayt bayt gelir · sus: yanıt yok
const FANUC = { kip: 1, kosu: 3, acil: 0, alarm: 0, program: 1001, alt: 0, sayac: 0, hedef: 0, alarmlar: [], seri: 'D6G3', tip: ' 0', eski: false, parametresiz: false, parcala: false, sus: false };
async function sahteFanuc(ilk, port, ip){
  const m = Object.assign({}, FANUC, ilk), iz = { islev: {}, ham: [], acilis: 0, kapanis: 0 };
  const cerceve = (tur, g) => { const h = Buffer.from('a0a0a0a000040000' + '0000', 'hex'); h.writeUInt16BE(tur, 6); h.writeUInt16BE(g.length, 8); return Buffer.concat([h, g]); };
  const yanit = (komut, hata, veri) => { const b = Buffer.alloc(18); b.writeUInt16BE(1, 0); b.writeUInt16BE(16 + veri.length, 2); komut.copy(b, 4); b.writeInt16BE(hata, 10); b.writeUInt16BE(veri.length, 16); return cerceve(0x2102, Buffer.concat([b, veri])); };
  const sayilar = (...l) => { const b = Buffer.alloc(l.length * 2); l.forEach((x, i) => b.writeUInt16BE(x, i * 2)); return b; }, uzun = (...l) => { const b = Buffer.alloc(l.length * 4); l.forEach((x, i) => b.writeInt32BE(x, i * 4)); return b; };
  const parametre = no => { const b = Buffer.alloc(136), d = { 6711: m.sayac, 6712: m.sayac + 5000, 6713: m.hedef }[no]; if (d === undefined) return null; b.writeInt32BE(no, 0); b.writeUInt16BE(3, 6); b.writeInt32BE(d, 8); return b; };
  const veri = (islev, a) => {
    if (islev === 0x18) return Buffer.concat([sayilar(0, 32), Buffer.from(m.tip + ' T' + m.seri + '34.0' + ' 2', 'latin1')]);
    if (islev === 0x19) return sayilar(m.kip, m.kosu, m.kosu === 3 ? 1 : 0, 0, m.acil, m.alarm, 0);
    if (islev === 0x1c) return uzun(m.alt || m.program, m.program);
    if (islev === 0x8d || islev === 0x0e) return m.parametresiz || (m.eski && islev === 0x8d) ? null : parametre(a[0]);
    if (islev === 0x15){ const d = { 3901: m.sayac, 3902: m.hedef }[a[0]]; return d === undefined ? null : Buffer.concat([uzun(d * 1000), Buffer.from([0, 10, 0, 3])]); }
    if (islev === 0x23) return Buffer.concat(m.alarmlar.slice(0, a[1]).map(([tur, no, metin]) => { const b = Buffer.alloc(48); b.writeInt32BE(no, 0); b.writeInt32BE(tur, 4); b.writeInt32BE(metin.length, 12); b.write(metin, 16, 32, 'latin1'); return b; }));
    return null;
  };
  const s = net.createServer(c => {
    let t = Buffer.alloc(0); c.on('error', () => {});
    c.on('data', d => {
      t = Buffer.concat([t, d]);
      while (t.length >= 10 && t.length >= 10 + t.readUInt16BE(8)){
        const p = t.subarray(0, 10 + t.readUInt16BE(8)), tur = p.readUInt16BE(6); t = t.subarray(p.length); iz.ham.push(p.toString('hex')); if (iz.ham.length > 200) iz.ham.shift();
        if (m.sus) continue;
        let y;
        if (tur === 0x0101){ iz.acilis++; y = cerceve(0x0102, Buffer.alloc(360, 1)); }
        else if (tur === 0x0201){ iz.kapanis++; c.end(cerceve(0x0202, Buffer.alloc(0))); continue; }
        else {
          const islev = p.readUInt16BE(18), a = [0, 1, 2, 3, 4].map(i => p.readInt32BE(20 + i * 4)); iz.islev[islev] = (iz.islev[islev] || 0) + 1;
          const v = veri(islev, a); y = yanit(p.subarray(14, 20), v ? 0 : 1, v || Buffer.alloc(0));
        }
        if (m.parcala) for (const x of y) c.write(Buffer.from([x])); else c.write(y);
      }
    });
  });
  const kapat = kapatici(s); return { port: await dinle(s, port, ip), m, iz, kapat };
}

// ---------- Sinyal modülü ----------
async function sahteModul(girisler, port){ // girisler: doğru/yanlış listesi (1. giriş ilk sırada); test değiştirir
  const s = net.createServer(c => {
    c.on('error', () => {});
    c.on('data', g => {
      const ilk = g.readUInt16BE(8), n = g.readUInt16BE(10); let y;
      if (g[7] !== 2 || ilk + n > girisler.length){ y = Buffer.alloc(9); g.copy(y, 0, 0, 8); y.writeUInt16BE(3, 4); y[7] |= 0x80; y[8] = 2; }
      else { y = Buffer.alloc(10); g.copy(y, 0, 0, 8); y.writeUInt16BE(4, 4); y[8] = 1; for (let i = 0; i < n; i++) if (girisler[ilk + i]) y[9] |= 1 << i; }
      c.write(y);
    });
  });
  const kapat = kapatici(s); return { port: await dinle(s, port), girisler, kapat };
}

// ---------- OzERP ----------
// e.kod: her çağrıya bu hata kodu döner · e.sus: bağlantı yanıtsız kapanır · e.paket: gelen paketler, e.olay: gelen bütün aralıklar, e.canli: makinelerin son satırı
async function sahteErp(makineler, anahtar, port){
  const e = { makineler, paket: [], olay: [], canli: {}, kod: 0, sus: false, saatFarki: 0 };
  const s = http.createServer(async (q, r) => {
    let g = ''; for await (const p of q) g += p;
    if (e.sus){ q.socket.destroy(); return; }
    const son = (kod, d) => { r.writeHead(kod, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(d)); }, b = JSON.parse(g), simdi = new Date(Date.now() + e.saatFarki).toISOString();
    if (q.method !== 'POST' || !q.headers.apikey || q.headers.authorization !== 'Bearer ' + q.headers.apikey) return son(401, { message: 'apikey yok' });
    if (b.p_anahtar !== anahtar) return son(403, { code: '28000', message: 'OzERP: köprü anahtarı geçersiz.' });
    if (e.kod) return son(e.kod, { message: 'deneme ' + e.kod });
    if (q.url === '/rest/v1/rpc/cnc_ayar') return son(200, { kopru: 'atolye', simdi, makineler: e.makineler });
    if (q.url !== '/rest/v1/rpc/cnc_yaz') return son(404, {});
    e.paket.push(b.p_paket); e.olay.push(...(b.p_paket.olay || [])); (b.p_paket.canli || []).forEach(c => { e.canli[c.makine] = c; }); son(200, { simdi, atlanan: [] });
  });
  const kapat = kapatici(s); e.adres = 'http://127.0.0.1:' + await dinle(s, port); e.kapat = kapat; return e;
}

module.exports = { sahteFanuc, sahteModul, sahteErp };

if (require.main === module) sahteFanuc({ hedef: 400, sayac: 128 }, 8193).then(f => {
  console.log('Taklit Fanuc: 127.0.0.1:' + f.port + ' (40 sn çalışır, 10 sn durur; her çevrimde sayaç artar). Kapatmak için Ctrl+C.');
  setInterval(() => { const sn = Math.floor(Date.now() / 1000) % 50; if (sn === 40) f.m.sayac++; f.m.kosu = sn < 40 ? 3 : 0; }, 1000);
});
