// Sunucu yetkisi testi: supabase/yetki.sql boş bir PostgreSQL'de (Supabase taklidiyle) kurulur, örnek veriyle
// her rolün neyi okuyup neyi yazabildiği denenir ve sonuç test/yetki/alan.js'deki JavaScript eşiyle karşılaştırılır.
//   PGHOST=… PGPORT=… PGUSER=postgres node test/yetki/sql.js
// Bağlanılan sunucuda ozerp_yetki_test veritabanı silinip yeniden açılır (gerçek veriye dokunmaz).
'use strict';
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const A = require('./alan');
const { tohum, KULLANICILAR } = require('./tohum');

const KOK = path.join(__dirname, '..', '..');
const KURULUM = fs.readFileSync(path.join(KOK, 'supabase', 'yetki.sql'), 'utf8');
const GERI_AL = fs.readFileSync(path.join(KOK, 'supabase', 'yetki-geri-al.sql'), 'utf8');
const TAKLIT = fs.readFileSync(path.join(__dirname, 'supabase-taklit.sql'), 'utf8');
const VT = 'ozerp_yetki_test';

const hatalar = [];
let say = 0;
function dogrula(kosul, mesaj){ say++; if (!kosul){ hatalar.push(mesaj); console.log('  ✗ ' + mesaj); } }


