// supabase/yetki.sql'deki sınıflandırmanın JavaScript eşi. Testler ikisini karşılaştırır (sql.js), sayfa testi bununla süzer (sayfa.js).
//   alan(col, data)          belge hangi alanda: genel | satis | para | yonetici
//   rolAlanlari(rol, config) rol hangi alanları okur (programdaki ROL_SEKMELER / ROL_IZIN_VARSAYILAN ve config/genel'den)
'use strict';
const fs = require('fs');
const path = require('path');

const PARA_COL = ['odemeler','giderler','cekSenet','muhasebeFisleri','muhDonemler','kurFarklari','alisFaturalari','personelOzel','configOzel','maliyethesaplari'];
const SATIS_COL = ['faturalar','tahsilatlar','satisIadeleri','teklifler'];
const SATIS_TUR = ['fiyat','gorusme'];
const PARA_TUR = ['hesap','kredi','teminat','vergiOdeme','supheliAlacak','sabitKiymet','virman','muhHesap','bordro','maasKesintisi','maasAvansi','mesaiKaydi','aylikMesai','virgo'];
// kaydın yalnız para alanını okuyanların gördüğü bilgileri (<koleksiyon>Ozel/<id> belgesinde durur); index.html: OZEL_ALANLAR
const OZEL = { personel: ['netMaasTL','isverenMaliyetTL','maasAylik','brutMaliyet','telefon','dogumTarihi'],
  config: ['kapasitePlan','kiraAylik','digerGiderAylik','nakitEsik','giderButce','virgoKisiler','virgoOrtakPay','virgoOrtakKur','virgoOrtakPb'] };
const OZEL_ALAN = OZEL.personel;
// kapasite planının herkese açık üretim kısmı (sunucuda config/genel içinde kapasiteUretim)
function uretimPlani(p){ return p && typeof p === 'object' ? { duzen: p.duzen || {}, urunler: (p.urunler || []).map(u => { const x = Object.assign({}, u); delete x.degisken; return x; }) } : undefined; }
// bu sayfalardan biri olan (ya da "maliyet" işaretli) rol para alanını okur
const PARA_SAYFA = ['kasabanka','ceksenet','giderler','bordro','muhfis','hesapplani','defterler','mizan','malitablolar','beyan','kdvbeyan','vergiodeme','kurfarki','amortisman','donemsonu','edefter',
  'carihesap','cariekstre','alisfatura','puantaj','maliyethesap','kapasiteplan','finansrapor','virgo','tanimlar','kardurumu'];
// yalnız bu sayfaları olan rol satış faturalarını okumaz
const URETIM_SAYFA = ['operator','uretim','kayitlar','isemirleri','duruslar','vardiyadevir','kalitekontrol','bakim','dokumanlar','ncr','olcualetleri','lotlar','stok','urunteknik','stokhareket',
  'uretimplani','kapasitedoluluk','musterimali','isg','projeler','gidenfason','satinalmatalep','cam','cnc'];

function alan(col, d){
  d = d || {};
  if (PARA_COL.includes(col)) return 'para';
  if (SATIS_COL.includes(col)) return 'satis';
  if (OZEL[col]) return OZEL[col].some(k => k in d) ? 'para' : 'genel';
  if (col === 'tanimKayitlari') return PARA_TUR.includes(d.tur) ? 'para' : SATIS_TUR.includes(d.tur) ? 'satis' : 'genel';
  if (col === 'silinenler') return alan(d.koleksiyon, d.kayit || {});
  if (col === 'arsiv') return d.koleksiyon === 'tanimKayitlari' ? 'yonetici' : alan(d.koleksiyon, {});
  if (col === 'islemGecmisi') return ['genel','satis','para'].includes(d.alan) ? d.alan : 'yonetici';
  return 'genel';
}

function alanlar(rol, sayfalar, maliyet){
  if (rol === 'Yönetici') return ['genel','satis','para','yonetici'];
  const l = ['genel'];
  const para = !!maliyet || sayfalar.some(s => PARA_SAYFA.includes(s));
  if (para || sayfalar.some(s => !URETIM_SAYFA.includes(s))) l.push('satis');
  if (para) l.push('para');
  return l;
}

// index.html'deki sabitler (ROLLER, ROL_SEKMELER, ROL_IZIN_VARSAYILAN)
let _sabit = null;
function programSabitleri(){
  if (_sabit) return _sabit;
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
  const al = (ad) => {
    const i = src.indexOf('var ' + ad + ' = '); if (i < 0) throw new Error('index.html: ' + ad + ' bulunamadı');
    let j = src.indexOf('=', i) + 1, d = 0, k = j;
    for (; k < src.length; k++){ const c = src[k]; if (c === '{' || c === '['){ d++; } else if (c === '}' || c === ']'){ d--; if (d === 0){ k++; break; } } }
    return Function('return (' + src.slice(j, k) + ')')();
  };
  _sabit = { ROLLER: al('ROLLER'), ROL_SEKMELER: al('ROL_SEKMELER'), ROL_IZIN_VARSAYILAN: al('ROL_IZIN_VARSAYILAN'), OZEL_ALANLAR: src.includes('var OZEL_ALANLAR = ') ? al('OZEL_ALANLAR') : null };
  return _sabit;
}
// Programdaki rolSekmeler(r) ve rolIzinleri(r) ile aynı
function rolSayfalari(rol, config){ const o = (config || {}).rolSekmeler; return o && Array.isArray(o[rol]) ? o[rol] : (programSabitleri().ROL_SEKMELER[rol] || []); }
function rolIzinleri(rol, config){
  if (rol === 'Yönetici') return { ekle: true, duzenle: true, sil: true, onay: true, maliyet: true };
  const c = ((config || {}).rolIzinleri) || {};
  return Object.assign({ ekle: true, duzenle: true, sil: false, onay: false, maliyet: false }, programSabitleri().ROL_IZIN_VARSAYILAN[rol] || {}, c[rol] || {});
}
function rolAlanlari(rol, config){ return alanlar(rol, rolSayfalari(rol, config), rolIzinleri(rol, config).maliyet); }

module.exports = { uretimPlani, alan, alanlar, rolAlanlari, rolSayfalari, rolIzinleri, programSabitleri, PARA_COL, SATIS_COL, SATIS_TUR, PARA_TUR, OZEL, OZEL_ALAN, PARA_SAYFA, URETIM_SAYFA };
