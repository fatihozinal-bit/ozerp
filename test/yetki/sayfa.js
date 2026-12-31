// r502 sunucu yetkisi sayfa testi: sunucu bir role yalnız okuyabildiği alanların kayıtlarını gönderir (supabase/yetki.sql).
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
// Kendi başına rol sayfası olmayanlar: Ana Sayfa ve Takvim, Özet'i görene; Beyan rehberi, Özet ve vergi ödemesini görene açılır
const ROL_SAYFASI = { ana: ['ozet'], takvim: ['ozet'], beyan: ['ozet', 'vergiodeme'], virgo: ['ozet', 'virgo'] };
// Kendi sekmesi olmayanlar: Ortaklar hesabı (Hesap Defteri) Özet'te görünür
const GORUNEN = { virgo: 'ozet' };
// örnek veride olmayan kayıtlar (@SIP, @MUS, @STOK: örnek veride açık bir sipariş, müşterisi ve ürünü)
const EK = {
  'tanimKayitlari/x-virgo': { tur: 'virgo', tarih: '2026-12-03', hareket: 'Harcama', kategori: 'İşletme gideri', tutar: 5000, pb: '₺', odeyen: 'Fatih' },
  'tanimKayitlari/x-mesai': { tur: 'mesaiKaydi', personelId: 'p1', tarih: '2026-12-02', bas: '17:00', bit: '19:00', mola: 0, mesaiTur: 'Normal' },
  'tanimKayitlari/x-kesinti': { tur: 'maasKesintisi', personelId: 'p2', tarih: '2026-12-04', tutar: 500, ay: '2026-12' },
  'tanimKayitlari/x-avans': { tur: 'maasAvansi', personelId: 'p3', tarih: '2026-12-05', tutar: 2000, ay: '2026-12' },
  'tanimKayitlari/x-sabit': { tur: 'sabitKiymet', ad: 'Kompresör', alisTarihi: '2026-06-01', bedel: 200000, omurYil: 5, makineId: 'm1', hesap: '253' },
  'tanimKayitlari/x-teminat': { tur: 'teminat', banka: 'Banka', tutar: 100000, paraBirimi: '₺', duzenlemeTarihi: '2026-10-01', vade: '2027-10-01', durum: 'Aktif' },
  // ortakların cebinden ödenen SGK: Vergi & SGK, Beyan rehberi ve Takvim bunu "ödendi" sayar
  'tanimKayitlari/x-virgo-sgk': { tur: 'virgo', tarih: '2026-12-05', hareket: 'Harcama', kategori: 'Maaş & SGK', aciklama: 'Kasım SGK primi', tutar: 18000, paraBirimi: '₺', odeyen: 'Fatih', durum: 'Ödendi' },
  'tanimKayitlari/x-virgo-vade': { tur: 'virgo', tarih: '2026-12-06', vade: '2026-12-10', hareket: 'Harcama', kategori: 'İşletme gideri', aciklama: 'Kira', tutar: 30000, paraBirimi: '₺', odeyen: 'Fatih', durum: 'Ödenmedi' },
  'tanimKayitlari/x-fiyat': { tur: 'fiyat', cariId: '@MUS', stokId: '@STOK', fiyat: 123.45, minMiktar: 100, baslangic: '2026-11-01', bitis: '', not_: 'Özel fiyat' },
  'tanimKayitlari/x-gorusme': { tur: 'gorusme', tarih: '2026-12-04', cariId: '@MUS', gorusmeTuru: 'Telefon', kisi: 'Ali Bey', konu: 'Yeni parça fiyatı', teklifId: 'x-tek', notlar: 'Hedef fiyat 11 €',
    sonrakiAdim: 'Teklif revizyonu', sonrakiTarih: '2026-12-09', durum: 'Açık', sorumlu: 'Rol Kişi' },
  'teklifler/x-tek': { teklifNo: 'TKL-0001', revizyon: 0, durum: 'Onaylandı', musteriId: '@MUS', tarih: '2026-11-20', gecerlilik: '2026-12-20', paraBirimi: 'EUR',
    kalemler: [{ stokId: '@STOK', ad: 'Parça', miktar: 1000, birim: 'adet', birimFiyat: 11.5, tutar: 11500 }], toplam: 11500 },
  'isemirleri/x-ie': { isEmriNo: 'IE-0001', siparisId: '@SIP', musteriId: '@MUS', stokId: '@STOK', urunAdi: 'Parça', planlanan: 500, tarih: '2026-12-01', durum: 'Açık', not_: '',
    gerekliOperasyonlar: [], termin: '2026-12-20', oncelik: 'Normal', musteriMalzemesi: 'Hayır', lotNo: '', heatNo: '', planMakineId: '', planBaslangic: '' }
};
// personel kartındaki telefon ve doğum tarihi (Tanımlar › Personel, İK & İzin › yıllık izin hakkı)
const PERSONEL_EK = { telefon: '0555 000 00 01', dogumTarihi: '1970-03-01' };

