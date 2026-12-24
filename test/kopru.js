// OzERP köprüsünün testi (kopru/ozerp-kopru.js). Gerçek makineye ve gerçek OzERP'ye bağlanmaz: ikisinin de taklidiyle çalışır (test/kopru-taklit.js).
//   node test/kopru.js         okuma, durum hesabı, gönderme ve kesinti (~20 sn)
//   node test/kopru.js --kur   ayrıca bu bilgisayara kurup kaldırır (yönetici izni ister; GitHub'ın Windows, Mac ve Linux test bilgisayarlarında çalışır)
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn, spawnSync } = require('child_process');
const K = require('../kopru/ozerp-kopru.js'), { sahteFanuc, sahteModul, sahteErp } = require('./kopru-taklit');
const DOSYA = path.join(__dirname, '..', 'kopru', 'ozerp-kopru.js'), ANAHTAR = 'a'.repeat(64), SN = 1000, DK = 60000, SAAT = 3600000;
const uyu = ms => new Promise(c => setTimeout(c, ms));
let sorun = 0, iyi = 0;
function bak(tamam, ad, ek){ if (tamam) iyi++; else { sorun++; console.log('✗ ' + ad + (ek === undefined ? '' : ' — ' + (typeof ek === 'string' ? ek : JSON.stringify(ek)))); } }
const esit = (a, b, ad) => bak(JSON.stringify(a) === JSON.stringify(b), ad, 'beklenen ' + JSON.stringify(b) + ', bulunan ' + JSON.stringify(a));
async function bekle(f, ms){ const son = Date.now() + (ms || 8000); while (Date.now() < son){ if (f()) return true; await uyu(20); } return !!f(); }

// ---------- 1. Fanuc ile konuşma ----------
async function fanucDene(){
  const f = await sahteFanuc({ sayac: 128, hedef: 300, alt: 9010 }), c = new K.Fanuc('127.0.0.1', f.port);
  await c.baglan(); let o = await c.oku();
  esit(c.sistem, { tip: '0', tur: 'T', seri: 'D6G3', surum: '34.0' }, 'kontrolün kimliği okunur');
  esit([o.durum, o.program, o.sayac, o.hedef, o.alarm, o.bitti], ['calisiyor', 'O1001', 128, 300, '', false], 'çalışan makine: durum, ana program (alt program değil), sayaç, hedef');
  // Baytlar, yayımlanmış iki açık kaynak FOCAS istemcisinin belgelediği örneklerle aynı
  const istek = i => 'a0a0a0a000012101001e0001001c00010001' + i; // sistem ve durum isteği: beş parametre de 0
  esit(f.iz.ham.slice(0, 3), ['a0a0a0a00001010100020002', istek('0018') + '0'.repeat(40), istek('0019') + '0'.repeat(40)], 'açılış, kimlik ve durum isteğinin baytları');
  bak(f.iz.ham.includes(istek('008d') + '00001a37' + '00001a37' + 'ffffffff' + '0'.repeat(16)), 'sayaç isteğinin baytları (6711)');
  // Durumlar
  const durum = async d => { Object.assign(f.m, { kip: 1, kosu: 3, acil: 0, alarm: 0, alarmlar: [] }, d); return c.oku(); };
  for (const [d, beklenen, ad] of [[{ kosu: 0 }, 'bekliyor', 'program bitmiş'], [{ kosu: 1 }, 'bekliyor', 'M0 / tek satır'], [{ kosu: 2 }, 'bekliyor', 'feed hold'], [{ kosu: 4 }, 'calisiyor', 'MSTR'], [{ kip: 10 }, 'calisiyor', 'DNC'],
    [{ kip: 0 }, 'ayar', 'MDI'], [{ kip: 3, kosu: 0 }, 'ayar', 'EDIT'], [{ kip: 5, kosu: 0 }, 'ayar', 'JOG'], [{ alarm: 8 }, 'alarm', 'PMC alarmı'], [{ alarm: 2 }, 'calisiyor', 'pil uyarısı durum değildir']]) esit((await durum(d)).durum, beklenen, 'durum: ' + ad);
  bak(/BAT/.test((await durum({ alarm: 2 })).uyari), 'pil uyarısı bildirilir');
  esit((await durum({ kosu: 0, acil: 1 })).alarm, 'ACİL STOP', 'acil stop'); esit((await durum({ alarm: 1, alarmlar: [[15, 1006, 'TAKIM OMRU DOLDU (T05)'], [6, 401, 'SERVO ALARM']] })).alarm, 'EX1006 TAKIM OMRU DOLDU (T05) · SV0401 SERVO ALARM', 'alarm metinleri');
  await durum({}); f.m.program = 0; esit((await c.oku()).program, '', 'O numarası olmayan program'); f.m.program = 7; esit((await c.oku()).program, 'O0007', 'program no en az dört hane'); f.m.program = 1001;
  f.m.parcala = true; esit((await c.oku()).sayac, 128, 'yanıt bayt bayt gelse de okunur'); f.m.parcala = false;
  c.kapat(); bak(await bekle(() => f.iz.kapanis === 1), 'bağlantı düzgün kapatılır');
  // Eski kontrol: yeni parametre okuması yok; hiçbiri yoksa makro değişkeni
  for (const [d, islev, ad] of [[{ eski: true }, 0x0e, 'eski parametre okuması'], [{ parametresiz: true }, 0x15, 'makro değişkeni #3901']]){
    const e = await sahteFanuc(Object.assign({ sayac: 57 }, d)), x = new K.Fanuc('127.0.0.1', e.port); await x.baglan(); await x.oku(); const o = await x.oku(); esit(o.sayac, 57, 'sayaç: ' + ad); bak(e.iz.islev[islev] >= 2, ad + ' kullanıldı'); x.kapat(); await e.kapat();
  }
  // Yalnız okuma: listedeki işlevlerin hepsi okumadır, listede olmayan çağrılamaz, kontrole giden her istek listededir
  esit(Object.values(K.FANUC_OKU).sort((a, b) => a - b), [0x0e, 0x15, 0x18, 0x19, 0x1c, 0x23, 0x8d], 'izinli işlevler'); bak(Object.isFrozen(K.FANUC_OKU), 'liste değiştirilemez');
  bak(Object.keys(f.iz.islev).every(i => Object.values(K.FANUC_OKU).includes(Number(i))), 'kontrole yalnız okuma isteği gitti', f.iz.islev);
  let red = ''; await c._iste('yaz').catch(e => { red = e.message; }); bak(/okuma listesinde yok/.test(red), 'listede olmayan işlev reddedilir', red);
  // Hatalar
  const hata = async (port, is) => { const x = new K.Fanuc('127.0.0.1', port); let e = null; await (is ? is(x) : x.baglan()).catch(y => { e = y; }); x.kapat(); return e && e.code; };
  await f.kapat(); esit(await hata(f.port), 'ECONNREFUSED', 'FOCAS kapalı');
  const g = await sahteFanuc(); esit(await hata(g.port, async x => { await x.baglan(); g.m.sus = true; await x.oku(); }), 'ZAMAN', 'yanıt vermeyen makine beklenmez'); g.m.sus = false;
  esit(await hata(g.port, async x => { await x.baglan(); await x.oku(); await g.kapat(); await uyu(100); await x.oku(); }), 'KAPANDI', 'kapanan bağlantı bildirilir');
  const y = require('net').createServer(c => { c.on('error', () => {}); c.write('HTTP/1.1 400 Bad Request\r\n\r\n'); }); await new Promise(c => y.listen(0, '127.0.0.1', c)); esit(await hata(y.address().port), 'YABANCI', 'Fanuc olmayan cihaz'); y.close();
}

