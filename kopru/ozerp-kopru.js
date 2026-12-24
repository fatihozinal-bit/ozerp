#!/usr/bin/env node
// OzERP köprüsü: atölyedeki CNC'leri okur, durumlarını OzERP'ye gönderir. Makineyi yalnız OKUR; program, ofset ya da komut göndermez.
//
//   node ozerp-kopru.js                               menü: makineleri bul, dene, kur, kaldır (kurulu köprüde: çalıştırır)
//   node ozerp-kopru.js dene 192.168.50.101           bir Fanuc'u okuyup ekrana yazar, OzERP'ye bir şey göndermez
//   node ozerp-kopru.js dene 192.168.50.103 --sinyal  sinyal modülünü okur (ikinci makinenin girişleri 4'ten başlıyorsa: --sinyal 4)
//   node ozerp-kopru.js ara                           bu bilgisayarın ağlarındaki Fanuc kontrolleri bulur
//   node ozerp-kopru.js kur                           bu bilgisayara kurar; bilgisayar her açıldığında kendiliğinden çalışır
//   node ozerp-kopru.js kaldir                        kurulumu kaldırır
//
// Gereken: Node.js 18 ya da üstü; başka paket gerekmez. Sözleşme ve kurallar: docs/cnc-canli-izleme.md · Testi: test/kopru.js
'use strict';
const net = require('net'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');

const SURUM = '1.1';
// OzERP'nin Supabase adresi ve herkese açık anahtarı: index.html'dekiyle aynı (test/kopru.js karşılaştırır). Köprünün kendi anahtarı ayar.json'dadır.
const ADRES = 'https://chtssshyyaotgxcsujsh.supabase.co', ACIK_ANAHTAR = 'sb_publishable_-WUN_0Y4CARZKkliz7ihng_rHvo4HGm';

const OKUMA_MS = 1000;         // makineler saniyede bir okunur
const YANIT_MS = 3000;         // makine bu sürede yanıt vermezse bağlantı kapatılıp yeniden kurulur
const KAPALI_MS = 30000;       // bu kadar süre ulaşılamayan makine "kapalı" sayılır
const KISA_BEKLEME_MS = 60000; // parça bittikten sonra bu kadar kısa bekleme (parça bağlama) çalışmayı bölmez; süresi ayrıca yazılır
const BOSLUK_MS = 60000;       // köprünün kendisi bu kadar durduysa (kapandı, uyudu) arada ne olduğu bilinmez
const SINYAL_MS = 30000;       // değişiklik yoksa bu aralıkla "ayaktayım" paketi gider
const AYAR_MS = 300000;        // makine listesi ve IP'ler OzERP'den bu aralıkla yeniden alınır
const KILIT_PORT = 48193;      // yalnız bu bilgisayarın içinden görünür; aynı anda iki köprü çalışmasın diye

const uyu = ms => new Promise(c => setTimeout(c, ms));
const hataYap = (code, metin) => Object.assign(new Error(metin), { code });
const DURUM_AD = { calisiyor: 'Çalışıyor', bekliyor: 'Duruyor', ayar: 'Ayar / elle', alarm: 'Alarm', kapali: 'Kapalı' };

// ---------- TCP: sırayla bir istek, bir yanıt ----------
class Baglanti {
  // cercevele(tampon) → yanıtın tam boyu; henüz belli değilse 0, yanıt beklenen cihazın yanıtı değilse -1
  constructor(ip, port, cercevele){ this.ip = ip; this.port = port; this.cercevele = cercevele; this.s = null; this.bekleyen = null; }
  ac(){
    const s = this.s = new net.Socket(); this.tampon = Buffer.alloc(0);
    s.setNoDelay(true); s.setKeepAlive(true, 15000);
    s.on('data', d => {
      this.tampon = Buffer.concat([this.tampon, d]);
      const boy = this.cercevele(this.tampon);
      if (boy < 0) this._kop(s, hataYap('YABANCI', 'beklenmeyen yanıt'));
      else if (boy && this.tampon.length >= boy){ const y = this.tampon.subarray(0, boy); this.tampon = this.tampon.subarray(boy); this._bitir(null, y); }
    });
    s.on('error', e => this._kop(s, e)); s.on('close', () => this._kop(s, hataYap('KAPANDI', 'karşı taraf bağlantıyı kapattı')));
    return this._bekle(() => s.connect(this.port, this.ip, () => this._bitir(null, null)));
  }
  gonder(b){ return this.s ? this._bekle(() => this.s.write(b)) : Promise.reject(hataYap('KAPANDI', 'bağlantı kapalı')); }
  _bekle(basla){
    return new Promise((tamam, ret) => {
      const s = this.s, saat = setTimeout(() => this._kop(s, hataYap('ZAMAN', 'yanıt gelmedi')), YANIT_MS);
      this.bekleyen = { tamam, ret, saat }; basla();
    });
  }
  _bitir(e, y){ const b = this.bekleyen; if (!b) return; this.bekleyen = null; clearTimeout(b.saat); if (e) b.ret(e); else b.tamam(y); }
  _kop(s, e){ if (this.s !== s) return; this.s = null; s.destroy(); this._bitir(e); }
  kapat(son){ const s = this.s; if (!s) return; this.s = null; if (son) s.end(son); setTimeout(() => s.destroy(), son ? 300 : 0).unref(); this._bitir(hataYap('KAPANDI', 'bağlantı kapatıldı')); }
}

// ---------- Fanuc: FOCAS2 / Ethernet (TCP 8193) ----------
// Çerçeve: A0A0A0A0 · 0001 · tür · boy · gövde (büyük uç önce). İsteğin gövdesi: 1 · 28 · 0001 0001 işlev · beş tam sayı.
// Yanıtınki: 1 · boy · aynı 0001 0001 işlev · hata kodu · ayrıntı · veri boyu · veri.
// Yalnız bu listedeki işlevler çağrılabilir ve hepsi okumadır: köprü makineye yazamaz.
const FANUC_OKU = Object.freeze({ sistem: 0x18, durum: 0x19, program: 0x1c, alarm: 0x23, parametre: 0x8d, parametreEski: 0x0e, makro: 0x15 });
const FANUC_KIP = { 0: 'MDI', 1: 'MEM', 3: 'EDIT', 4: 'HANDLE', 5: 'JOG', 6: 'TEACH JOG', 7: 'TEACH HANDLE', 8: 'INC', 9: 'REF', 10: 'RMT' };
const FANUC_KOSU = { 0: 'RESET', 1: 'STOP', 2: 'HOLD', 3: 'START', 4: 'MSTR' };
const FANUC_ALARM = ['SW', 'PW', 'IO', 'PS', 'OT', 'OH', 'SV', 'SR', 'MC', 'SP', 'DS', 'IE', 'BG', 'SN', '', 'EX', '', '', '', 'PC']; // 0i-D/F, 30i/31i/32i/35i
const FANUC_UYARI = { 2: 'kontrolün pili bitiyor (BAT)', 3: 'kontrolün fanı arızalı (FAN)' };
function fanucDurumu(d){
  if (d.acil === 1 || d.alarm === 1 || d.alarm === 8) return 'alarm';
  if (d.kip === 1 || d.kip === 10) return d.kosu === 3 || d.kosu === 4 ? 'calisiyor' : 'bekliyor';
  return 'ayar';
}
class Fanuc {
  constructor(ip, port){ this.b = new Baglanti(ip, port || 8193, t => t.length < 10 ? 0 : (t.readUInt32BE(0) === 0xa0a0a0a0 ? 10 + t.readUInt16BE(8) : -1)); }
  _cerceve(tur, govde){ const h = Buffer.alloc(10); h.writeUInt32BE(0xa0a0a0a0, 0); h.writeUInt16BE(1, 4); h.writeUInt16BE(tur, 6); h.writeUInt16BE(govde.length, 8); return Buffer.concat([h, govde]); }
  async baglan(){
    await this.b.ac();
    const y = await this.b.gonder(this._cerceve(0x0101, Buffer.from([0, 2])));
    if (y.readUInt16BE(6) !== 0x0102) throw hataYap('YABANCI', 'FOCAS bağlantısı açılmadı');
    const v = await this._iste('sistem'); if (!v || v.length < 16) throw hataYap('YABANCI', 'kontrolün bilgisi okunamadı');
    const m = (a, b) => v.toString('latin1', a, b).replace(/\0/g, ' ').trim();
    this.sistem = { tip: m(4, 6), tur: m(6, 8), seri: m(8, 12), surum: m(12, 16) };
    if (this.sistem.tip === '15') throw hataYap('DESTEK', 'Series 15 desteklenmiyor');
    this.hedefAn = 0;
  }
  // Verinin kendisi; kontrol "bu işlev yok / şimdi olmaz" derse null
  async _iste(ad, ...v){
    const islev = FANUC_OKU[ad]; if (!islev) throw new Error('okuma listesinde yok: ' + ad);
    const g = Buffer.alloc(30); [1, 28, 1, 1, islev].forEach((x, i) => g.writeUInt16BE(x, i * 2)); for (let i = 0; i < 5; i++) g.writeInt32BE(v[i] || 0, 10 + i * 4);
    const y = await this.b.gonder(this._cerceve(0x2101, g)), c = y.subarray(10);
    if (y.readUInt16BE(6) !== 0x2102 || c.length < 12 || c.readUInt16BE(8) !== islev) throw hataYap('YABANCI', 'beklenmeyen yanıt (' + ad + ')');
    if (c.readInt16BE(10) || c.length < 18) return null;
    return c.subarray(18, 18 + c.readUInt16BE(16));
  }
  async durumOku(){
    const v = await this._iste('durum'); if (!v || v.length < 14) return null;
    const n = i => v.readUInt16BE(i * 2); return { kip: n(0), kosu: n(1), hareket: n(2), mst: n(3), acil: n(4), alarm: n(5), duzenleme: n(6) };
  }
  // Ana programın O numarası (alt program çalışırken de ana program); numarası yoksa ''
  async programOku(){ const v = await this._iste('program'); if (!v || v.length < 8) return null; const no = v.readInt32BE(4); return no > 0 ? 'O' + String(no).padStart(4, '0') : ''; }
  async parametre(no){
    for (const ad of this.parAd ? [this.parAd] : ['parametre', 'parametreEski']){
      const v = await this._iste(ad, no, no, -1);
      if (v && v.length >= 12 && v.readUInt32BE(0) === no){ this.parAd = ad; return v.readInt32BE(8); }
    }
    return null;
  }
  async makro(no){
    const v = await this._iste('makro', no, no); if (!v || v.length < 8 || (v[6] === 255 && v[7] === 255) || (v[5] !== 10 && v[5] !== 2)) return null;
    return Math.round(v.readInt32BE(0) / Math.pow(v[5], v[7]));
  }
  // Parça sayacı: 6711 parametresi; okunamıyorsa aynı değerin makro değişkeni #3901
  async sayacOku(){
    if (!this.sayacYolu) this.sayacYolu = await this.parametre(6711) !== null ? 'parametre' : (await this.makro(3901) !== null ? 'makro' : 'yok');
    return this.sayacYolu === 'parametre' ? this.parametre(6711) : (this.sayacYolu === 'makro' ? this.makro(3901) : null);
  }
  async alarmOku(){
    const v = await this._iste('alarm', -1, 10, 1, 32), l = []; if (!v) return '';
    const yeni = /^3/.test(this.sistem.tip) || /^..[FG]/.test(this.sistem.seri); // eski serilerde türler başka numaralıdır: yalnız alarm no yazılır
    for (let i = 0; i + 48 <= v.length; i += 48){
      const metin = v.toString('latin1', i + 16, i + 48).replace(/\0.*$/s, '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim();
      l.push(((yeni && FANUC_ALARM[v.readInt32BE(i + 4)]) || '') + String(v.readInt32BE(i)).padStart(4, '0') + (metin ? ' ' + metin : ''));
    }
    return l.slice(0, 3).join(' · ');
  }
  // Sıra önemlidir: önce durum, sonra sayaç. Parça sayacı program bitmeden artar; "bitti" görülünce okunan sayaç kesindir.
  async oku(){
    const d = await this.durumOku(); if (!d) throw hataYap('YABANCI', 'kontrolün durumu okunamadı');
    const durum = fanucDurumu(d), program = await this.programOku(), sayac = await this.sayacOku(), t = performance.now();
    if (!this.hedefAn || t - this.hedefAn > 10000){ this.hedefAn = t; this.hedef = await this.parametre(6713); }
    const alarm = durum === 'alarm' ? await this.alarmOku() || (d.acil === 1 ? 'ACİL STOP' : 'Alarm') : '';
    return { durum, bitti: d.kosu === 0, program, sayac, hedef: this.hedef, alarm, uyari: FANUC_UYARI[d.alarm] || '', ham: d };
  }
  kapat(){ this.b.kapat(this._cerceve(0x0201, Buffer.alloc(0))); }
}

// ---------- Sinyal modülü: Modbus TCP dijital giriş (ağ girişi olmayan makine) ----------
// Art arda üç giriş: 1 çalışıyor (çevrim / yeşil lamba), 2 alarm (kırmızı lamba), 3 parça (her parçada bir sinyal, en az 0,2 sn).
// Üçüncü giriş boşsa her çevrimin sonu bir parça sayılır.
class SinyalModulu {
  constructor(ip, port, ilk){ this.b = new Baglanti(ip, port || 502, t => t.length < 6 ? 0 : (t.readUInt16BE(2) ? -1 : 6 + t.readUInt16BE(4))); this.ilk = Math.max(1, Number(ilk) || 1); this.no = 0; this.calisAn = this.alarmAn = -1e9; this.parca = null; }
  baglan(){ return this.b.ac(); }
  async girisler(){
    const g = Buffer.alloc(12); this.no = (this.no + 1) & 0xffff; g.writeUInt16BE(this.no, 0); g.writeUInt16BE(6, 4); g[6] = 1; g[7] = 2; g.writeUInt16BE(this.ilk - 1, 8); g.writeUInt16BE(3, 10); // 2: dijital girişleri oku
    const y = await this.b.gonder(g);
    if (y.length < 10 || y.readUInt16BE(0) !== this.no || y[7] !== 2) throw hataYap('YABANCI', 'modül girişleri vermiyor' + (y[7] === 0x82 ? ' (Modbus hatası ' + y[8] + ')' : ''));
    return [1, 2, 4].map(b => !!(y[9] & b));
  }
  // Yaklaşık bir saniye boyunca 0,1 saniyede bir bakar: kısa parça sinyali kaçmaz, yanıp sönen lamba durumu değiştirmez
  async oku(){
    const son = performance.now() + OKUMA_MS - 100; let parca = 0;
    for (;;){
      const [calis, alarm, p] = this.giris = await this.girisler(), t = performance.now();
      if (calis) this.calisAn = t; if (alarm) this.alarmAn = t;
      if (p && this.parca === false) parca++; this.parca = p;
      if (t >= son) break; await uyu(100);
    }
    const t = performance.now(), durum = t - this.alarmAn < 3000 ? 'alarm' : (t - this.calisAn < 2000 ? 'calisiyor' : 'bekliyor');
    return { durum, bitti: durum !== 'calisiyor', program: '', sayac: null, parca, hedef: null, alarm: durum === 'alarm' ? 'Alarm lambası yanıyor' : '', uyari: '' };
  }
  kapat(){ this.b.kapat(); }
}

// ---------- Okumadan aralıklara ----------
// m: makinenin diske de yazılan durumu · o: okuma, ulaşılamadıysa null · t: sunucu saatiyle ms. Biten aralıkları (OzERP'nin cnc_olay satırları) döner.
//   durum, bas: süren aralık ve gerçek başlangıcı · kes: bu günkü kısmının başlangıcı · onceki: parça bağlanırken bekletilen çalışma (kısa sürerse kaldığı yerden devam eder)
const GUN_MS = 864e5, TR_MS = 108e5; // Türkiye yıl boyunca UTC+3
const gunBasi = t => Math.floor((t + TR_MS) / GUN_MS) * GUN_MS - TR_MS;
const iso = t => new Date(t).toISOString();
function isle(m, o, t){
  const olay = []; let kalan = 0;
  const yaz = (a, bit) => { if (!(bit > a.kes)) kalan += a.adet; else olay.push({ id: m.id + '-' + a.kes, makine: m.id, durum: a.durum, bas: iso(a.kes), bit: iso(bit), program: a.program || '', alarm: a.alarm || '', adet: a.adet, bekleme: Math.round(a.bekleme / 1000) }); }; // boyu sıfır kalan aralığın (tam gece yarısı biten çevrim) parçası sonrakine geçer
  const oncekiniYaz = () => { if (m.onceki){ yaz(m.onceki, m.onceki.bit); m.onceki = null; } };
  const ac = (durum, bas) => Object.assign(m, { durum, bas, kes: bas, adet: 0, bekleme: 0, alarm: '', calis: bas });
  if (m.goz - t > 5000) Object.assign(m, { durum: '', onceki: null, goz: t, ilk: t, son: m.son && t, sayacAn: t, sure: null }); // saat geri alınmış: eldeki başlangıçlar geçersiz
  t = Math.max(t, m.goz || 0);
  if (m.goz && t - m.goz > BOSLUK_MS){ // köprü çalışmıyordu: aralık son görüldüğü anda biter, arası "kayıt yok" kalır
    if (m.durum){ oncekiniYaz(); yaz(m, m.goz); }
    if (gunBasi(m.goz) !== gunBasi(t)) m.sayac = null; // hangi gün üretildiği bilinmez
    Object.assign(m, { durum: '', sure: null, ilk: t });
  }
  const g = gunBasi(t);
  if (m.durum && m.kes < g){ oncekiniYaz(); yaz(m, g); m.kes = g; m.adet = 0; m.bekleme = 0; } // gece yarısı: sayım yeni günde sıfırdan
  m.goz = t;
  if (!o){
    if (m.durum ? m.durum !== 'kapali' && t - m.son >= KAPALI_MS : m.son && t - (m.ilk || t) >= KAPALI_MS){
      const bas = m.durum ? Math.max(m.son, m.kes) : m.ilk;
      if (m.durum){ oncekiniYaz(); yaz(m, bas); }
      ac('kapali', bas); m.sure = null;
    }
    m.adet += kalan; return olay;
  }
  const sonOkuma = m.son; m.son = t;
  if (m.durum === 'calisiyor' && m.sure != null) m.sure += t - sonOkuma;

  // Sayılan parça
  let ek = 0, tek = false, sonra = 0;
  if (o.parca != null) ek = o.parca; // okuyucu kendi sayıyor (sinyal modülü)
  else if (o.sayac != null){
    if (m.sayac != null){
      const f = o.sayac - m.sayac;
      if (f > 0 && f <= 2 + (t - m.sayacAn) / 3000) ek = f; // daha büyük sıçrama üretim değildir: sayaç elle değiştirilmiş
      else if (f < 0 && o.sayac === 1 && m.durum === 'calisiyor') ek = 1; // hedefe ulaşınca sıfırlanıp yeniden saymış
    }
    m.sayac = o.sayac; m.sayacAn = t;
  }
  if (ek) m.sayacVar = true;
  else if (!m.sayacVar && m.durum === 'calisiyor' && o.durum === 'bekliyor' && o.bitti && t - m.calis >= 10000){
    m.bosCevrim = (m.bosCevrim || 0) + 1; // sayacı kullanılmayan makine: üçüncü çevrimden sonra her program sonu bir parça
    if (m.bosCevrim > 2){ ek = m.bosCevrim === 3 ? 3 : 1; tek = true; }
  }
  if (ek){
    if (m.sure >= 5000) m.cevrim = Math.round(m.sure / (tek ? 1 : ek) / 100) / 10; // iki sayım arasında makinenin çalıştığı süre (sayacı programın başında artıran makinede ölçülemez)
    if (m.durum === 'calisiyor') m.adet += ek; else if (m.onceki) m.onceki.adet += ek; else sonra = ek;
  }
  if (ek || o.bitti) m.sure = 0;

  const program = o.program == null ? m.program || '' : o.program, b = m.onceki;
  if (!m.durum) ac(o.durum, t);
  else if (o.durum !== m.durum || (m.durum === 'calisiyor' && program !== m.program)){
    if (b && o.durum === 'calisiyor' && program === b.program && t - m.bas <= KISA_BEKLEME_MS){
      Object.assign(m, { durum: 'calisiyor', bas: b.bas, kes: b.kes, adet: b.adet, bekleme: b.bekleme + t - b.bit, alarm: '', calis: t, onceki: null });
    } else {
      oncekiniYaz();
      if (m.durum === 'calisiyor' && o.durum === 'bekliyor' && m.adet) m.onceki = { durum: 'calisiyor', bas: m.bas, kes: m.kes, bit: t, program: m.program, adet: m.adet, bekleme: m.bekleme };
      else yaz(m, t);
      ac(o.durum, t);
    }
  } else if (b && t - m.bas > KISA_BEKLEME_MS) oncekiniYaz();
  m.adet += sonra + kalan; m.program = program; m.hedef = o.hedef;
  if (m.durum === 'alarm' && o.alarm) m.alarm = o.alarm;
  return olay;
}
// OzERP'ye giden canlı satır (cnc_canli)
function canliSatir(m){
  const b = m.onceki;
  return { makine: m.id, durum: m.durum, bas: iso(m.bas), program: m.program || '', sayac: m.sayac != null && (m.sayacVar || !(m.bosCevrim > 2)) ? m.sayac : null, hedef: m.hedef > 0 ? m.hedef : null,
    adet: m.adet, bekleme: Math.round(m.bekleme / 1000), cevrim: m.cevrim || null, alarm: m.alarm || '', onceki: b ? { bas: iso(b.bas), program: b.program || '', adet: b.adet, bekleme: Math.round(b.bekleme / 1000) } : null };
}

// ---------- OzERP'ye bağlantı ----------
const CEVAP = { 401: 'köprü anahtarı geçersiz', 403: 'köprü anahtarı geçersiz', 404: 'OzERP\'de CNC tabloları kurulu değil (supabase/cnc.sql)', 409: 'köprü şu anda başka bir bilgisayarda çalışıyor; önce oradan kaldırın' };
async function cagir(ayar, ad, govde){
  const acik = ayar.acikAnahtar || ACIK_ANAHTAR, r = await fetch((ayar.adres || ADRES) + '/rest/v1/rpc/' + ad, { method: 'POST', signal: AbortSignal.timeout(20000), body: JSON.stringify(Object.assign({ p_anahtar: ayar.anahtar }, govde)), headers: { 'Content-Type': 'application/json', apikey: acik, Authorization: 'Bearer ' + acik } });
  const metin = await r.text(); let j = null; try { j = JSON.parse(metin); } catch (e){}
  if (!r.ok || !j) throw Object.assign(new Error(CEVAP[r.status] || 'OzERP yanıtı ' + r.status + ': ' + ((j && j.message) || metin).slice(0, 200)), { status: r.status });
  return j;
}
const hataAdi = e => { const k = e.cause && e.cause.code; return e.name === 'TimeoutError' ? 'OzERP yanıt vermiyor' : (k ? (/CERT|SIGNATURE/.test(k) ? 'güvenli bağlantı kurulamadı, Node.js\'in yeni sürümünü kurun' : 'internete çıkılamıyor') + ' (' + k + ')' : e.message); };
// Virüs programı güvenli bağlantıların arasına giriyorsa kendi sertifikasını bilgisayara tanıtmıştır: tarayıcılar gibi bilgisayarın güvendikleri de kabul edilir (Node 22.19 ve üstü)
function sertifikalar(){ const tls = require('tls'); if (tls.setDefaultCACertificates) try { tls.setDefaultCACertificates([...new Set([...tls.getCACertificates(), ...tls.getCACertificates('system')])]); } catch (e){} }

// ---------- Bu bilgisayarın ağları ----------
// Makineler ayrı ağdadır: bilgisayarın kablolu girişi onların, kablosuz girişi internetin ağında durur (docs/cnc-canli-izleme.md › Ağ düzeni)
const girisler = () => Object.entries(os.networkInterfaces()).flatMap(([ad, l]) => (l || []).filter(x => x.family === 'IPv4' || x.family === 4).map(x => ({ ad, ip: x.address, maske: x.netmask, ic: x.internal })));
const ipSayi = ip => ip.split('.').reduce((t, x) => t * 256 + Number(x), 0), agda = (ip, g) => ((ipSayi(ip) ^ ipSayi(g.ip)) & ipSayi(g.maske)) === 0;
// İşletim sistemi, kablosu takılı olmayan girişi listelemez; IP verilmemiş girişe kendisi 169.254'lü bir adres verir
function agSorunu(ip, l = girisler()){
  const ad = [...new Set(l.filter(g => agda(ip, g)).map(g => g.ad))], ag = ip.replace(/\d+$/, ''), bos = l.find(g => g.ip.startsWith('169.254.'));
  if (ad.length > 1) return 'köprü bilgisayarının "' + ad.join('" ve "') + '" girişleri aynı ağda (' + ag + 'x): kablolu giriş modeme değil makinelerin dağıtıcısına takılır; ofis ağı da ' + ag + 'x ise makine ağına başka bir sayı verilir (ör. 192.168.60.x)';
  if (ad.length) return '';
  return 'köprü bilgisayarı ' + ag + 'x ağında değil: ' + (bos ? '"' + bos.ad + '" girişine IP adresi verilmemiş (' : 'kablolu girişinin kablosuna, dağıtıcıya ve IP adresine bakın (') + ag + '10, maske 255.255.255.0, ağ geçidi boş)';
}
// İnternete çıkan giriş: UDP'de connect paket göndermez, işletim sisteminin seçtiği yolu söyler
const internetGirisi = () => new Promise(c => { const s = require('dgram').createSocket('udp4'); s.once('error', () => c()); s.connect(443, '1.1.1.1', e => { const ip = e ? '' : s.address().address; s.close(); c(girisler().find(g => g.ip === ip)); }); });
async function ayrimYaz(ipler){
  const g = await internetGirisi(), sorun = ipler.map(ip => agSorunu(ip)).find(Boolean); if (!g || !ipler.length) return;
  soyle(sorun ? '! ' + sorun + '.' : ipler.some(ip => agda(ip, g)) ? '! Makineler internete çıkan ağda ("' + g.ad + '"). Ayrı durmaları için dağıtıcıdan modeme kablo çekilmez, kablolu girişin ağ geçidi boş bırakılır.' : '✓ Makine ağı internetten ayrı (internet: "' + g.ad + '").');
}

// ---------- Köprü: makineleri okur, biriktirir, gönderir ----------
const YOL_YOK = ['ZAMAN', 'ETIMEDOUT', 'EHOSTUNREACH', 'EHOSTDOWN', 'ENETUNREACH', 'ENETDOWN'];
function baglantiSorunu(e, a){
  const yer = a.ip + ':' + a.port, ag = (YOL_YOK.includes(e.code) || e.code === 'ECONNREFUSED') && agSorunu(a.ip); if (ag) return ag;
  if (e.code === 'ECONNREFUSED') return yer + (a.yontem === 'focas' ? ' makine ağda ama FOCAS kapalı (kontrolün FOCAS2 sayfasında TCP port 8193 olmalı)' : ' modül ağda ama Modbus TCP kapalı');
  if (YOL_YOK.includes(e.code)) return yer + ' yanıt yok (makine kapalı, ağ kablosu takılı değil ya da IP adresi yanlış)';
  if (e.code === 'KAPANDI' || e.code === 'ECONNRESET') return yer + ' bağlantıyı hemen kapatıyor (aynı anda çok fazla program bağlı olabilir)';
  return yer + ' ' + e.message;
}
// OzERP'deki makine satırı → okunacak adres
function adres(x){
  const a = { id: x.id, ad: x.ad || x.id, yontem: x.yontem, ip: String(x.ip || '').trim(), port: Number(x.port) || (x.yontem === 'io' ? 502 : 8193), giris: Number(x.giris) || 1 };
  a.sorun = a.yontem !== 'focas' && a.yontem !== 'io' ? 'bu bağlantı yöntemini köprü henüz okumuyor' : (a.ip ? '' : 'IP adresi girilmemiş'); a.imza = [a.yontem, a.ip, a.port, a.giris].join('|');
  return a;
}
class Kopru {
  constructor(dizin, ayar, yaz){
    this.dizin = dizin; this.ayar = ayar; this.yaz = yaz; this.calisan = new Map(); this.sorun = new Map(); this.durdu = false;
    this.d = { makine: {}, canli: {}, olay: [], liste: [] };
    try { Object.assign(this.d, JSON.parse(fs.readFileSync(path.join(dizin, 'durum.json'), 'utf8'))); }
    catch (e){ if (e.code !== 'ENOENT'){ yaz('durum.json okunamadı, sıfırdan başlanıyor: ' + e.message); try { fs.renameSync(path.join(dizin, 'durum.json'), path.join(dizin, 'durum-bozuk.json')); } catch (x){} } }
    Object.values(this.d.makine).forEach(m => { m.gonderilen = ''; }); // açılışta her makinenin durumu bir kez yeniden gönderilir
    this.saat = { sunucu: Date.now(), perf: performance.now(), duvar: Date.now(), suphe: 0 }; this.sonGonderim = -1e9;
  }
  // Sunucu saatiyle şu an. Bilgisayar uyuduysa ya da saati değiştiyse doğrusu sunucudan öğrenilene kadar (en çok 10 sn) null
  simdi(){
    const s = this.saat, p = performance.now(), kayma = Date.now() - s.duvar - (p - s.perf);
    if (Math.abs(kayma) > 5000 && !s.suphe){ s.suphe = p; this.sonGonderim = -1e9; this.uyandir(); }
    if (s.suphe){ if (p - s.suphe < 10000) return null; this.saat = { sunucu: s.sunucu + p - s.perf + Math.max(0, kayma), perf: p, duvar: Date.now(), suphe: 0 }; }
    return this.saat.sunucu + p - this.saat.perf;
  }
  saatAyarla(simdi, gecen){
    const p = performance.now(), yeni = Date.parse(simdi) + gecen / 2, s = this.saat;
    if (yeni && gecen < 5000 && (s.suphe || Math.abs(yeni - (s.sunucu + p - s.perf)) > 500)) this.saat = { sunucu: yeni, perf: p, duvar: Date.now(), suphe: 0 };
  }
  // Durum ve gönderilmemiş veri diskte durur. Önce yan dosyaya yazılır: elektrik kesilse de ya eskisi ya yenisi sağlam kalır.
  kaydet(){
    clearTimeout(this.kayitSaati); this.kayitSaati = null;
    const d = path.join(this.dizin, 'durum.json');
    try { const f = fs.openSync(d + '.yeni', 'w'); try { fs.writeFileSync(f, JSON.stringify(this.d)); fs.fsyncSync(f); } finally { fs.closeSync(f); } fs.renameSync(d + '.yeni', d); }
    catch (e){ if (!this.kayitHatasi) this.yaz('durum.json yazılamadı: ' + e.message); this.kayitHatasi = true; return; }
    this.kayitHatasi = false;
  }
  kaydetSonra(ms){ const an = performance.now() + ms; if (this.durdu || (this.kayitSaati && this.kayitAn <= an)) return; clearTimeout(this.kayitSaati); this.kayitAn = an; this.kayitSaati = setTimeout(() => this.kaydet(), ms); }
  uyandir(){ if (this.uyanis) this.uyanis(); }

  // Makine listesi OzERP › CNC Canlı İzleme › Bağlantılar'dan gelir
  listeyiAl(liste){
    this.d.liste = liste;
    liste.forEach(x => {
      const a = adres(x), e = this.calisan.get(a.id);
      if (e && e.imza === a.imza){ e.ad = a.ad; return; }
      if (e) e.bitti = true;
      this.calisan.set(a.id, a); this.sorun.delete(a.id); if (a.sorun) this.sorun.set(a.id, a.sorun); else this.oku(a);
    });
    this.calisan.forEach((a, id) => { if (!liste.some(x => x.id === id)){ a.bitti = true; this.calisan.delete(id); this.sorun.delete(id); delete this.d.makine[id]; } });
  }
  async oku(a){
    let c = null, kacinci = 0, ilkHata = 0;
    while (!this.durdu && !a.bitti){
      const t0 = performance.now(); let o = null, sorun = '';
      try {
        if (!c){ c = a.baglanti = okuyucu(a); await c.baglan(); this.yaz(a.ad + ' bağlandı' + (c.sistem ? ': FANUC ' + Object.values(c.sistem).join(' ') : '')); }
        o = await c.oku(); kacinci = ilkHata = 0; sorun = o.uyari;
      } catch (e){
        if (c) c.kapat(); c = null; kacinci++; ilkHata = ilkHata || t0;
        // Kapanan makine sorun değildir ("Kapalı" yazar). Hiç bağlanamamış ya da ağda olup yanıt vermeyen makine ve bu bilgisayarın makine ağından düşmesi bildirilir.
        if (!this.d.makine[a.id] || (t0 - ilkHata > 120000 && !YOL_YOK.includes(e.code)) || (t0 - ilkHata > KAPALI_MS && agSorunu(a.ip))) sorun = baglantiSorunu(e, a);
        if (kacinci === 1 && !this.durdu && !a.bitti) this.yaz(a.ad + ' okunamadı: ' + baglantiSorunu(e, a));
      }
      if (this.durdu || a.bitti) break;
      if (sorun !== (this.sorun.get(a.id) || '')){ if (sorun) this.sorun.set(a.id, sorun); else this.sorun.delete(a.id); this.sonGonderim = -1e9; this.uyandir(); }
      const t = this.simdi(); if (t !== null) this.okundu(a.id, o, t);
      await uyu(o ? Math.max(a.yontem === 'io' ? 0 : 50, OKUMA_MS - (performance.now() - t0)) : Math.min(10000, 1000 * kacinci));
    }
    if (c) c.kapat();
  }
  okundu(id, o, t){
    let m = this.d.makine[id], olay, c; if (!m){ if (!o) return; m = this.d.makine[id] = { id }; }
    try { olay = isle(m, o, Math.round(t)); this.kaydetSonra(30000); if (!m.durum) return; c = canliSatir(m); }
    catch (e){ this.yaz('Makinenin kayıtlı durumu bozuk, sıfırdan başlanıyor (' + id + '): ' + e.message); this.d.makine[id] = { id }; return; }
    const metin = JSON.stringify(c);
    if (!olay.length && metin === m.gonderilen) return;
    m.gonderilen = metin; c.an = iso(t); this.d.canli[id] = c; this.d.olay.push(...olay);
    this.kaydetSonra(2000 + this.d.olay.length * 20); this.uyandir(); // internet uzun süre yoksa kuyruk büyür: daha seyrek yazılır
  }
  async cagir(ad, govde){ const t0 = performance.now(), j = await cagir(this.ayar, ad, govde); this.saatAyarla(j.simdi, performance.now() - t0); return j; }
  // Sıradaki paket. 400 dönen paket hiçbir zaman kabul edilmeyecektir: dosyaya yazılıp atlanır, arkasındakiler beklemesin.
  async gonder(){
    const olay = this.d.olay.slice(0, 500), canli = this.d.olay.length > 500 ? [] : Object.values(this.d.canli), paket = { surum: SURUM, kurulum: this.ayar.kurulum, hata: [...new Set(this.sorun.values())].map(s => [...this.calisan.values()].filter(a => this.sorun.get(a.id) === s).map(a => a.ad).join(', ') + ': ' + s).join(' · ').slice(0, 300) };
    if (canli.length) paket.canli = canli; if (olay.length) paket.olay = olay;
    try { const j = await this.cagir('cnc_yaz', { p_paket: paket }); if (j.atlanan && j.atlanan.length) this.yaz('OzERP\'de olmayan makine: ' + j.atlanan.join(', ')); }
    catch (e){ if (e.status !== 400) throw e; this.yaz('Paket kabul edilmedi, atlanan.jsonl dosyasına yazıldı: ' + e.message); try { fs.appendFileSync(path.join(this.dizin, 'atlanan.jsonl'), JSON.stringify(paket) + '\n'); } catch (x){} }
    this.d.olay.splice(0, olay.length); canli.forEach(c => { if (this.d.canli[c.makine] === c) delete this.d.canli[c.makine]; });
    this.sonGonderim = performance.now(); if (canli.length || olay.length) this.kaydet();
  }
  // Tek döngü: listeyi alır, değişiklikleri hemen, değişiklik yoksa 30 saniyede bir sinyal gönderir. İnternet yokken biriktirir, artan aralıklarla yeniden dener.
  async calis(){
    let ayarAn = -1e9, hata = 0;
    while (!this.durdu){
      try {
        if (performance.now() - ayarAn > AYAR_MS){ const j = await this.cagir('cnc_ayar', { p_kurulum: this.ayar.kurulum }); ayarAn = performance.now(); if (this.durdu) break; this.listeyiAl(j.makineler || []); }
        if (Object.keys(this.d.canli).length || this.d.olay.length || performance.now() - this.sonGonderim > SINYAL_MS) await this.gonder();
        if (hata || !this.bagli) this.yaz('OzERP\'ye bağlandı, ' + this.calisan.size + ' makine');
        this.bagli = true; hata = 0; this.sonHata = '';
      } catch (e){
        hata++;
        if (e.status === 409){ this.d.olay = []; this.d.canli = {}; this.listeyiAl([]); ayarAn = -1e9; } // öteki köprü zaten yazıyor: iki kez sayılmasın
        else if (!this.calisan.size && this.d.liste.length) this.listeyiAl(this.d.liste); // internet yokken de son bilinen listeyle okur
        const s = hataAdi(e); if (s !== this.sonHata || hata % 60 === 0) this.yaz('OzERP\'ye gönderilemedi: ' + s + ' (yeniden denenecek)'); this.sonHata = s;
      }
      if (this.durdu) break;
      const degisti = !hata && (Object.keys(this.d.canli).length || this.d.olay.length);
      await new Promise(c => { const s = setTimeout(c, hata ? Math.min(60000, 1000 * 2 ** hata) : (degisti ? 200 : Math.max(200, Math.min(this.sonGonderim + SINYAL_MS, ayarAn + AYAR_MS) - performance.now()))); this.uyanis = () => { if (!hata){ clearTimeout(s); setTimeout(c, 100); } }; });
      this.uyanis = null;
    }
  }
  async dur(){ this.durdu = true; this.uyandir(); this.calisan.forEach(a => { if (a.baglanti) a.baglanti.kapat(); }); this.kaydet(); await uyu(400); this.kaydet(); }
}

// ---------- Komutlar ----------
const soyle = s => console.log(s);
// Soru sorar; pencere kapatılır ya da Ctrl+C'ye basılırsa null
const sor = s => new Promise(c => { const r = require('readline').createInterface({ input: process.stdin, output: process.stdout }); r.once('close', () => c(null)); r.question(s, y => { c(y.trim()); r.close(); }); });
const oku1 = o => DURUM_AD[o.durum] + (o.program ? ' · ' + o.program : '') + (o.sayac != null ? ' · sayaç ' + o.sayac : '') + (o.alarm ? ' · ' + o.alarm : '');
const okuyucu = a => a.yontem === 'io' ? new SinyalModulu(a.ip, a.port, a.giris) : new Fanuc(a.ip, a.port);

async function dene(ip, giris, port){
  if (!net.isIPv4(ip || '')){ soyle('IP adresi 192.168.50.101 biçiminde yazılmalı.'); return 1; }
  const a = { ip, giris, yontem: giris ? 'io' : 'focas', port: Number(port) || (giris ? 502 : 8193) }, c = okuyucu(a); let bitti = false;
  if (process.stdin.isTTY){ process.stdin.resume(); process.stdin.once('data', () => { bitti = true; }); }
  soyle('\n' + ip + ':' + a.port + ' adresine bağlanılıyor…');
  try {
    await c.baglan(); let o = await c.oku(), once = '', parca = 0;
    if (giris) soyle('✓ Modül yanıt veriyor. Giriş ' + c.ilk + ' çalışıyor, ' + (c.ilk + 1) + ' alarm, ' + (c.ilk + 2) + ' parça sinyali.');
    else {
      const s = c.sistem, h = o.ham;
      soyle('✓ Bağlandı: FANUC ' + s.tip + ' ' + ({ T: 'torna', TT: 'torna', M: 'işleme merkezi' }[s.tur] || s.tur) + ', yazılım ' + s.seri + ' ' + s.surum + '\n');
      soyle('  Durum     ' + DURUM_AD[o.durum] + '  (' + (FANUC_KIP[h.kip] || h.kip) + ', ' + (FANUC_KOSU[h.kosu] || h.kosu) + ')'); soyle('  Program   ' + (o.program || 'O numarası yok'));
      soyle('  Sayaç     ' + (o.sayac == null ? 'okunamadı' : o.sayac) + (o.hedef ? '  (hedef ' + o.hedef + ')' : '')); soyle('  Alarm     ' + (o.alarm || o.uyari || 'yok')); soyle('  Ham       ' + JSON.stringify(h));
    }
    soyle('\nMakinenin ekranıyla karşılaştırın. Değişiklikler aşağıya yazılır; durdurmak için Enter.');
    while (!bitti){
      const x = giris ? c.giris.slice(0, 2).map((g, i) => (i ? 'alarm ' : 'çalışıyor ') + (g ? 'AÇIK' : 'kapalı')).join(' · ') + ' · parça sinyali ' + (parca += o.parca) + ' kez' : oku1(o);
      if (x !== once) soyle(new Date().toTimeString().slice(0, 8) + '  ' + (once = x));
      if (!giris) await uyu(OKUMA_MS); o = await c.oku();
    }
    return 0;
  } catch (e){ soyle('✗ ' + baglantiSorunu(e, a)); return 1; }
  finally { c.kapat(); process.stdin.pause(); }
}
async function ara(){
  const l = girisler().filter(g => !g.ic), bos = l.find(g => g.ip.startsWith('169.254.')), internet = await internetGirisi(), aglar = [...new Set(l.filter(g => /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(g.ip)).map(g => g.ip.replace(/\d+$/, '')))];
  soyle('\nBu bilgisayarın ağ girişleri:' + (l.map(g => '\n  ' + g.ip.padEnd(16) + g.ad + (internet && internet.ip === g.ip ? '  (internet)' : '')).join('') || ' yok'));
  if (bos) soyle('! "' + bos.ad + '" girişine IP adresi verilmemiş. Makineler bu girişteyse IP 192.168.50.10, maske 255.255.255.0 verin, ağ geçidi boş kalsın (BENIOKU.txt).');
  const cift = l.filter(g => !g.ip.startsWith('169.254.')).map(g => agSorunu(g.ip, l)).find(Boolean); if (cift) soyle('! ' + cift + '.');
  if (!aglar.length){ soyle('✗ Bu bilgisayar bir yerel ağa bağlı görünmüyor.'); return 1; }
  const bulunan = [];
  for (const ag of aglar){
    soyle('\n' + ag + '1 – ' + ag + '254 arasında Fanuc aranıyor…'); const sira = Array.from({ length: 254 }, (_, i) => ag + (i + 1));
    await Promise.all(Array.from({ length: 64 }, async () => {
      for (let ip; (ip = sira.shift());){
        if (!await new Promise(c => { const s = net.connect(8193, ip), bit = v => { s.destroy(); c(v); }; s.setTimeout(700, () => bit(false)); s.on('connect', () => bit(true)); s.on('error', () => bit(false)); })) continue;
        const f = new Fanuc(ip); try { await f.baglan(); bulunan.push(ip); soyle('✓ ' + ip + '  FANUC ' + f.sistem.tip + ' ' + f.sistem.tur + ', yazılım ' + f.sistem.seri); } catch (e){ soyle('– ' + ip + '  Fanuc yanıtı vermedi: ' + e.message); } f.kapat();
      }
    }));
  }
  soyle(bulunan.length ? bulunan.length + ' makine bulundu.' : 'Bulunamadı. Makineler açık mı, ağ kablosu takılı mı, kontrolün COMMON sayfasındaki IP adresi bu ağlardan birinde mi, FOCAS2 sayfasında TCP port 8193 yazıyor mu?' +
    (internet && aglar.length === 1 && agda(aglar[0] + '1', internet) ? '\nYalnız internet ağına bakıldı. Makineler ayrı ağdaysa bu bilgisayarın kablolu girişine o ağdan bir IP verilmelidir (BENIOKU.txt).' : ''));
  if (!cift) await ayrimYaz(bulunan); return bulunan.length ? 0 : 1;
}
async function menu(){
  for (;;){
    soyle('\nOzERP köprüsü ' + SURUM + '\n\n  1  Makineleri bul       bu bilgisayarın ağlarında Fanuc kontrolleri arar\n  2  Bir makineyi dene    okuduklarını ekrana yazar, OzERP\'ye bir şey göndermez\n  3  Sinyal modülü dene   ağ girişi olmayan makineye bağlanan modülün girişlerini gösterir\n  4  Bu bilgisayara kur   bilgisayar her açıldığında kendiliğinden çalışır\n  5  Kurulumu kaldır\n  6  Çıkış\n');
    const s = await sor('Numara yazıp Enter\'a basın: ');
    if (s === null || s === '6') return 0;
    if (s === '1') await ara();
    else if (s === '2'){ const ip = await sor('Makinenin IP adresi (ör. 192.168.50.101): '); if (ip) await dene(ip); }
    else if (s === '3'){ const ip = await sor('Modülün IP adresi (ör. 192.168.50.103): '); if (ip) await dene(ip, Number(await sor('Makinenin ilk girişi (boş: 1): ')) || 1); }
    else if (s === '4') await kur({});
    else if (s === '5') await kaldir({});
  }
}

// ---------- Kurulum: program kendi klasörüne kopyalanır, işletim sistemi her açılışta başlatır ----------
const WIN = process.platform === 'win32', MAC = process.platform === 'darwin', AD = 'OzERP Kopru';
const YER = WIN ? path.join(process.env.ProgramData || 'C:\\ProgramData', AD) : (MAC ? '/Library/Application Support/' + AD : '/opt/ozerp-kopru');
const HIZMET = MAC ? '/Library/LaunchDaemons/com.ozerp.kopru.plist' : '/etc/systemd/system/ozerp-kopru.service';
const arac = ad => WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', ad + '.exe') : ad;
const calistirKomut = (ad, a) => { const r = spawnSync(arac(ad), a, { encoding: 'utf8' }); return { tamam: r.status === 0, cikti: ((r.stdout || '') + (r.stderr || '') + (r.error ? r.error.message : '')).trim() }; };
const komut = (ad, a) => { const r = calistirKomut(ad, a); if (!r.tamam) throw new Error(ad + ' ' + a[0] + ': ' + r.cikti); return r.cikti; };
const xml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
// Kurmak ve kaldırmak yönetici izni ister. İzin yoksa aynı komut izin istenerek başlatılır
const izinVar = s => s.pencere || (WIN ? /S-1-16-(12288|16384)/.test(calistirKomut('whoami', ['/groups']).cikti) : process.getuid() === 0);
function izinle(is){
  if (!WIN){ soyle('\nBilgisayarın açılış parolası istenecek (yazarken ekranda görünmez).'); return spawnSync('sudo', [process.execPath, __filename, is], { stdio: 'inherit' }).status; }
  soyle('\nWindows izin soracak: "Evet" deyin. İşlem yeni pencerede sürer.');
  const t = x => "'" + x.replace(/'/g, "''") + "'";
  const r = spawnSync(arac('WindowsPowerShell\\v1.0\\powershell'), ['-NoProfile', '-Command', 'Start-Process -Verb RunAs -Wait -FilePath ' + t(process.execPath) + ' -ArgumentList ' + t('"' + __filename + '" ' + is + ' --pencere')], { stdio: ['inherit', 'inherit', 'ignore'] }).status; if (r) soyle('✗ Yönetici izni verilmedi, bir şey yapılmadı.');
  return r;
}
const durdur = () => WIN ? calistirKomut('schtasks', ['/End', '/TN', AD]) : (MAC ? calistirKomut('launchctl', ['bootout', 'system', HIZMET]) : calistirKomut('systemctl', ['stop', 'ozerp-kopru']));
async function hizmetKur(node, dosya, ayar){
  if (WIN){
    // Klasörü yalnız yönetici değiştirebilir, anahtarı başka kullanıcı okuyamaz. S-1-5-19 (LOCAL SERVICE): köprünün çalıştığı, yetkisi en az hesap
    komut('icacls', [YER, '/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F', '*S-1-5-19:(OI)(CI)M', '*S-1-5-32-545:(OI)(CI)RX']);
    komut('icacls', [ayar, '/inheritance:r', '/grant:r', '*S-1-5-18:F', '*S-1-5-32-544:F', '*S-1-5-19:R']);
    // Görev: açılışta başlar, süresi sınırsızdır. Dakikalık tetik kapanan köprüyü yeniden başlatır; çalışırken ikincisini açmaz
    const g = path.join(YER, 'gorev.xml');
    fs.writeFileSync(g, '\ufeff<?xml version="1.0" encoding="UTF-16"?>\r\n<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task"><RegistrationInfo><Description>CNC makinelerini okuyup OzERP\'ye gönderir</Description></RegistrationInfo>' +
      '<Triggers><BootTrigger><Enabled>true</Enabled></BootTrigger><TimeTrigger><Repetition><Interval>PT1M</Interval></Repetition><StartBoundary>2026-01-01T00:00:00</StartBoundary><Enabled>true</Enabled></TimeTrigger></Triggers>' +
      '<Principals><Principal id="Author"><UserId>S-1-5-19</UserId></Principal></Principals><Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><StartWhenAvailable>true</StartWhenAvailable><ExecutionTimeLimit>PT0S</ExecutionTimeLimit><Enabled>true</Enabled></Settings>' +
      '<Actions Context="Author"><Exec><Command>' + xml(node) + '</Command><Arguments>"' + xml(dosya) + '"</Arguments><WorkingDirectory>' + xml(YER) + '</WorkingDirectory></Exec></Actions></Task>', 'utf16le');
    komut('schtasks', ['/Create', '/TN', AD, '/XML', g, '/F']); fs.unlinkSync(g); komut('schtasks', ['/Run', '/TN', AD]);
  } else if (MAC){ // caffeinate: bilgisayar prizdeyken köprü çalıştığı sürece uyumaz
    fs.writeFileSync(HIZMET, '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>Label</key><string>com.ozerp.kopru</string><key>ProgramArguments</key><array>' +
      ['/usr/bin/caffeinate', '-s', node, dosya].map(x => '<string>' + xml(x) + '</string>').join('') + '</array><key>RunAtLoad</key><true/><key>KeepAlive</key><true/></dict></plist>\n', { mode: 0o644 });
    for (let i = 0;; i++){ try { komut('launchctl', ['bootstrap', 'system', HIZMET]); break; } catch (e){ if (i > 9) throw e; await uyu(1000); } } // eskisinin kapanması birkaç saniye sürebilir
  } else {
    fs.writeFileSync(HIZMET, '[Unit]\nDescription=OzERP köprüsü: CNC makinelerini okur\nWants=network-online.target\nAfter=network-online.target\n\n[Service]\nExecStart="' + node + '" "' + dosya + '"\nRestart=always\nRestartSec=5\nNoNewPrivileges=yes\nProtectSystem=strict\nReadWritePaths=' + YER + '\nPrivateTmp=yes\n\n[Install]\nWantedBy=multi-user.target\n');
    komut('systemctl', ['daemon-reload']); komut('systemctl', ['enable', 'ozerp-kopru']); komut('systemctl', ['restart', 'ozerp-kopru']);
  }
}
async function kur(s){
  if (!izinVar(s)) return izinle('kur');
  const ayarYeri = path.join(YER, 'ayar.json'), gunluk = path.join(YER, 'kopru.log'); let ayar = {}, liste; try { ayar = JSON.parse(fs.readFileSync(ayarYeri, 'utf8')); } catch (e){}
  ayar.kurulum = ayar.kurulum || require('crypto').randomUUID(); if (s.adres) ayar.adres = s.adres;
  for (;;){
    const y = s.anahtar || await sor('\nKöprü anahtarı' + (ayar.anahtar ? ' (kayıtlı olan için yalnız Enter)' : ' (OzERP\'nin kurulum betiği Supabase\'de çalışınca görünür)') + ': '); if (y === null) return 1; if (y) ayar.anahtar = y;
    try { liste = (await cagir(ayar, 'cnc_ayar', { p_kurulum: ayar.kurulum })).makineler; break; }
    catch (e){ soyle('✗ ' + hataAdi(e)); if (s.anahtar || (e.status !== 401 && e.status !== 403)) return 1; ayar.anahtar = ''; }
  }
  soyle('✓ OzERP\'ye bağlandı. İzlenecek ' + liste.length + ' makine' + (liste.length ? ':' : '. OzERP › CNC Canlı İzleme › Bağlantılar\'dan girin; köprü 5 dakika içinde kendisi görür.'));
  for (const x of liste){
    const a = adres(x), c = okuyucu(a);
    try { if (a.sorun) throw new Error(a.sorun); await c.baglan(); soyle('  ✓ ' + a.ad + ': ' + oku1(await c.oku())); } catch (e){ soyle('  – ' + a.ad + ': ' + (a.sorun || baglantiSorunu(e, a))); }
    c.kapat();
  }
  await ayrimYaz(liste.map(x => adres(x).ip).filter(ip => net.isIPv4(ip)));
  durdur(); fs.mkdirSync(YER, { recursive: true });
  const dosya = path.join(YER, 'ozerp-kopru.js'), boy = fs.existsSync(gunluk) ? fs.statSync(gunluk).size : 0; if (path.resolve(__filename) !== path.resolve(dosya)) fs.copyFileSync(__filename, dosya);
  fs.writeFileSync(ayarYeri, JSON.stringify(ayar), { mode: 0o600 });
  await hizmetKur(process.execPath.replace(/\/Cellar\/(node[^/]*)\/[^/]+\//, '/opt/$1/'), dosya, ayarYeri); // Homebrew: güncellemede değişmeyen yol
  let y = ''; for (let i = 0; i < 40; i++){ // gerçekten çalıştığı kendi günlüğünden görülür
    await uyu(1000); y = fs.existsSync(gunluk) ? fs.readFileSync(gunluk).subarray(boy).toString() : '';
    if (!y.includes('OzERP\'ye bağlandı')) continue;
    soyle('✓ Kuruldu ve çalışıyor. Bilgisayar her açıldığında kendiliğinden başlar; bu pencere kapatılabilir.' + (WIN ? '\n  Bilgisayarın uyku modunu kapatın (Ayarlar › Sistem › Güç): uyuyan bilgisayar makineleri okuyamaz.' : '')); return 0;
  }
  soyle('✗ Kuruldu ama çalışmadı. ' + (y ? 'Köprünün günlüğü:\n' + y.trim().split('\n').slice(-5).join('\n') : 'Köprü hiç başlamadı.') + '\n  Günlük: ' + gunluk + '\n  Node: ' + process.execPath); return 1;
}
async function kaldir(s){
  if (!izinVar(s)) return izinle('kaldir');
  durdur(); if (WIN) calistirKomut('schtasks', ['/Delete', '/TN', AD, '/F']); else { if (!MAC) calistirKomut('systemctl', ['disable', 'ozerp-kopru']); fs.rmSync(HIZMET, { force: true }); if (!MAC) calistirKomut('systemctl', ['daemon-reload']); }
  fs.rmSync(YER, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); soyle('✓ Köprü bu bilgisayardan kaldırıldı.'); return 0;
}

// Kurulu köprü: işletim sistemi başlatır, sürekli çalışır
async function calistir(ayar){
  const dizin = __dirname, gunluk = path.join(dizin, 'kopru.log');
  const yaz = s => { const l = new Date(Date.now() + TR_MS).toISOString().slice(0, 19).replace('T', ' ') + '  ' + s; soyle(l); try { if (fs.existsSync(gunluk) && fs.statSync(gunluk).size > 1e6) fs.renameSync(gunluk, gunluk + '.eski'); fs.appendFileSync(gunluk, l + '\n'); } catch (e){} };
  for (let i = 0;; i++){ // aynı bilgisayarda ikinci köprü açılmaz; eskisi kapanıyorsa beklenir
    const e = await new Promise(c => { const k = net.createServer().once('error', c); k.listen(ayar.kilitPort || KILIT_PORT, '127.0.0.1', () => c(null)); });
    if (!e || e.code !== 'EADDRINUSE') break;
    if (i > 9){ yaz('Köprü bu bilgisayarda zaten çalışıyor.'); return 0; }
    await uyu(1000);
  }
  const k = new Kopru(dizin, ayar, yaz), kapat = async () => { yaz('Köprü kapanıyor'); await k.dur(); process.exit(0); };
  process.on('SIGINT', kapat); process.on('SIGTERM', kapat);
  process.on('uncaughtException', e => { yaz('Beklenmeyen hata: ' + (e.stack || e)); k.kaydet(); process.exit(1); }); // işletim sistemi yeniden başlatır
  yaz('Köprü ' + SURUM + ' başladı'); await k.calis(); return 0;
}

module.exports = { isle, canliSatir, fanucDurumu, Fanuc, SinyalModulu, Kopru, FANUC_OKU, agSorunu, izinle, YER, ADRES, ACIK_ANAHTAR };

if (require.main === module) (async () => {
  if (Number(process.versions.node.split('.')[0]) < 18){ soyle('Node.js 18 ya da üstü gerekir (bu bilgisayarda ' + process.versions.node + '). Yenisini https://nodejs.org adresinden kurun.'); return 1; }
  const [is, ...k] = process.argv.slice(2), al = ad => { const i = k.indexOf('--' + ad); return i < 0 ? '' : k[i + 1] || ''; }, s = { anahtar: al('anahtar'), adres: al('adres'), pencere: k.includes('--pencere') };
  sertifikalar();
  if (is === 'dene') return dene(k[0], k.includes('--sinyal') ? Number(al('sinyal')) || 1 : 0, al('port'));
  if (is === 'ara') return ara();
  if (is === 'kur') return kur(s);
  if (is === 'kaldir') return kaldir(s);
  if (is){ soyle(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 11).map(x => x.replace(/^\/\/ ?/, '')).join('\n')); return 1; }
  let ayar; try { ayar = JSON.parse(fs.readFileSync(path.join(__dirname, 'ayar.json'), 'utf8')); } catch (e){}
  return ayar && ayar.anahtar ? calistir(ayar) : menu();
})().catch(e => { soyle('✗ ' + (e.stack || e)); return 1; }).then(async kod => { if (process.argv.includes('--pencere')) await sor('\nKapatmak için Enter\'a basın.'); process.exit(kod); }); // izinle açılan pencere sonuç okunmadan kapanmasın