function veri(sayfa, suz){
  const v = JSON.parse(JSON.stringify(ornekVeri()));
  const sipK = Object.keys(v).find(k => k.startsWith('siparisler/') && v[k].data.durum !== 'Tamamlandı'), sip = v[sipK].data;
  const yer = { '@SIP': sipK.split('/')[1], '@MUS': sip.musteriId, '@STOK': sip.kalemler[0].stokId };
  sip.teklifId = 'x-tek';
  Object.keys(EK).forEach(k => { v[k] = { data: JSON.parse(JSON.stringify(Object.assign({ olusturma: '2026-12-01T00:00:00Z' }, EK[k])), (a, b) => yer[b] || b) }; });
  Object.keys(v).filter(k => k.startsWith('personel/')).forEach(k => Object.assign(v[k].data, PERSONEL_EK));
  v['kullanicilar/u-rol'] = { data: { ad: 'Rol Kişi', rol: 'Deneme', olusturma: '2025-01-01T00:00:00Z' } };
  v['kullanicilar/u-yon'] = { data: { ad: 'Yönetici Kişi', rol: 'Yönetici', olusturma: '2025-01-01T00:00:00Z' } };
  const c = v['config/genel'].data;
  c.ozelRoller = ['Deneme']; c.rolSekmeler = { Deneme: ROL_SAYFASI[sayfa] || [sayfa] }; c.rolIzinleri = { Deneme: { ekle: true, duzenle: true, sil: false, onay: false, maliyet: false } };
  if (!suz) return v;
  const izin = A.alanlar('Deneme', ROL_SAYFASI[sayfa] || [sayfa], false);
  let plan = null;
  Object.keys(v).forEach(k => {
    const col = k.slice(0, k.lastIndexOf('/'));
    if (A.OZEL[col] && !izin.includes('para')){ // maaş, telefon, para ayarları ayrı belgede durur; kapasite planının üretim kısmı herkese gelir
      plan = plan || (col === 'config' && A.uretimPlani(v[k].data.kapasitePlan));
      A.OZEL[col].forEach(f => delete v[k].data[f]);
    }
    if (!izin.includes(A.alan(col, v[k].data))) delete v[k];
  });
  if (plan) v['config/genel'].data.kapasitePlan = plan;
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

// Sayfanın her kayıt türünden (aramada çıkan) dağınık sekiz kaydı sağdaki panelde açar; panelin yazısını döndürür
async function panelYazisi(x){
  const l = await x.p.evaluate(() => window.__ozerp.hesapla("(aramaKaynaklari().filter(function(k){ return sekmeIzinli(k.tab); }).map(function(k){ var l = (k.list || []).filter(Boolean).slice().sort(function(a, b){ return String(a.id) < String(b.id) ? -1 : 1; }), a = Math.max(1, Math.floor(l.length / 8)); return l.filter(function(r, i){ return i % a === 0; }).slice(0, 8).map(function(r){ return [k.tab, r.id]; }); }))").flat());
  const yazi = [];
  for (const [t, id] of l) yazi.push(await x.p.evaluate(([t, id]) => { window.__ozerp.hesapla('fisAc(' + JSON.stringify(t) + ', ' + JSON.stringify(id) + ')'); const e = document.getElementById('fisPanel'), y = '[panel ' + t + '/' + id + ']\n' + (e && e.classList.contains('acik') ? e.innerText : 'açılmadı'); window.__ozerp.hesapla('fisKapat(true)'); return y; }, [t, id]));
  return { yazi: yazi.map(y => { const [b, ...r] = y.split('\n'); return r.map(z => b + ' ' + z).join('\n'); }).join('\n'), n: l.length };
}

async function main(){
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
  const tum = [...new Set([...html.matchAll(/data-tab="([a-z]+)"/g)].map(m => m[1]).concat(Object.keys(GORUNEN)))];
  const sayfalar = process.argv.slice(2).length ? process.argv.slice(2) : tum;
  const tarayici = await chromium.launch();
  const sorunlu = [];
  let ayni = 0, atlanan = 0, panel = 0;
  const sira = sayfalar.slice();
  const isci = async () => { for (let s; (s = sira.shift());){
    const SA = await baslat(veri(s, false), 0), SB = await baslat(veri(s, true), 0);
    const hA = [], hB = [];
    const a = await ac(tarayici, SA.port, hA), b = await ac(tarayici, SB.port, hB);
    let ta = await sayfaYazisi(a, GORUNEN[s] || s), tb = await sayfaYazisi(b, GORUNEN[s] || s);
    if (ta !== null){ const [pa, pb] = await Promise.all([panelYazisi(a), panelYazisi(b)]); panel += pa.n; ta += '\n' + pa.yazi; tb += '\n' + pb.yazi; }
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
  } };
  await Promise.all([isci(), isci(), isci(), isci()]); // sayfalar birbirinden bağımsız: dört sayfa yan yana
  await tarayici.close();
  console.log('\n' + ayni + ' sayfa aynı, ' + atlanan + ' atlandı, ' + Object.keys(BEKLENEN_FARK).filter(k => sayfalar.includes(k)).length + ' beklenen fark; sağdaki panelde ' + panel + ' kayıt aynı');
  if (sorunlu.length){ console.log('BAŞARISIZ: ' + sorunlu.join(', ')); process.exit(1); }
}
main().catch(e => { console.error(e); process.exit(1); });