// ---------- 2. Sinyal modülü ----------
async function modulDene(){
  const m = await sahteModul([false, false, false, true, false, false]), a = new K.SinyalModulu('127.0.0.1', m.port, 1), b = new K.SinyalModulu('127.0.0.1', m.port, 4); await a.baglan(); await b.baglan();
  let [x, y] = await Promise.all([a.oku(), b.oku()]); esit([x.durum, y.durum], ['bekliyor', 'calisiyor'], 'iki makine aynı modülde (giriş 1 ve 4)');
  const yanip = setInterval(() => { m.girisler[0] = !m.girisler[0]; }, 450), vur = async () => { for (let i = 0; i < 2; i++){ m.girisler[2] = true; await uyu(200); m.girisler[2] = false; await uyu(200); } };
  [x] = await Promise.all([a.oku(), vur()]); esit([x.durum, x.parca], ['calisiyor', 2], 'yanıp sönen lamba çalışıyor sayılır; 0,2 sn\'lik iki parça sinyali sayılır'); clearInterval(yanip);
  m.girisler[1] = true; x = await a.oku(); esit([x.durum, x.alarm], ['alarm', 'Alarm lambası yanıyor'], 'alarm lambası'); a.kapat(); b.kapat();
  const z = new K.SinyalModulu('127.0.0.1', m.port, 7); let h = ''; await z.baglan(); await z.oku().catch(e => { h = e.message; }); bak(/Modbus hatası 2/.test(h), 'olmayan giriş açıkça bildirilir', h); z.kapat(); await m.kapat();
}

