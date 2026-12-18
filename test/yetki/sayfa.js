// Sunucu yetkisi sayfa testi: sunucu bir role yalnız okuyabildiği alanların kayıtlarını gönderir (supabase/yetki.sql).
// Bu, rolün ekranında görünen hiçbir şeyi eksiltmemeli. Her sayfa için yalnız o sayfayı gören ("maliyet" işaretsiz) bir rol
// iki kez açılır: tam veriyle ve sunucunun o role göndereceği veriyle (test/yetki/alan.js ile süzülmüş). Sayfa yazısı aynı olmalı.
//   node test/yetki/sayfa.js [sayfa …]      (PostgreSQL gerekmez; test/sunucu.js ile örnek veri kullanılır)
// Yeni bir sayfa para / satış bilgisi gösteriyorsa burada fark çıkar: sayfayı alan.js ve supabase/yetki.sql'deki
// PARA_SAYFA (c_para_sayfa) listesine ekleyin ya da kaydın alanını düzeltin.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { baslat } = require('../sunucu');
const { ornekVeri } = require('../ornek-veri');
const A = require('./alan');

const SAAT = '2026-12-08T10:00:00+03:00';
// Bilerek farklı olanlar: eski işlem geçmişinde başka alanların satırları vardır, rol onları görmez
const BEKLENEN_FARK = { islemgecmisi: 'rol, alanı dışındaki kayıtların geçmiş satırlarını görmez' };
// Kendi başına rol sayfası olmayanlar: Takvim, Özet'i görene; Beyan rehberi, Özet ve vergi ödemesini görene açılır
const ROL_SAYFASI = { takvim: ['ozet'], beyan: ['ozet', 'vergiodeme'] };
// örnek veride olmayan para türü tanım kayıtları
const EK = {
  'tanimKayitlari/x-virgo': { tur: 'virgo', tarih: '2026-12-03', hareket: 'Harcama', kategori: 'İşletme gideri', tutar: 5000, pb: '₺', odeyen: 'Fatih' },
  'tanimKayitlari/x-mesai': { tur: 'mesaiKaydi', personelId: 'p1', tarih: '2026-12-02', bas: '17:00', bit: '19:00', mola: 0, mesaiTur: 'Normal' },
  'tanimKayitlari/x-kesinti': { tur: 'maasKesintisi', personelId: 'p2', tarih: '2026-12-04', tutar: 500, ay: '2026-12' },
  'tanimKayitlari/x-avans': { tur: 'maasAvansi', personelId: 'p3', tarih: '2026-12-05', tutar: 2000, ay: '2026-12' },
  'tanimKayitlari/x-sabit': { tur: 'sabitKiymet', ad: 'Kompresör', alisTarihi: '2026-06-01', bedel: 200000, omurYil: 5, makineId: 'm1', hesap: '253' },
  'tanimKayitlari/x-teminat': { tur: 'teminat', banka: 'Banka', tutar: 100000, paraBirimi: '₺', duzenlemeTarihi: '2026-10-01', vade: '2027-10-01', durum: 'Aktif' }
};

function veri(sayfa, suz){
  const v = JSON.parse(JSON.stringify(ornekVeri()));
  Object.keys(EK).forEach(k => { v[k] = { data: Object.assign({ olusturma: '2026-12-01T00:00:00Z' }, EK[k]) }; });
  v['kullanicilar/u-rol'] = { data: { ad: 'Rol Kişi', rol: 'Deneme', olusturma: '2025-01-01T00:00:00Z' } };
  v['kullanicilar/u-yon'] = { data: { ad: 'Yönetici Kişi', rol: 'Yönetici', olusturma: '2025-01-01T00:00:00Z' } };
  const c = v['config/genel'].data;
  c.ozelRoller = ['Deneme']; c.rolSekmeler = { Deneme: ROL_SAYFASI[sayfa] || [sayfa] }; c.rolIzinleri = { Deneme: { ekle: true, duzenle: true, sil: false, onay: false, maliyet: false } };
  if (!suz) return v;
  const izin = A.alanlar('Deneme', ROL_SAYFASI[sayfa] || [sayfa], false);
  Object.keys(v).forEach(k => {
    const col = k.slice(0, k.lastIndexOf('/'));
    if (col === 'personel' && !izin.includes('para')) A.MAAS_ALAN.forEach(f => delete v[k].data[f]); // maaş personelUcret'te durur
    if (!izin.includes(A.alan(col, v[k].data))) delete v[k];
  });
  return v;
}