async function main(){
  const ana = new Client({ database: process.env.PGDATABASE || 'postgres' });
  await ana.connect();
  await ana.query('drop database if exists ' + VT + ' with (force)');
  await ana.query('create database ' + VT);
  await ana.end();
  const db = new Client({ database: VT });
  await db.connect();
  await db.query(TAKLIT);
  const veri = tohum();
  const satirlar = Object.keys(veri).map(k => [k.slice(0, k.lastIndexOf('/')), k.slice(k.lastIndexOf('/') + 1), veri[k].data]);
  for (let i = 0; i < satirlar.length; i += 500){
    const p = satirlar.slice(i, i + 500), d = [];
    await db.query('insert into public.docs (col, id, data) values ' + p.map((_, j) => '($' + (j * 3 + 1) + ',$' + (j * 3 + 2) + ',$' + (j * 3 + 3) + ')').join(','), p.reduce((a, s) => a.concat([s[0], s[1], JSON.stringify(s[2])]), d));
  }
  const toplamBelge = (await db.query('select count(*)::int n from docs')).rows[0].n;

  // Oturum: authenticated rolü ve JWT'deki e-posta (PostgREST'in yaptığı gibi)
  async function olarak(kim, fn, { geriAl = false } = {}){
    const eposta = KULLANICILAR[kim] || kim;
    await db.query('begin');
    try {
      if (kim === 'servis') await db.query("set local role service_role; select set_config('request.jwt.claims', '{\"role\":\"service_role\"}', true)");
      else { await db.query('set local role authenticated'); await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: 'authenticated', email: eposta, sub: 'x-' + kim })]); }
      const r = await fn(db);
      await db.query(geriAl ? 'rollback' : 'commit');
      return r;
    } catch (e){ await db.query('rollback'); throw e; }
  }
  async function reddedilir(kim, sql, params, mesaj){
    try { await olarak(kim, c => c.query(sql, params)); dogrula(false, mesaj + ' (reddedilmedi)'); }
    catch (e){ dogrula(/42501|row-level security|yalnız yönetici|yetkiniz yok|policy/.test((e.code || '') + ' ' + e.message), mesaj + ' (beklenmeyen hata: ' + e.message + ')'); }
  }
  async function gecer(kim, sql, params, mesaj){
    try { return await olarak(kim, c => c.query(sql, params)); } catch (e){ dogrula(false, mesaj + ': ' + e.message); return null; }
  }
  const tek = async (sql, p) => (await db.query(sql, p)).rows[0];

  console.log('1. Ön koşul: yöneticinin e-postası yoksa kurulum durur');
  await db.query("update docs set data = data - 'eposta' where col = 'kullanicilar' and id = 'u-yon'");
  let durdu = false;
  try { await db.query(KURULUM); } catch (e){ durdu = /e-postasını/.test(e.message); await db.query('rollback').catch(() => {}); }
  dogrula(durdu, 'e-posta yokken kurulum durmalı');
  dogrula((await tek("select count(*)::int n from pg_policies where tablename = 'docs' and policyname like 'ozerp_%'")).n === 0, 'durduğunda hiçbir kural kurulmamalı');
  await db.query("update docs set data = data || '{\"eposta\":\" Yon@Ornek.test \"}' where col = 'kullanicilar' and id = 'u-yon'");

  console.log('2. Kurulum (iki kez: ikincisi bir şey değiştirmemeli)');
  await db.query(KURULUM);
  const ilk = (await db.query("select col, id, data from docs order by col, id")).rows;
  await db.query(KURULUM);
  const ikinci = (await db.query("select col, id, data from docs order by col, id")).rows;
  dogrula(JSON.stringify(ilk) === JSON.stringify(ikinci), 'ikinci kurulum veriyi değiştirmemeli');

  console.log('3. Veri taşıma');
  dogrula((await tek("select count(*)::int n from docs where col = 'personel' and data ?| array['netMaasTL','isverenMaliyetTL']")).n === 0, 'personel kaydında maaş kalmamalı');
  const p1 = await tek("select data from docs where col = 'personelUcret' and id = 'p1'");
  dogrula(!!p1 && p1.data.netMaasTL === veri['personel/p1'].data.netMaasTL, 'maaş personelUcret/p1\'e taşınmalı');
  dogrula((await tek("select count(*)::int n from docs where col = 'kullanicilar' and data ?| array['parolaHash','parolaTuz','pin']")).n === 0, 'parola izleri silinmeli');
  dogrula((await tek("select data->>'eposta' e from docs where col = 'kullanicilar' and id = 'u-yon'")).e === 'yon@ornek.test', 'e-posta küçük harfe ve boşluksuz');
  const gecmis = (await db.query("select id, data from docs where col = 'islemGecmisi' order by id")).rows;
  dogrula(gecmis.every(g => ['genel', 'satis', 'para'].includes(g.data.alan)), 'her geçmiş belgesinin alanı olmalı: ' + gecmis.map(g => g.id + ':' + g.data.alan).join(' '));
  const satirAlani = {}; let satirSayisi = 0;
  gecmis.forEach(g => Object.keys(g.data.kayitlar).forEach(k => { satirAlani[k] = g.data.alan; satirSayisi++; }));
  dogrula(satirSayisi === 471, 'geçmiş satır sayısı korunmalı (471): ' + satirSayisi);
  const bek = { g1: 'para', g2: 'genel', g3: 'para', g4: 'genel', g5: 'para', g6: 'satis', g7: 'genel', g8: 'para', g9: 'genel', g10: 'para' };
  Object.keys(bek).forEach(k => dogrula(satirAlani[k] === bek[k], 'geçmiş ' + k + ' → ' + bek[k] + ' (bulunan ' + satirAlani[k] + ')'));
  dogrula(gecmis.filter(g => g.data.ay === '2026-11').map(g => Object.keys(g.data.kayitlar).length).join('+') === '450+10', 'kasım geçmişi 450+10 parçaya bölünmeli');
  dogrula(satirAlani.e1 === 'para', 'alan: null olan eski geçmiş de bölünmeli (e1 → para)');
  dogrula((await tek("select count(*)::int n from docs")).n === toplamBelge + 9 - 3 + 6, 'belge sayısı: +9 personelUcret, −3 eski geçmiş, +6 yeni geçmiş (aralık: genel, satış, para; kasım: 2 parça; ekim: para)');

  console.log('4. SQL ile JavaScript eşi aynı sınıflandırıyor');
  const tum = (await db.query('select col, id, data, public.ozerp_alan(col, data) alan from docs')).rows;
  const farkli = tum.filter(r => A.alan(r.col, r.data) !== r.alan);
  dogrula(!farkli.length, 'ozerp_alan ≠ alan.js: ' + farkli.slice(0, 5).map(r => r.col + '/' + r.id + ' sql=' + r.alan + ' js=' + A.alan(r.col, r.data)).join(', '));
  const S = A.programSabitleri();
  for (const r of S.ROLLER.filter(x => x !== 'Yönetici')){
    const s = await tek('select public.ozerp_varsayilan_sayfalar($1) s, public.ozerp_varsayilan_izin($1) i', [r]);
    dogrula(JSON.stringify(s.s) === JSON.stringify(S.ROL_SEKMELER[r] || []), r + ': SQL varsayılan sayfaları programdakiyle aynı olmalı');
    const jsIzin = A.rolIzinleri(r, {});
    dogrula(Object.keys(jsIzin).every(k => s.i[k] === jsIzin[k]), r + ': SQL varsayılan izinleri programdakiyle aynı olmalı');
  }
  const cfg = (await tek("select data from docs where col = 'config' and id = 'genel'")).data;

  console.log('5. Okuma: her rol yalnız kendi alanlarını görür');
  const roller = { yon: 'Yönetici', pla: 'Planlama', ope: 'Operatör', kal: 'Kalite', muh: 'Muhasebe', sat: 'Satış', usta: 'Usta' };
  for (const kim of Object.keys(roller)){
    const gorunen = await olarak(kim, c => c.query('select col, id from docs')).then(r => new Set(r.rows.map(x => x.col + '/' + x.id)));
    const izin = A.rolAlanlari(roller[kim], cfg);
    const beklenen = new Set(tum.filter(r => izin.includes(A.alan(r.col, r.data))).map(r => r.col + '/' + r.id));
    const eksik = [...beklenen].filter(x => !gorunen.has(x)), fazla = [...gorunen].filter(x => !beklenen.has(x));
    dogrula(!eksik.length && !fazla.length, roller[kim] + ' [' + izin.join('+') + ']: eksik ' + eksik.slice(0, 3).join(',') + ' fazla ' + fazla.slice(0, 3).join(','));
    console.log('   ' + roller[kim].padEnd(9) + ' ' + izin.join('+').padEnd(26) + gorunen.size + ' / ' + tum.length + ' belge');
  }
  const ben = await olarak('ope', c => c.query('select public.ozerp_ben() b')).then(r => r.rows[0].b);
  dogrula(ben && ben.id === 'u-ope' && ben.rol === 'Operatör', 'ozerp_ben operatörü tanımalı');
  dogrula(await olarak('yon', c => c.query('select public.ozerp_ben() b')).then(r => r.rows[0].b.id === 'u-yon'), 'ozerp_ben büyük harfli e-postayı tanımalı');
  dogrula(await olarak('yabanci', c => c.query('select public.ozerp_ben() b')).then(r => r.rows[0].b === null), 'tanımsız e-posta: ozerp_ben null');
  dogrula(await olarak('yabanci', c => c.query('select count(*)::int n from docs')).then(r => r.rows[0].n === 0), 'tanımsız e-posta hiçbir belgeyi görmemeli');
  const usta = await olarak('usta', c => c.query('select public.ozerp_ben() b')).then(r => r.rows[0].b);
  dogrula(usta.izin.ekle === true && usta.izin.duzenle === false && usta.izin.sil === false, 'izinler JavaScript gibi doğru/yanlış sayılmalı (1, "", 0)');

  console.log('6. Yazma');
  await gecer('ope', "insert into docs values ('uretim', 'yeni1', '{\"adet\":5}')", [], 'operatör üretim kaydı ekler');
  await reddedilir('ope', "insert into docs values ('giderler', 'yeni1', '{\"tutar\":5}')", [], 'operatör gider ekleyemez');
  await reddedilir('ope', "insert into docs values ('faturalar', 'yeni1', '{}')", [], 'operatör fatura ekleyemez');
  const silinen = await gecer('ope', "delete from docs where col = 'uretim' and id = 'yeni1' returning id", [], 'operatör silme sorgusu');
  dogrula(silinen && silinen.rowCount === 0, 'operatör (silme yetkisi yok) kayıt silememeli');
  await gecer('pla', "delete from docs where col = 'uretim' and id = 'yeni1'", [], 'planlama (silme yetkisi var) siler');
  dogrula((await tek("select count(*)::int n from docs where col = 'uretim' and id = 'yeni1'")).n === 0, 'planlama silebilmeli');
  await gecer('ope', "select public.doc_merge('kullanicilar', 'u-ope', '{\"favoriler\":[\"uretim\",\"kayitlar\"]}')", [], 'kendi favorilerini değiştirir');
  await reddedilir('ope', "select public.doc_merge('kullanicilar', 'u-ope', '{\"rol\":\"Yönetici\"}')", [], 'kendi rolünü yükseltemez');
  await reddedilir('ope', "select public.doc_merge('kullanicilar', 'u-ope', '{\"eposta\":\"baska@ornek.test\"}')", [], 'kendi e-postasını değiştiremez');
  await reddedilir('ope', "select public.doc_merge('kullanicilar', 'u-kal', '{\"ad\":\"x\"}')", [], 'başkasının kaydını değiştiremez');
  await reddedilir('ope', "insert into docs values ('kullanicilar', 'u-yeni', '{\"ad\":\"x\",\"rol\":\"Yönetici\",\"eposta\":\"x@ornek.test\"}')", [], 'kullanıcı ekleyemez');
  await gecer('ope', "select public.doc_merge('config', 'genel', '{\"isEmriSayac\":7}')", [], 'sayaç gibi ayarı değiştirir');
  await reddedilir('ope', "select public.doc_merge('config', 'genel', '{\"rolIzinleri\":{}}')", [], 'rol yetkilerini değiştiremez');
  await reddedilir('pla', "select public.doc_merge('config', 'genel', '{\"iskontoOnayLimiti\":99}')", [], 'planlama onay limitini değiştiremez');
  await reddedilir('ope', "select public.doc_merge('giderler', (select id from docs where col='giderler' limit 1), '{\"tutar\":1}')", [], 'göremediği belgeyi değiştiremez');
  await reddedilir('ope', "select public.doc_merge('uretim', 'yok-boyle-bir-kayit', '{\"adet\":1}')", [], 'olmayan belge: hata (sessiz geçmez)');
  await reddedilir('ope', "insert into docs values ('islemGecmisi', 'sahte', '{\"alan\":\"genel\",\"kayitlar\":{}}')", [], 'işlem geçmişine doğrudan yazamaz');
  // maaş: yetkisiz yazan maaşı değiştiremez, yetkili yazınca ayrı belgeye gider
  await gecer('ope', "insert into docs values ('personel', 'p1', '{\"ad\":\"Operatör 1\",\"netMaasTL\":1}') on conflict (col, id) do update set data = excluded.data", [], 'operatör personel kaydını (görünen alanlarıyla) yazar');
  dogrula((await tek("select data->>'netMaasTL' m from docs where col = 'personelUcret' and id = 'p1'")).m === String(veri['personel/p1'].data.netMaasTL), 'operatörün yazdığı maaş yok sayılmalı');
  dogrula((await tek("select data from docs where col = 'personel' and id = 'p1'")).data.netMaasTL === undefined, 'personel kaydına maaş yazılmamalı');
  await gecer('muh', "select public.doc_merge('personel', 'p1', '{\"netMaasTL\":50000}')", [], 'muhasebe maaşı değiştirir');
  dogrula((await tek("select data->>'netMaasTL' m from docs where col = 'personelUcret' and id = 'p1'")).m === '50000', 'yetkili maaş değişikliği personelUcret\'e yazılmalı');
  dogrula((await tek("select data from docs where col = 'personel' and id = 'p1'")).data.netMaasTL === undefined, 'yetkili yazınca da personel kaydında maaş kalmamalı');
  // geçmiş
  const eid = await olarak('ope', c => c.query("select public.ozerp_gecmis_ekle($1, $2) e", [{ koleksiyon: 'uretim', kayitId: 'u1', islem: 'Güncelleme', kullanici: 'sahte ad', ayrinti: 'adet: 1 → 2' }, { adet: 2 }])).then(r => r.rows[0].e);
  const gs = await tek("select id, data->>'alan' alan, data->'kayitlar'->$1 s from docs where col = 'islemGecmisi' and data->'kayitlar' ? $1", [eid]);
  dogrula(gs && gs.alan === 'genel' && gs.s.kullanici === 'Operatör Kişi', 'geçmiş satırı genel belgeye, kullanıcı adı oturumdan: ' + JSON.stringify(gs));
  const eid2 = await olarak('muh', c => c.query("select public.ozerp_gecmis_ekle($1, $2) e", [{ koleksiyon: 'tanimKayitlari', kayitId: 'x-bordro', islem: 'Güncelleme' }, { tur: 'bordro' }])).then(r => r.rows[0].e);
  dogrula((await tek("select data->>'alan' a from docs where col = 'islemGecmisi' and data->'kayitlar' ? $1", [eid2])).a === 'para', 'bordro geçmişi para belgesine');
  dogrula(await olarak('ope', c => c.query("select count(*)::int n from docs where col = 'islemGecmisi' and data->'kayitlar' ? $1", [eid2])).then(r => r.rows[0].n === 0), 'operatör bordro geçmişini görmemeli');
  // ayar değişiklikleri: kişinin son satırı yerine yazılır; başkasının satırı değişmez
  const ayar = (kim, ayrinti, yerine) => olarak(kim, c => c.query("select public.ozerp_gecmis_ekle($1, $2, $3) e", [{ koleksiyon: 'config', kayitId: 'genel', islem: 'Güncelleme', ayrinti }, {}, yerine || null])).then(r => r.rows[0].e);
  const a1 = await ayar('ope', 'isEmriSayac: 6 → 7');
  const a2 = await ayar('ope', 'isEmriSayac: 6 → 8', a1);
  const a1s = await tek("select data->'kayitlar'->$1 s from docs where col = 'islemGecmisi' and data->'kayitlar' ? $1", [a1]);
  dogrula(a2 === a1 && a1s && a1s.s.ayrinti === 'isEmriSayac: 6 → 8', 'aynı kişinin ayar satırı birleşmeli');
  const a3 = await ayar('kal', 'tema: x', a1);
  dogrula(a3 !== a1 && (await tek("select data->'kayitlar'->$1->>'ayrinti' a from docs where col = 'islemGecmisi' and data->'kayitlar' ? $1", [a1])).a === 'isEmriSayac: 6 → 8', 'başkasının satırı değişmemeli, yeni satır eklenmeli');
  await db.query("update docs set data = jsonb_set(data, array['kayitlar', $1, 'olusturma'], '\"2026-01-01T00:00:00.000Z\"') where col = 'islemGecmisi' and data->'kayitlar' ? $1", [a1]);
  dogrula(await ayar('ope', 'isEmriSayac: 8 → 9', a1) !== a1, 'eski satır (10 dakikadan önce) birleşmemeli');
  // yönetici
  await gecer('yon', "select public.doc_merge('kullanicilar', 'u-kal', '{\"rol\":\"Planlama\"}')", [], 'yönetici rol değiştirir');
  await gecer('yon', "insert into docs values ('kullanicilar', 'u-yeni', '{\"ad\":\"Yeni\",\"rol\":\"Operatör\",\"eposta\":\"YENI@ornek.test\",\"parolaHash\":\"z\"}')", [], 'yönetici kullanıcı ekler');
  const yeni = (await tek("select data from docs where col = 'kullanicilar' and id = 'u-yeni'")).data;
  dogrula(yeni.eposta === 'yeni@ornek.test' && !('parolaHash' in yeni), 'yeni kullanıcının e-postası küçük harf, parola izi yok');
  try { await olarak('yon', c => c.query("select public.doc_merge('kullanicilar', 'u-kal', '{\"eposta\":\"ope@ornek.test\"}')")); dogrula(false, 'aynı e-posta iki kullanıcıda olamaz'); }
  catch (e){ dogrula(e.code === '23505', 'aynı e-posta: tekillik hatası (' + e.message + ')'); }
  await reddedilir('yon', "select public.doc_merge('kullanicilar', 'u-yon', '{\"rol\":\"Planlama\"}')", [], 'son e-postalı yönetici rolünü bırakamaz');
  await reddedilir('yon', "delete from docs where col = 'kullanicilar' and id = 'u-yon'", [], 'son e-postalı yönetici silinemez');
  // servis (gece yedeği / geri yükleme): her şeyi görür, maaş yine ayrılır
  dogrula(await olarak('servis', c => c.query('select count(*)::int n from docs')).then(r => r.rows[0].n > 1000), 'service_role her şeyi görmeli');
  await olarak('servis', c => c.query("insert into docs values ('personel', 'p2', '{\"ad\":\"Operatör 2\",\"netMaasTL\":41000}') on conflict (col, id) do update set data = excluded.data"));
  dogrula((await tek("select data->>'netMaasTL' m from docs where col = 'personelUcret' and id = 'p2'")).m === '41000', 'geri yüklemede maaş yine personelUcret\'e');
  await gecer('yon', "delete from docs where col = 'personel' and id = 'p2'", [], 'yönetici personel siler');
  dogrula((await tek("select count(*)::int n from docs where col = 'personelUcret' and id = 'p2'")).n === 0, 'maaşı gören personeli silince maaş belgesi de silinmeli');
  await olarak('servis', c => c.query("insert into docs values ('personel', 'p-sil', '{\"ad\":\"Silinecek\",\"netMaasTL\":30000}')"));
  await gecer('sat', "delete from docs where col = 'personel' and id = 'p-sil'", [], 'silme yetkili Satış personel siler');
  dogrula((await tek("select count(*)::int n from docs where col = 'personel' and id = 'p-sil'")).n === 0, 'Satış personeli silebilmeli');
  dogrula((await tek("select data->>'netMaasTL' m from docs where col = 'personelUcret' and id = 'p-sil'")).m === '30000', 'maaşı görmeyen silince maaş belgesi durmalı (geri yüklenince bağlanır)');

  console.log('7. Geri alma');
  await db.query(GERI_AL);
  dogrula((await tek("select count(*)::int n from docs where col = 'personelUcret'")).n === 0, 'geri almada personelUcret kalmamalı');
  dogrula((await tek("select data->>'netMaasTL' m from docs where col = 'personel' and id = 'p1'")).m === '50000', 'geri almada maaş personel kaydına dönmeli');
  dogrula(await olarak('yabanci', c => c.query('select count(*)::int n from docs')).then(r => r.rows[0].n > 1000), 'geri alınınca giriş yapan herkes yine her şeyi görür');
  await gecer('ope', "select public.doc_merge('uretim', (select id from docs where col='uretim' limit 1), '{\"not_\":\"x\"}')", [], 'geri alınınca doc_merge çalışır');
  await db.query(KURULUM);
  dogrula((await tek("select count(*)::int n from docs where col = 'personel' and data ? 'netMaasTL'")).n === 0, 'geri alıp yeniden kurunca maaşlar yine ayrılır');

  await db.end();
  console.log('\n' + (say - hatalar.length) + ' / ' + say + ' denetim geçti');
  if (hatalar.length){ console.log('BAŞARISIZ:\n - ' + hatalar.join('\n - ')); process.exit(1); }
}
main().catch(e => { console.error(e); process.exit(1); });