// ---------- 3. Durum hesabı: benzetilmiş makine, benzetilmiş saat ----------
const T0 = Date.parse('2026-12-08T07:00:00Z'); // 10:00 İstanbul
function makine(bas){
  const m = { id: 'm1' }, olay = []; let t = bas || T0;
  const b = { m, olay, o: { durum: 'bekliyor', bitti: true, program: 'O1', sayac: 0, hedef: 0, alarm: '' }, get t(){ return t; }, set t(x){ t = x; },
    git(sn, d){ Object.assign(b.o, d); for (let i = 0; i < sn; i++){ olay.push(...K.isle(m, b.o.yok ? null : Object.assign({}, b.o), t)); t += SN; } return b; },
    calis: (sn, d) => b.git(sn, Object.assign({ durum: 'calisiyor', bitti: false, yok: false, alarm: '' }, d)), dur: (sn, d) => b.git(sn, Object.assign({ durum: 'bekliyor', bitti: true, yok: false, alarm: '' }, d)),
    parca(sn, ara){ b.calis(sn); b.o.sayac++; return b.dur(ara); }, // çevrim sonunda sayaç artar, program biter
    canli: () => K.canliSatir(m), ozet: () => olay.map(e => [e.durum, (Date.parse(e.bas) - T0) / SN, (Date.parse(e.bit) - T0) / SN, e.adet, e.bekleme]) };
  return b;
}
function hesapDene(){
  let b = makine(); b.dur(10);
  for (let i = 0; i < 4; i++) b.parca(88, 25);
  esit(b.ozet(), [['bekliyor', 0, 10, 0, 0]], 'parça bağlama beklemesi çalışmayı bölmez');
  let c = b.canli(); esit([c.durum, c.sayac, c.cevrim, c.onceki.adet, c.onceki.bekleme], ['bekliyor', 4, 88, 4, 75], 'beklerken: şu an duruyor, önceki çalışma yanında; çevrim 88 sn');
  b.calis(1); c = b.canli(); esit([c.durum, (Date.parse(c.bas) - T0) / SN, c.adet, c.bekleme, c.onceki], ['calisiyor', 10, 4, 100, null], 'yeniden çalışınca kaldığı yerden sürer');
  b.parca(87, 200); esit(b.ozet().slice(1), [['calisiyor', 10, 10 + 4 * 113 + 88, 5, 100]], 'bir dakikadan uzun durunca çalışma biter'); c = b.canli(); esit([(Date.parse(c.bas) - T0) / SN, c.onceki], [550, null], 'duruş gerçek başlangıcından yazılır');
  // Çevrim: M0'da beklenen süre girmez, yarıda kesilen çevrim ölçülmez
  b = makine(); b.dur(5).calis(40).dur(30, { bitti: false }).calis(35); b.o.sayac = 1; b.dur(5); esit(b.canli().cevrim, 75, 'çevrim net çalışma süresidir'); b.calis(50).dur(5).calis(75); b.o.sayac = 2; b.dur(1); esit(b.canli().cevrim, 75, 'yarıda kesilen çevrim karışmaz');
  // Alarm, ayar ve program değişimi
  b = makine(); b.calis(100).git(60, { durum: 'alarm', alarm: 'SV0401' }).git(30, { durum: 'ayar', alarm: '' }).calis(50).calis(20, { program: 'O2' }).dur(1);
  esit(b.olay.map(e => [e.durum, e.program, e.alarm, (Date.parse(e.bit) - Date.parse(e.bas)) / SN]), [['calisiyor', 'O1', '', 100], ['alarm', 'O1', 'SV0401', 60], ['ayar', 'O1', '', 30], ['calisiyor', 'O1', '', 50], ['calisiyor', 'O2', '', 20]], 'alarm, ayar ve program değişimi ayrı aralıktır');
  // Sayaç: elle değiştirme sayılmaz, hedefte sıfırlanma sayılır
  b = makine(); b.calis(10); b.o.sayac = 500; b.calis(10); esit(b.canli().adet, 0, 'elle değiştirilen sayaç üretim değildir'); b.o.sayac = 501; b.calis(5); b.o.sayac = 0; b.calis(5); esit(b.canli().adet, 1, 'sıfırlama eksiltmez'); b.o.sayac = 1; b.calis(5); esit(b.canli().adet, 2, 'sıfırlanan sayaç yeniden sayar'); b.o.sayac = 300; b.calis(1); b.o.sayac = 1; b.calis(1); esit(b.canli().adet, 3, 'hedefte 1\'e dönen sayaç');
  // Sayacı kullanılmayan makine: üçüncü çevrimden sonra program sonları sayılır, ham sayaç gösterilmez
  b = makine(); for (let i = 0; i < 2; i++) b.calis(60).dur(90); esit([b.olay.reduce((a, e) => a + e.adet, 0) + b.canli().adet, b.canli().sayac], [0, 0], 'ilk iki çevrimde karar verilmez'); b.calis(60).dur(5); c = b.canli(); esit([c.onceki.adet, c.sayac, c.cevrim], [3, null, 60], 'üçüncü çevrimde: üçü de sayılır'); b.calis(60).dur(5); esit(b.canli().onceki.adet, 4, 'sonra her çevrim bir parça'); b.calis(5).dur(5); esit(b.canli().onceki.adet, 4, '10 saniyeden kısa çalıştırma parça değildir');
  // Gece yarısı
  b = makine(Date.parse('2026-12-08T20:59:00Z')); b.calis(60); b.o.sayac = 1; b.calis(60); esit([b.olay.map(e => [e.bas, e.bit, e.adet]), b.canli().bas, b.canli().adet], [[['2026-12-08T20:59:00.000Z', '2026-12-08T21:00:00.000Z', 0]], '2026-12-08T20:59:00.000Z', 1], 'gece yarısında aralık bölünür, sayım yeni güne geçer; ekranda gerçek başlangıç kalır');
  b = makine(Date.parse('2026-12-08T20:59:00Z')); b.calis(60); b.o.sayac = 1; b.dur(90); esit(b.olay.reduce((a, e) => a + e.adet, 0) + b.canli().adet, 1, 'tam gece yarısı biten parça kaybolmaz');
  // Makineye ulaşılamıyor
  b = makine(); b.calis(60).git(20, { yok: true }).calis(20); esit([b.olay.length, b.canli().durum], [0, 'calisiyor'], 'kısa ağ kesintisi durumu değiştirmez'); b.git(100, { yok: true }); esit([b.ozet(), b.canli().durum], [[['calisiyor', 0, 99, 0, 0]], 'kapali'], 'kapanan makine son görüldüğü andan beri kapalıdır'); b.dur(5); esit(b.ozet()[1], ['kapali', 99, 200, 0, 0], 'açılınca kapalı süresi yazılır');
  // Köprü çalışmıyordu
  b = makine(); b.calis(60); b.t += 40 * SN; b.calis(10); esit(b.olay.length, 0, 'köprünün kısa süreli yeniden başlaması aralığı bölmez'); b.o.sayac = 1; b.calis(1); b.t += 10 * DK; b.o.sayac = 9; b.calis(5); esit([b.ozet(), b.canli().adet], [[['calisiyor', 0, 110, 1, 0]], 8], 'köprü kapalıyken geçen süre yazılmaz, sayılan parça kaybolmaz');
  b.t += 24 * SAAT; b.o.sayac = 60; b.calis(5); esit(b.canli().adet, 0, 'hangi gün üretildiği bilinmeyen parça sayılmaz'); b.t += 5 * DK; b.git(40, { yok: true }); esit(b.canli().durum, 'kapali', 'köprü açılınca makineye ulaşılamıyorsa kapalıdır');
  b = makine(); b.calis(60); b.t -= 10 * DK; b.calis(10); esit([b.olay.length, (Date.parse(b.canli().bas) - T0) / SN], [0, -540], 'geri alınan saat eksi süre üretmez');
}
// Rastgele üç gün: aralıkların toplamı, okumalardan ayrıca kurulan saniye saniye çizelgeyle aynı olmalı
function rastgeleDene(tohum){
  let h = tohum; const r = () => { h = (h + 0x6D2B79F5) | 0; let x = Math.imul(h ^ (h >>> 15), 1 | h); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }, arasi = (a, b) => Math.round(a + r() * (b - a));
  const b = makine(Date.parse('2026-12-08T03:00:00Z')), iz = []; let sayilan = 0;
  const git = (sn, d) => { Object.assign(b.o, d); for (let i = 0; i < sn; i++){ iz.push([b.t, b.o.yok ? null : b.o.durum]); b.git(1); } };
  const say = () => { b.o.sayac++; sayilan++; };
  git(5, { durum: 'bekliyor', bitti: true }); say(); // sayacın çalıştığı ilk parçada anlaşılır
  while (iz.length < 3 * 86400){
    const x = r(), once = b.o.durum;
    if (x < 0.8){ git(arasi(20, 200), { durum: 'calisiyor', bitti: false, yok: false }); if (r() < 0.95) say(); git(r() < 0.85 ? arasi(3, 55) : arasi(65, 900), { durum: 'bekliyor', bitti: true }); }
    else if (x < 0.86) git(arasi(5, 600), { durum: 'alarm' }); else if (x < 0.92) git(arasi(5, 900), { durum: 'ayar' }); else if (x < 0.95) git(arasi(5, 25), { yok: true }); else if (x < 0.97) git(arasi(40, 3000), { yok: true });
    else if (x < 0.99){ b.t += arasi(5, 50) * SN; } else { b.t += arasi(70, 4000) * SN; }
    if (b.o.yok) Object.assign(b.o, { yok: false, durum: once });
    if (r() < 0.02) b.o.program = 'O' + arasi(1, 4);
  }
  const gunu = t => Math.floor((t + 3 * SAAT) / (24 * SAAT)), gunBas = t => gunu(t) * 24 * SAAT - 3 * SAAT, beklenen = {}, bulunan = {}, ekle = (o, d, t, ms) => { const k = gunu(t) + d; o[k] = (o[k] || 0) + ms; };
  // Beklenen: her okumadan sonrakine kadar o durum; 30 sn'den uzun ulaşılamama kapalıdır (son görüldüğü andan; gün döndükten sonra anlaşıldıysa gece yarısından); köprünün 60 sn'den uzun durması kayıtsızdır
  let durum = null, son = 0; const dilim = [];
  iz.forEach(([t, d], i) => {
    if (i && t - iz[i - 1][0] > DK){ durum = null; son = t; }
    if (d){ durum = d; son = t; } else if (durum !== 'kapali' && t - son >= 30 * SN){ for (let j = dilim.length - 1; j >= 0 && dilim[j][0] >= Math.max(son, gunBas(t)); j--) dilim[j][1] = 'kapali'; durum = 'kapali'; }
    dilim.push([t, durum, i + 1 < iz.length && iz[i + 1][0] - t <= DK ? iz[i + 1][0] - t : 0]);
  });
  dilim.forEach(([t, d, ms]) => { if (!d) return; const g = gunBas(t) + 24 * SAAT, ilk = Math.min(ms, g - t); ekle(beklenen, d, t, ilk); if (ms > ilk) ekle(beklenen, d, g, ms - ilk); });
  // Bulunan: biten aralıklar + süren aralık (ve parça bağlanırken bekletilen çalışma)
  const c = b.canli(), uc = iz[iz.length - 1][0], gb = gunBas(uc), l = b.olay.map(e => Object.assign({}, e, { bas: Date.parse(e.bas), bit: Date.parse(e.bit) }));
  if (c.onceki) l.push(Object.assign({ durum: 'calisiyor' }, c.onceki, { bas: Math.max(gb, Date.parse(c.onceki.bas)), bit: Date.parse(c.bas) })); l.push(Object.assign({}, c, { bas: Math.max(gb, Date.parse(c.bas)), bit: uc }));
  l.forEach(e => { ekle(bulunan, e.durum, e.bas, e.bit - e.bas - (e.bekleme || 0) * SN); if (e.bekleme) ekle(bulunan, 'bekliyor', e.bas, e.bekleme * SN); });
  const farkli = [...new Set(Object.keys(beklenen).concat(Object.keys(bulunan)))].filter(k => Math.abs((beklenen[k] || 0) - (bulunan[k] || 0)) > 1);
  bak(!farkli.length, 'rastgele ' + tohum + ': gün ve durum toplamları', farkli.map(k => k + ' beklenen ' + beklenen[k] + ' bulunan ' + bulunan[k]).join(', '));
  bak(l.every((e, i) => e.bit >= e.bas && (!i || e.bas >= l[i - 1].bit) && gunu(e.bas) === gunu(Math.max(e.bas, e.bit - 1))), 'rastgele ' + tohum + ': aralıklar sıralı, çakışmıyor, gün aşmıyor');
  bak(new Set(b.olay.map(e => e.id)).size === b.olay.length, 'rastgele ' + tohum + ': kimlikler tek');
  esit(l.reduce((a, e) => a + (e.adet || 0), 0), sayilan, 'rastgele ' + tohum + ': sayılan parça');
  return b.olay.length;
}