async function ac(tarayici, port, hatalar){
  const ctx = await tarayici.newContext({ viewport: { width: 1400, height: 1000 }, timezoneId: 'Europe/Istanbul', locale: 'tr-TR', serviceWorkers: 'block' });
  await ctx.route(u => u.hostname !== '127.0.0.1', r => r.fulfill({ status: 200, body: '' }));
  await ctx.addInitScript(() => { sessionStorage.setItem('ozerp_oturum_v1', 'u-rol'); localStorage.setItem('utakip_aktif_kullanici_v1', 'u-rol'); });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(SAAT));
  p.on('pageerror', e => hatalar.push(e.message));
  p.on('dialog', d => d.dismiss().catch(() => {}));
  await p.goto('http://127.0.0.1:' + port + '/');
  await p.waitForFunction(() => window.__ozerp && window.__ozerp.state().config && window.__ozerp.state().kullanicilar.length, null, { timeout: 30000 });
  await p.waitForTimeout(600);
  return { p, ctx };
}
async function sayfaYazisi(x, sayfa){
  const gorur = await x.p.evaluate(t => { const n = document.querySelector('.navbtn[data-tab="' + t + '"]'); if (!n || n.classList.contains('yetkisiz')) return false; n.click(); return true; }, sayfa);
  if (!gorur) return null;
  await x.p.waitForTimeout(500);
  return x.p.evaluate(t => (document.getElementById('panel-' + t) || {}).innerText || '', sayfa);
}

async function main(){
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
  const tum = [...new Set([...html.matchAll(/data-tab="([a-z]+)"/g)].map(m => m[1]))];
  const sayfalar = process.argv.slice(2).length ? process.argv.slice(2) : tum;
  const tarayici = await chromium.launch();
  const sorunlu = [];
  let ayni = 0, atlanan = 0;
  for (const s of sayfalar){
    const SA = await baslat(veri(s, false), 0), SB = await baslat(veri(s, true), 0);
    const hA = [], hB = [];
    const a = await ac(tarayici, SA.port, hA), b = await ac(tarayici, SB.port, hB);
    const ta = await sayfaYazisi(a, s), tb = await sayfaYazisi(b, s);
    const alanlar = A.alanlar('Deneme', ROL_SAYFASI[s] || [s], false).join('+');
    if (ta === null){ atlanan++; console.log('  · ' + s + ': yalnız bu sayfası olan rol sayfayı göremiyor (atlandı)'); }
    else {
      const la = ta.split('\n'), lb = (tb || '').split('\n'), sa = new Set(la), sb = new Set(lb);
      const eksik = la.filter(x => !sb.has(x)), fazla = lb.filter(x => !sa.has(x));
      if (!eksik.length && !fazla.length){ ayni++; }
      else if (BEKLENEN_FARK[s]) console.log('  ~ ' + s + ' [' + alanlar + ']: beklenen fark (' + BEKLENEN_FARK[s] + ')');
      else {
        sorunlu.push(s);
        console.log('  ✗ ' + s + ' [' + alanlar + ']: süzülmüş veride ' + eksik.length + ' satır eksik, ' + fazla.length + ' satır farklı');
        eksik.slice(0, 5).forEach(x => console.log('       - ' + x.slice(0, 140)));
        fazla.slice(0, 5).forEach(x => console.log('       + ' + x.slice(0, 140)));
      }
    }
    if (hB.length > hA.length){ sorunlu.push(s + ' (hata)'); console.log('  ✗ ' + s + ': süzülmüş veride sayfa hatası: ' + hB.slice(hA.length, hA.length + 2).join(' | ')); }
    await a.ctx.close(); await b.ctx.close(); SA.sunucu.close(); SB.sunucu.close();
  }
  await tarayici.close();
  console.log('\n' + ayni + ' sayfa aynı, ' + atlanan + ' atlandı, ' + Object.keys(BEKLENEN_FARK).filter(k => sayfalar.includes(k)).length + ' beklenen fark');
  if (sorunlu.length){ console.log('BAŞARISIZ: ' + sorunlu.join(', ')); process.exit(1); }
}
main().catch(e => { console.error(e); process.exit(1); });
