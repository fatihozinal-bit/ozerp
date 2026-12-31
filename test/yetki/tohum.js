// Yetki testlerinin ortak verisi: örnek veri (test/ornek-veri.js) + giriş hesabı bağlı, parolalı kullanıcılar, özel roller,
// para / satış / genel tanım kayıtları, teklif, telefonlu personel, Silinenler, arşiv ve eski düzende (alanı olmayan) işlem geçmişi.
'use strict';
const crypto = require('crypto');
const { ornekVeri } = require('../ornek-veri');
const PAROLA = '1234', ozet = x => crypto.createHash('sha256').update(x).digest('hex');

// Örnek veri + yetki testine özel kayıtlar
function tohum(){
  const v = ornekVeri();
  const ek = (yol, data) => { v[yol] = { data: Object.assign({ olusturma: '2026-12-01T00:00:00.000Z' }, data) }; };
  const kul = (id, ad, rol, epostalar, ekle) => ek('kullanicilar/' + id, Object.assign({ ad, rol, epostalar, parolaTuz: 't-' + id, parolaHash: ozet('t-' + id + '|' + PAROLA) }, ekle));
  kul('u-yon', 'Yönetici Kişi', 'Yönetici', [' Yon@Ornek.test ']);
  kul('u-yon2', 'İkinci Yönetici', 'Yönetici', ['yon2@ornek.test', 'yon@ornek.test']); // iki hesabı var, biri ortak
  kul('u-pla', 'Planlamacı', 'Planlama', ['pla@ornek.test']);
  kul('u-ope', 'Operatör Kişi', 'Operatör', ['ope@ornek.test', 'tablet@ornek.test'], { favoriler: ['uretim'] });
  kul('u-ope2', 'Operatör Öteki', 'Operatör', ['tablet@ornek.test']); // atölye tableti: iki operatörün ortak hesabı
  kul('u-kal', 'Kaliteci', 'Kalite', ['kal@ornek.test']);
  kul('u-muh', 'Muhasebeci', 'Muhasebe', ['muh@ornek.test']);
  kul('u-sat', 'Satışçı', 'Satış', ['sat@ornek.test', 'ofis@ornek.test']); // ofis hesabını Satış ile Usta birlikte kullanır
  kul('u-ust', 'Usta', 'Usta', ['usta@ornek.test', 'ofis@ornek.test']);
  const c = v['config/genel'].data;
  Object.assign(c, { nakitEsik: 90000, kiraAylik: 1100, digerGiderAylik: 180, virgoOrtakPay: { A: 50, B: 50 }, kapasitePlan: { urunler: [{ id: 'k1', ad: 'Gövde', stokId: 's1', makine: 1, cevrimSn: 270, fiyat: 180, pb: '₺', degisken: 4 }], duzen: { gunduz: 9 }, giderler: [{ ad: 'Kira', tutar: 30000 }] } });
  c.ozelRoller = ['Satış', 'Usta'];
  c.rolSekmeler = { 'Satış': ['teklifler', 'siparisler'], Usta: ['uretim', 'operator'] };
  c.rolIzinleri = { 'Satış': { maliyet: false, sil: 1 }, Usta: { ekle: 1, duzenle: '', sil: 0 } };
  ek('tanimKayitlari/x-virgo', { tur: 'virgo', tarih: '2026-12-03', hareket: 'Harcama', tutar: 5000 });
  ek('tanimKayitlari/x-mesai', { tur: 'mesaiKaydi', personelId: 'p1', tarih: '2026-12-02' });
  ek('tanimKayitlari/x-kesinti', { tur: 'maasKesintisi', personelId: 'p2', tutar: 500 });
  ek('tanimKayitlari/x-bordro', { tur: 'bordro', ay: '2026-11' });
  ek('tanimKayitlari/x-fiyat', { tur: 'fiyat', stokId: 's1', fiyat: 12 });
  ek('tanimKayitlari/x-olcu', { tur: 'olcuAleti', ad: 'Kumpas' });
  ek('tanimKayitlari/x-gorusme', { tur: 'gorusme', cariId: 'c1', konu: 'Hedef fiyat 11 €' });
  ek('teklifler/t1', { teklifNo: 'TKL-0001', musteriId: 'c1', kalemler: [{ ad: 'Parça', miktar: 100, birimFiyat: 11.5, tutar: 1150 }] });
  Object.assign(v['personel/p1'].data, { telefon: '0555 000 00 01', dogumTarihi: '1990-05-01' });
  ek('personel/p-eski', { ad: 'Eski Kayıt', rol: 'Operatör', maasAylik: 900, brutMaliyet: 1300 }); // r131 öncesi € maaş
  ek('silinenler/sl-per', { koleksiyon: 'personel', kayitId: 'p9', kayit: { ad: 'Eski', netMaasTL: 30000 } });
  ek('silinenler/sl-ure', { koleksiyon: 'uretim', kayitId: 'u9', kayit: { adet: 3 } });
  ek('silinenler/sl-vir', { koleksiyon: 'tanimKayitlari', kayitId: 'v9', kayit: { tur: 'virgo', tutar: 1 } });
  ek('silinenler/sl-fiy', { koleksiyon: 'tanimKayitlari', kayitId: 'f9', kayit: { tur: 'fiyat', fiyat: 4 } });
  ek('arsiv/uretim-2025-11-1', { koleksiyon: 'uretim', ay: '2025-11', kayitlar: [] });
  ek('arsiv/tanimKayitlari-2025-11-1', { koleksiyon: 'tanimKayitlari', ay: '2025-11', kayitlar: [{ tur: 'virgo', tutar: 1 }] });
  ek('maliyethesaplari/mh1', { stokId: 's1', toplam: 99 });
  // eski düzende işlem geçmişi: her şey aynı aylık belgede
  const satirlar = {
    g1: { koleksiyon: 'personel', kayitId: 'p1', islem: 'Güncelleme', ayrinti: 'netMaasTL: 40000 → 42000', olusturma: '2026-12-01T10:00:00Z' },
    g2: { koleksiyon: 'personel', kayitId: 'p1', islem: 'Güncelleme', ayrinti: 'vardiya: 1. Vardiya → 2. Vardiya', olusturma: '2026-12-01T10:01:00Z' },
    g3: { koleksiyon: 'tanimKayitlari', kayitId: 'x-virgo', islem: 'Ekleme', ayrinti: 'tarih: 2026-12-03', olusturma: '2026-12-01T10:02:00Z' },
    g4: { koleksiyon: 'tanimKayitlari', kayitId: 'silinmis', islem: 'Silme', ayrinti: 'tur: fiyat · fiyat: 3', olusturma: '2026-12-01T10:03:00Z' },
    g5: { koleksiyon: 'tanimKayitlari', kayitId: 'bilinmiyor', islem: 'Silme', ayrinti: 'tutar: 5', olusturma: '2026-12-01T10:04:00Z' },
    g6: { koleksiyon: 'faturalar', kayitId: 'f1', islem: 'Ekleme', olusturma: '2026-12-01T10:05:00Z' },
    g7: { koleksiyon: 'uretim', kayitId: 'u1', islem: 'Ekleme', olusturma: '2026-12-01T10:06:00Z' },
    g8: { koleksiyon: 'giderler', kayitId: 'g1', islem: 'Ekleme', olusturma: '2026-12-01T10:07:00Z' },
    g9: { koleksiyon: 'config', kayitId: 'genel', islem: 'Güncelleme', olusturma: '2026-12-01T10:08:00Z' },
    g10: { koleksiyon: 'tanimKayitlari', kayitId: 'v9', islem: 'Silme', olusturma: '2026-12-01T10:09:00Z' },
    g11: { koleksiyon: 'personel', kayitId: 'p1', islem: 'Güncelleme', ayrinti: 'telefon: 0555 → 0532', olusturma: '2026-12-01T10:10:00Z' },
    g12: { koleksiyon: 'teklifler', kayitId: 't1', islem: 'Ekleme', olusturma: '2026-12-01T10:11:00Z' },
    g14: { koleksiyon: 'config', kayitId: 'genel', islem: 'Güncelleme', alanlar: { nakitEsik: { eski: '1', yeni: '90000' } }, ayrinti: 'nakitEsik: 1 → 90000', olusturma: '2026-12-01T10:13:00Z' },
    g13: { koleksiyon: 'tanimKayitlari', kayitId: 'x-gorusme', islem: 'Ekleme', olusturma: '2026-12-01T10:12:00Z' }
  };
  v['islemGecmisi/2026-12-p1'] = { data: { ay: '2026-12', parca: 1, olusturma: '2026-12-01T00:00:00.001Z', kayitlar: satirlar } };
  const kasim = {};
  for (let i = 0; i < 460; i++) kasim['n' + String(i).padStart(3, '0')] = { koleksiyon: 'uretim', kayitId: 'u' + i, islem: 'Ekleme', olusturma: '2026-11-02T08:' + String(i % 60).padStart(2, '0') + ':00Z' };
  v['islemGecmisi/2026-11-p1'] = { data: { ay: '2026-11', parca: 1, olusturma: '2026-11-01T00:00:00.001Z', kayitlar: kasim } };
  // kurulumdan önce yeni program "alan: null" yazmış olabilir: bu da eski düzen sayılır
  v['islemGecmisi/2026-10-p1'] = { data: { ay: '2026-10', alan: null, parca: 1, olusturma: '2026-10-01T00:00:00.001Z', kayitlar: {
    e1: { koleksiyon: 'giderler', kayitId: 'g2', islem: 'Ekleme', olusturma: '2026-10-05T08:00:00Z' } } } };
  return v;
}

const KULLANICILAR = { yon: 'yon@ornek.test', pla: 'pla@ornek.test', ope: 'ope@ornek.test', kal: 'kal@ornek.test', muh: 'muh@ornek.test', sat: 'sat@ornek.test', usta: 'usta@ornek.test', tablet: 'tablet@ornek.test', ofis: 'ofis@ornek.test', yon2: 'yon2@ornek.test', yabanci: 'kimse@ornek.test' };

module.exports = { tohum, KULLANICILAR, PAROLA };