// ---------- Ağ: makineler ayrı ağdadır, bilgisayar o ağda değilse nedeni açıkça yazılır ----------
function agDene(){
  const g = (ad, ip, maske) => ({ ad, ip, maske: maske || '255.255.255.0' }), kablosuz = g('Wi-Fi', '192.168.1.34'), sor = (...l) => K.agSorunu('192.168.50.102', l);
  esit(sor(g('Ethernet', '192.168.50.10'), kablosuz), '', 'makine ağındaki bilgisayar'); esit(K.agSorunu('10.1.200.7', [g('Ethernet', '10.1.4.119', '255.255.0.0')]), '', 'geniş maskeli ağ'); esit(K.agSorunu('127.0.0.1'), '', 'bilgisayarın kendisi');
  esit(sor(kablosuz), 'köprü bilgisayarı 192.168.50.x ağında değil: kablolu girişinin kablosuna, dağıtıcıya ve IP adresine bakın (192.168.50.10, maske 255.255.255.0, ağ geçidi boş)', 'kablosu çıkmış bilgisayar');
  esit(sor(g('Ethernet', '169.254.7.9', '255.255.0.0'), kablosuz), 'köprü bilgisayarı 192.168.50.x ağında değil: "Ethernet" girişine IP adresi verilmemiş (192.168.50.10, maske 255.255.255.0, ağ geçidi boş)', 'IP verilmemiş giriş');
  esit(sor(g('Ethernet', '192.168.50.10'), g('Wi-Fi', '192.168.50.34')), 'köprü bilgisayarının "Ethernet" ve "Wi-Fi" girişleri aynı ağda (192.168.50.x): kablolu giriş modeme değil makinelerin dağıtıcısına takılır; ofis ağı da 192.168.50.x ise makine ağına başka bir sayı verilir (ör. 192.168.60.x)', 'iki giriş aynı ağda');
  esit(sor(g('Ethernet', '192.168.50.10'), g('Ethernet', '192.168.50.11'), kablosuz), '', 'iki adresi olan tek giriş');
}

// ---------- 4. Köprünün kendisi: ayrı program olarak çalıştırılır ----------
const surec = new Set();
function baslat(dizin, arg){
  const p = spawn(process.execPath, [path.join(dizin, 'ozerp-kopru.js')].concat(arg || []), { stdio: ['pipe', 'pipe', 'pipe'] }); p.yazi = ''; surec.add(p);
  p.stdout.on('data', d => { p.yazi += d; }); p.stderr.on('data', d => { p.yazi += d; }); p.bitti = new Promise(c => p.on('exit', k => { p.kod = k; surec.delete(p); c(k); })); return p;
}
let kilit = 41000 + process.pid % 5000;
function klasor(erp, ek){ const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ozerp köprü-')); fs.copyFileSync(DOSYA, path.join(d, 'ozerp-kopru.js')); if (erp) fs.writeFileSync(path.join(d, 'ayar.json'), JSON.stringify(Object.assign({ anahtar: ANAHTAR, adres: erp.adres, kurulum: 'deneme', kilitPort: kilit++ }, ek))); return d; }
const satir = (f, ek) => Object.assign({ id: 'm1', ad: '101', yontem: 'focas', ip: '127.0.0.1', port: String(f.port) }, ek);
async function akisDene(){
  const f = await sahteFanuc({ sayac: 128, hedef: 300 }), erp = await sahteErp([satir(f), { id: 'm2', ad: '102', yontem: 'focas', ip: '127.0.0.1', port: '1' }, { id: 'm3', ad: '103', yontem: 'opcua', ip: '10.0.0.1' }, { id: 'm4', ad: '104', yontem: 'focas', ip: '203.0.113.7' }, { id: 'm5', ad: '105', yontem: 'io', ip: '203.0.113.8' }], ANAHTAR); // 203.0.113.x: hiçbir ağda kullanılmayan deneme adresleri
  erp.saatFarki = -7 * SAAT; // bilgisayarın saati 7 saat ileri: kayıtlar sunucu saatiyle yazılmalı
  const d = klasor(erp), p = baslat(d); bak(await bekle(() => erp.canli.m1), 'köprü makineyi okuyup gönderdi', p.yazi); const c = erp.canli.m1;
  esit([c.durum, c.program, c.sayac, c.hedef, c.adet], ['calisiyor', 'O1001', 128, 300, 0], 'gönderilen canlı satır'); bak(Math.abs(Date.parse(c.an) - (Date.now() - 7 * SAAT)) < 5000, 'saat sunucudan alınır', c.an);
  bak(await bekle(() => erp.paket.some(x => /102: 127\.0\.0\.1:1 makine ağda ama FOCAS kapalı/.test(x.hata) && /103: bu bağlantı yöntemini köprü henüz okumuyor/.test(x.hata))), 'okunamayan makineler bildirilir', erp.paket.map(x => x.hata).join(' | '));
  bak(await bekle(() => erp.paket.some(x => /104, 105: köprü bilgisayarı 203\.0\.113\.x ağında değil/.test(x.hata)), 12000), 'aynı ağ sorunu bir kez, makinelerin adıyla bildirilir', erp.paket.map(x => x.hata).join(' | '));
  f.m.sayac = 129; const t = Date.now(); bak(await bekle(() => erp.canli.m1.sayac === 129) && erp.canli.m1.adet === 1, 'parça sayıldı'); bak(Date.now() - t < 2500, 'parça iki saniyede OzERP\'de', (Date.now() - t) + ' ms');
  const n = erp.paket.length; await uyu(2500); esit(erp.paket.length, n, 'değişiklik yokken paket gitmez');
  // İnternet kesik: birikir, gelince eksiksiz ve sırayla gider
  erp.sus = true; f.m.sayac = 130; f.m.kosu = 0; await uyu(1300); f.m.kosu = 3; f.m.alarm = 1; f.m.alarmlar = [[6, 401, 'SERVO ALARM']]; await uyu(1300); f.m.alarm = 0; f.m.kosu = 3; await uyu(1300); erp.sus = false;
  bak(await bekle(() => erp.olay.length >= 3, 12000), 'kesintide biriken gönderildi', erp.olay); esit(erp.olay.map(e => [e.durum, e.adet, e.alarm]), [['calisiyor', 2, ''], ['bekliyor', 0, ''], ['alarm', 0, 'SV0401 SERVO ALARM']], 'biriken aralıklar sırayla'); bak(erp.olay[0].bas === c.bas && erp.olay.every((e, i) => !i || e.bas === erp.olay[i - 1].bit), 'aralıklar bitişik');
  // Kabul edilmeyen paket arkasındakileri durdurmaz
  erp.kod = 400; f.m.program = 1002; bak(await bekle(() => fs.existsSync(path.join(d, 'atlanan.jsonl'))), 'kabul edilmeyen paket dosyaya yazılır'); erp.kod = 0; f.m.program = 1003; bak(await bekle(() => erp.canli.m1.program === 'O1003'), 'sonraki paket gider');
  p.kill('SIGKILL'); await p.bitti; await erp.kapat(); await f.kapat();
}
async function kapanmaDene(){
  const f = await sahteFanuc({ sayac: 20 }), erp = await sahteErp([satir(f)], ANAHTAR), d = klasor(erp); let p = baslat(d); await bekle(() => erp.canli.m1); f.m.sayac = 21; await bekle(() => erp.canli.m1.adet === 1);
  // Elektrik kesintisi gibi: ani kapanıp açılınca aralık kaldığı yerden sürer
  await uyu(300); const { bas } = erp.canli.m1; p.kill('SIGKILL'); await p.bitti; delete erp.canli.m1; f.m.sayac = 22; p = baslat(d); bak(await bekle(() => erp.canli.m1), 'yeniden açılınca durum gönderilir', p.yazi); esit([erp.canli.m1.bas, erp.canli.m1.adet, erp.olay.length], [bas, 2, 0], 'yeniden açılınca aralık ve sayım sürer');
  const q = baslat(d); // aynı bilgisayarda ikinci kopya
  // İkinci bir köprü (başka bilgisayar): OzERP 409 döner; köprü okumayı bırakır, elindekini göndermez
  erp.kod = 409; f.m.sayac = 23; bak(await bekle(() => /başka bir bilgisayarda çalışıyor/.test(p.yazi)), 'ikinci köprü uyarısı', p.yazi); f.m.program = 1004; await uyu(1500); const bagli = f.iz.acilis; erp.kod = 0;
  bak(await bekle(() => f.iz.acilis > bagli, 12000), 'öteki kapanınca yeniden okur'); bak(await bekle(() => erp.canli.m1.program === 'O1004'), 've gönderir'); esit(erp.olay.length, 0, 'çakışan süre iki kez yazılmaz');
  esit(await q.bitti, 0, 'aynı bilgisayarda ikincisi açılmaz'); bak(/zaten çalışıyor/.test(q.yazi), 'nedeni yazılır', q.yazi);
  if (process.platform === 'win32'){ p.kill(); await p.bitti; } else { const kap = f.iz.kapanis; p.kill('SIGTERM'); esit(await p.bitti, 0, 'düzgün kapanır'); bak(await bekle(() => f.iz.kapanis > kap, 2000), 'kapanırken makineyle bağlantıyı da kapatır'); }
  await erp.kapat(); await f.kapat();
}
async function kesintiDene(){ // internet yokken açılan köprü son bilinen listeyle okur; makinenin bozuk durumu köprüyü durdurmaz
  const f = await sahteFanuc({ sayac: 5 }), bos = await sahteErp([], ANAHTAR); await bos.kapat(); const d = klasor(bos);
  fs.writeFileSync(path.join(d, 'durum.json'), JSON.stringify({ liste: [satir(f)], makine: { m1: { id: 'm1', durum: 'calisiyor', program: 'O1001', goz: Date.now() - 2000, son: Date.now() - 2000 } } }));
  const p = baslat(d); bak(await bekle(() => f.iz.islev[0x19] > 1), 'internet yokken okur', p.yazi); const erp = await sahteErp([satir(f)], ANAHTAR, Number(new URL(bos.adres).port)); bak(await bekle(() => erp.canli.m1 && erp.canli.m1.sayac === 5, 15000), 'internet gelince gönderir', p.yazi); bak(/durumu bozuk/.test(p.yazi), 'bozuk durum bildirilir', p.yazi); p.kill('SIGKILL'); await p.bitti; await erp.kapat(); await f.kapat();
}
async function komutDene(){
  const f = await sahteFanuc({ sayac: 5 }), erp = await sahteErp([satir(f)], 'baska'), d = klasor(erp); fs.writeFileSync(path.join(d, 'durum.json'), '{"makine":{"m1"');
  const p = baslat(d), x = baslat(klasor(), ['dene', '127.0.0.1', '--port', String(f.port)]), w = baslat(klasor(), ['dene', '127.0.0.1', '--port', '1']), v = baslat(klasor());
  bak(await bekle(() => /durum\.json okunamadı/.test(p.yazi) && /köprü anahtarı geçersiz/.test(p.yazi)), 'bozuk dosya ve yanlış anahtar bildirilir', p.yazi); p.kill('SIGKILL'); await p.bitti;
  await bekle(() => /Çalışıyor · O1001 · sayaç 5/.test(x.yazi)); f.m.sayac = 6; bak(await bekle(() => /sayaç 6/.test(x.yazi)) && /FANUC 0 torna, yazılım D6G3/.test(x.yazi), 'dene: okuduklarını yazar', x.yazi); x.kill('SIGKILL'); await x.bitti;
  esit(await w.bitti, 1, 'dene: bağlanamazsa hata kodu'); bak(/makine ağda ama FOCAS kapalı/.test(w.yazi), 'dene: nedeni yazar', w.yazi);
  bak(await bekle(() => /Numara yazıp/.test(v.yazi)), 'kurulu değilse menü açılır', v.yazi); v.stdin.write('2\n'); await bekle(() => /IP adresi \(/.test(v.yazi)); v.stdin.write('abc\n'); bak(await bekle(() => /biçiminde yazılmalı/.test(v.yazi)), 'menü: yanlış adres', v.yazi); await bekle(() => v.yazi.split('Numara yazıp').length > 2); v.stdin.write('3\n'); await bekle(() => /Modülün IP/.test(v.yazi)); v.stdin.write('127.0.0.1\n'); await bekle(() => /ilk girişi/.test(v.yazi)); v.stdin.write('\n'); bak(await bekle(() => /127\.0\.0\.1:502 modül ağda ama Modbus TCP kapalı/.test(v.yazi)), 'menü: sinyal modülü', v.yazi); await bekle(() => v.yazi.split('Numara yazıp').length > 3); v.stdin.write('6\n'); esit(await v.bitti, 0, 'menü: çıkış');
  const y = baslat(klasor(), ['kur', '--pencere', '--anahtar', 'x', '--adres', 'http://127.0.0.1:48999']); bak(await bekle(() => /internete çıkılamıyor \(ECONNREFUSED\)\s+Kapatmak için/.test(y.yazi)), 'izinle açılan pencere hatayı gösterip bekler', y.yazi); y.stdin.write('\n'); esit(await y.bitti, 1, 'pencere Enter ile kapanır');
  await erp.kapat(); await f.kapat();
}

// ---------- 5. Kurulum (yalnız --kur) ----------
async function kurDene(){
  const f = await sahteFanuc({ sayac: 7 }), erp = await sahteErp([satir(f)], ANAHTAR), d = klasor();
  const komut = a => { const y = process.platform !== 'win32' && process.getuid() !== 0, r = spawn(y ? 'sudo' : process.execPath, (y ? [process.execPath] : []).concat(path.join(d, 'ozerp-kopru.js'), a), { stdio: ['ignore', 'pipe', 'pipe'] }); let s = ''; r.stdout.on('data', x => { s += x; }); r.stderr.on('data', x => { s += x; }); return new Promise(c => r.on('exit', k => c({ kod: k, yazi: s }))); };
  for (const kez of ['kurulum', 'üstüne kurulum']){
    erp.canli = {}; const r = await komut(['kur', '--anahtar', ANAHTAR, '--adres', erp.adres]); console.log(r.yazi);
    esit(r.kod, 0, kez); bak(/✓ 101: Çalışıyor · O1001 · sayaç 7/.test(r.yazi), kez + ': makineyi okudu'); bak(await bekle(() => erp.canli.m1), kez + ': köprü hizmet olarak çalışıyor');
  }
  bak(new Set(erp.paket.map(x => x.kurulum)).size === 1, 'üstüne kurulunca aynı kurulum sayılır');
  // Kapanan köprüyü işletim sistemi yeniden başlatır (Windows'ta en geç bir dakikada)
  const win = process.platform === 'win32', oldur = metin => win ? spawnSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*" + metin + "*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"]) : spawnSync('sudo', ['pkill', '-KILL', '-f', metin.replace(/(\w+\.js)$/, m => '[' + m[0] + ']' + m.slice(1))]);
  oldur(path.join(K.YER, 'ozerp-kopru.js')); erp.canli = {}; bak(await bekle(() => erp.canli.m1, 90000), 'kapanan köprü yeniden başladı');
  if (win) console.log(spawnSync('icacls', [path.join(K.YER, 'ayar.json')]).stdout.toString());
  // Kaldırma: kullanıcının yolu, yönetici izni istenerek. Windows'ta açılan pencere Enter bekler
  const r = spawn(process.execPath, ['-e', "process.exit(require(process.argv[1]).izinle('kaldir'))", path.join(d, 'ozerp-kopru.js')], { stdio: 'inherit' }), bitti = new Promise(c => r.on('exit', c));
  bak(await bekle(() => !fs.existsSync(K.YER), 60000), 'izin istenerek kaldırıldı'); if (win){ await uyu(1500); oldur('--pencere'); } esit(await bitti, 0, 'kaldırma'); const n = erp.paket.length; await uyu(35000); esit(erp.paket.length, n, 'kaldırılınca sinyal kesilir'); await erp.kapat(); await f.kapat();
}

(async () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), al = ad => (new RegExp(ad + "\\s*=\\s*'([^']+)'").exec(s) || [])[1];
  esit([K.ADRES, K.ACIK_ANAHTAR], [al('SUPABASE_URL'), al('SUPABASE_ANON_KEY')], 'köprünün OzERP adresi programdakiyle aynı');
  hesapDene(); agDene(); let n = 0; for (let i = 1; i <= 6; i++) n += rastgeleDene(i);
  await Promise.all([fanucDene(), modulDene(), akisDene(), kapanmaDene(), kesintiDene(), komutDene()]);
  if (process.argv.includes('--kur')) await kurDene();
  console.log(sorun ? '✗ ' + sorun + ' sorun (' + iyi + ' kontrol tamam)' : '✓ Köprü: ' + iyi + ' kontrol tamam (rastgele denemede ' + n + ' aralık)'); process.exitCode = sorun ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { surec.forEach(p => p.kill('SIGKILL')); setTimeout(() => process.exit(), 200); });
