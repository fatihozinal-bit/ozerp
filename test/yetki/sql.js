// r502 sunucu yetkisi testi: supabase/yetki.sql boş bir PostgreSQL'de (Supabase taklidiyle) kurulur, örnek veriyle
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
  await db.query("insert into auth.users (email, last_sign_in_at) select x, now() - interval '2 days' from unnest($1::text[]) x", [Object.values(KULLANICILAR).filter(x => !/^kimse/.test(x))]);
  const toplamBelge = (await db.query('select count(*)::int n from docs')).rows[0].n;

  // Oturum: authenticated rolü ve JWT'deki e-posta (PostgREST'in yaptığı gibi)
  async function olarak(kim, fn, { geriAl = false, surum = 'ozerp/502' } = {}){
    const eposta = KULLANICILAR[kim] || kim;
    await db.query('begin');
    try {
      if (kim === 'servis') await db.query("set local role service_role; select set_config('request.jwt.claims', '{\"role\":\"service_role\"}', true)");
      else { await db.query('set local role authenticated'); await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: 'authenticated', email: eposta, sub: 'x-' + kim })]); }
      if (surum) await db.query("select set_config('request.headers', $1, true)", [JSON.stringify({ 'x-client-info': surum })]);
      const r = await fn(db);
      await db.query(geriAl ? 'rollback' : 'commit');
      return r;
    } catch (e){ await db.query('rollback'); throw e; }
  }
  async function reddedilir(kim, sql, params, mesaj, ayar){
    try { await olarak(kim, c => c.query(sql, params), ayar); dogrula(false, mesaj + ' (reddedilmedi)'); }
    catch (e){ dogrula(/42501|row-level security|yalnız yönetici|yetkiniz yok|policy|permission denied/.test((e.code || '') + ' ' + e.message), mesaj + ' (beklenmeyen hata: ' + e.message + ')'); }
  }
  async function gecer(kim, sql, params, mesaj, ayar){
    try { return await olarak(kim, c => c.query(sql, params), ayar); } catch (e){ dogrula(false, mesaj + ': ' + e.message); return null; }
  }
  const tek = async (sql, p) => (await db.query(sql, p)).rows[0];

  const hepsi = () => db.query("select col, id, data from docs order by col, id").then(r => JSON.stringify(r.rows));
  const kurallar = () => db.query("select policyname, permissive, roles::text, cmd, qual, with_check from pg_policies where tablename = 'docs' order by 1").then(r => JSON.stringify(r.rows));
  const birlestir = () => db.query("select pg_get_functiondef(p.oid) t, (select string_agg(coalesce(a.grantee::regrole::text, '-'), ',' order by a.grantee::regrole::text) from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a) k from pg_proc p where proname = 'doc_merge'").then(r => JSON.stringify(r.rows));
  const oncekiVeri = await hepsi(), oncekiKural = await kurallar(), oncekiMerge = await birlestir();

  console.log('1. Eksik varken kurulum durur, hiçbir şey değişmez');
  async function durur(hazirla, geri, bekleneni, mesaj){
    await db.query(hazirla); const v = await hepsi(); let m = '';
    try { await db.query(KURULUM); } catch (e){ m = e.message; await db.query('rollback').catch(() => {}); }
    dogrula(/hiçbir şey değişmedi/.test(m) && bekleneni.every(x => m.includes(x)), mesaj + ': ' + (m || 'durmadı').replace(/\n/g, ' '));
    dogrula(await hepsi() === v && await kurallar() === oncekiKural && !(await tek("select to_regnamespace('ozerp_yedek') y")).y, mesaj + ': durduğunda bir şey değişmemeli');
    await db.query(geri);
  }
  await durur("update docs set data = data - 'epostalar' where col = 'kullanicilar' and id = 'u-kal'", "update docs set data = data || '{\"epostalar\":[\"kal@ornek.test\"]}' where col = 'kullanicilar' and id = 'u-kal'",
    ['bağlı olmayan kullanıcı: Kaliteci', 'bağlı olmayan hesap: kal@ornek.test'], 'bağlantısı eksik kişi ve hesap adıyla söylenir');
  await durur("insert into auth.users (email, last_sign_in_at) values ('Yeni@Ornek.test', now())", "delete from auth.users where email = 'Yeni@Ornek.test'", ['bağlı olmayan hesap: yeni@ornek.test'], 'bağlanmamış hesap söylenir');
  await durur("update docs set data = data || '{\"epostalar\":[\"yanlis@ornek.test\"]}' where col = 'kullanicilar' and id = 'u-pla'", "update docs set data = data || '{\"epostalar\":[\"pla@ornek.test\"]}' where col = 'kullanicilar' and id = 'u-pla'",
    ['kullanıcı: Planlamacı', 'hesap: pla@ornek.test'], 'yanlış yazılmış e-posta söylenir');
  await durur("update docs set data = data || '{\"rol\":\"Planlama\"}' where col = 'kullanicilar' and id in ('u-yon', 'u-yon2')", "update docs set data = data || '{\"rol\":\"Yönetici\"}' where col = 'kullanicilar' and id in ('u-yon', 'u-yon2')", ['yönetici yok'], 'yönetici yoksa durur');
  // eski hesap ve bilerek dışarıda bırakılanlar durdurmaz
  await db.query("insert into auth.users (email, last_sign_in_at) values ('ayrilan@ornek.test', now() - interval '200 days'), ('disarida@ornek.test', now())");
  await db.query("insert into docs values ('kullanicilar', 'u-dis', '{\"ad\":\"Ayrılan Kişi\",\"rol\":\"Operatör\"}')");
  const HARICLI = KURULUM.replace("set_config('ozerp.disarida', '', true)", "set_config('ozerp.disarida', 'Disarida@ornek.test, Ayrılan Kişi', true)");
  dogrula(HARICLI !== KURULUM, 'betiğin başında dışarıda bırakılacaklar satırı var');
  await db.query('begin'); await db.query(HARICLI.replace(/^begin;$/m, '').replace(/^commit;$/m, '').replace(/ on commit drop/g, '')).catch(e => dogrula(false, 'dışarıda bırakılanlar yazılınca kurulmalı: ' + e.message)); await db.query('rollback');
  await db.query("delete from auth.users where email in ('ayrilan@ornek.test', 'disarida@ornek.test'); delete from docs where id = 'u-dis'");
  dogrula(await hepsi() === oncekiVeri, 'denemelerden sonra veri ilk hâlinde');

  // Betik, birisi kayıt yaparken çalışırsa: o kaydın bitmesini bekler, ikisi de tamamlanır (kilitlenme olmaz)
  async function kayitSurerken(betik, ad){
    const c = new Client({ database: VT }); await c.connect();
    await c.query('begin'); await c.query("update docs set data = data where col = 'stok' and id = 's1'");
    const t = Date.now(), is = db.query(betik).then(r => ({ r }), e => ({ e }));
    await new Promise(r => setTimeout(r, 400));
    let ok = true; try { await c.query("update docs set data = data where col in ('personel', 'config', 'uretim', 'islemGecmisi')"); await c.query('commit'); } catch (e){ ok = false; await c.query('rollback'); }
    const s = await is; await c.end();
    dogrula(ok && !s.e, ad + ' sırasında süren kayıt da betik de tamamlanır: ' + (s.e ? s.e.message : ok ? '' : 'kayıt düştü')); if (s.e) await db.query('rollback');
    console.log('   ' + ad + ': ' + ((Date.now() - t - 400) / 1000).toFixed(1) + ' sn');
    return s.r;
  }
  console.log('2. Kurulum (iki kez: ikincisi bir şey değiştirmemeli)');
  const cikti = await kayitSurerken(KURULUM, 'kurulum'), tablo = [].concat(cikti).pop().rows;
  dogrula(tablo.length === 10 - 0 && tablo.find(x => x.hesap === 'ope@ornek.test').gordugu_alanlar === 'genel' && /Operatör Öteki/.test(tablo.find(x => x.hesap === 'tablet@ornek.test').kisiler), 'kurulumun sonunda hesapların ne gördüğü yazar: ' + JSON.stringify(tablo));
  const ilk = (await db.query("select col, id, data from docs order by col, id")).rows;
  await db.query(KURULUM);
  const ikinci = (await db.query("select col, id, data from docs order by col, id")).rows;
  dogrula(JSON.stringify(ilk) === JSON.stringify(ikinci), 'ikinci kurulum veriyi değiştirmemeli');

  console.log('3. Veri taşıma');
  dogrula((await tek("select count(*)::int n from docs where col = 'personel' and data ?| $1", [A.OZEL_ALAN])).n === 0, 'personel kaydında maaş, telefon, doğum tarihi kalmamalı');
  const p1 = await tek("select data from docs where col = 'personelOzel' and id = 'p1'");
  dogrula(!!p1 && p1.data.netMaasTL === veri['personel/p1'].data.netMaasTL && p1.data.telefon === '0555 000 00 01' && p1.data.dogumTarihi === '1990-05-01', 'maaş, telefon, doğum tarihi personelOzel/p1\'e taşınmalı');
  const pe = await tek("select (select data from docs where col = 'personelOzel' and id = 'p-eski') o, (select data from docs where col = 'personel' and id = 'p-eski') p");
  dogrula(pe.o && pe.o.maasAylik === 900 && pe.o.brutMaliyet === 1300 && pe.p.ad === 'Eski Kayıt' && !('maasAylik' in pe.p), 'eski (€) maaş alanları da ayrılmalı');
  const kul = (await db.query("select id, data from docs where col = 'kullanicilar' order by id")).rows;
  dogrula(kul.every(k => k.data.parolaHash === veri['kullanicilar/' + k.id].data.parolaHash && k.data.parolaTuz && k.data.rol === veri['kullanicilar/' + k.id].data.rol), 'parolalar ve roller aynen durmalı');
  dogrula(JSON.stringify(kul.find(k => k.id === 'u-yon').data.epostalar) === '["yon@ornek.test"]', 'bağlı hesaplar küçük harfe, boşluksuz');
  const ayarlar = await tek("select (select data from docs where col = 'configOzel' and id = 'genel') o, (select data from docs where col = 'config' and id = 'genel') c");
  dogrula(ayarlar.o.nakitEsik === 90000 && ayarlar.o.kapasitePlan.giderler.length === 1 && !A.OZEL.config.some(k => k in ayarlar.c) && ayarlar.c.rolSekmeler, 'para ayarları configOzel\'e taşınmalı');
  const plan = async () => { const r = await tek("select (select data->'kapasitePlan' from docs where col = 'configOzel' and id = 'genel') o, (select data->'kapasiteUretim' from docs where col = 'config' and id = 'genel') u"); return { u: r.u, bekle: A.uretimPlani(r.o) }; };
  const ayniPlan = p => { try { require('assert').deepStrictEqual(p.u, p.bekle); return true; } catch (e){ return false; } };
  const plan1 = await plan();
  dogrula(ayniPlan(plan1) && plan1.u.urunler.length === 1 && !/degisken|giderler|elektrik/.test(JSON.stringify(plan1.u)), 'planın üretim kısmı gidersiz, herkese açık kalmalı: ' + JSON.stringify(plan1.u));
  const gecmis = (await db.query("select id, data from docs where col = 'islemGecmisi' order by id")).rows;
  dogrula(gecmis.every(g => ['genel', 'satis', 'para'].includes(g.data.alan)), 'her geçmiş belgesinin alanı olmalı: ' + gecmis.map(g => g.id + ':' + g.data.alan).join(' '));
  const satirAlani = {}; let satirSayisi = 0;
  gecmis.forEach(g => Object.keys(g.data.kayitlar).forEach(k => { satirAlani[k] = g.data.alan; satirSayisi++; }));
  dogrula(satirSayisi === 475, 'geçmiş satır sayısı korunmalı (475): ' + satirSayisi);
  const bek = { g1: 'para', g2: 'genel', g3: 'para', g4: 'satis', g5: 'para', g6: 'satis', g7: 'genel', g8: 'para', g9: 'genel', g10: 'para', g11: 'para', g12: 'satis', g13: 'satis', g14: 'para' };
  Object.keys(bek).forEach(k => dogrula(satirAlani[k] === bek[k], 'geçmiş ' + k + ' → ' + bek[k] + ' (bulunan ' + satirAlani[k] + ')'));
  dogrula(gecmis.filter(g => g.data.ay === '2026-11').map(g => Object.keys(g.data.kayitlar).length).join('+') === '450+10', 'kasım geçmişi 450+10 parçaya bölünmeli');
  dogrula(satirAlani.e1 === 'para', 'alan: null olan eski geçmiş de bölünmeli (e1 → para)');
  dogrula((await tek("select count(*)::int n from docs")).n === toplamBelge + 11 - 3 + 6, 'belge sayısı: +10 personelOzel, +1 configOzel, −3 eski geçmiş, +6 yeni geçmiş (aralık: genel, satış, para; kasım: 2 parça; ekim: para)');

  console.log('4. SQL ile JavaScript eşi aynı sınıflandırıyor');
  const tum = (await db.query('select col, id, data, public.ozerp_alan(col, data) alan from docs')).rows;
  const farkli = tum.filter(r => A.alan(r.col, r.data) !== r.alan);
  dogrula(!farkli.length, 'ozerp_alan ≠ alan.js: ' + farkli.slice(0, 5).map(r => r.col + '/' + r.id + ' sql=' + r.alan + ' js=' + A.alan(r.col, r.data)).join(', '));
  const S = A.programSabitleri();
  dogrula(!S.OZEL_ALANLAR || JSON.stringify(S.OZEL_ALANLAR) === JSON.stringify(A.OZEL), 'index.html OZEL_ALANLAR ile aynı olmalı');
  for (const k of Object.keys(A.OZEL)) dogrula(JSON.stringify((await tek('select public.ozerp_ozel($1) o', [k])).o) === JSON.stringify(A.OZEL[k]), k + ': özel alanlar programdakiyle aynı olmalı');
  for (const r of S.ROLLER.filter(x => x !== 'Yönetici')){
    const s = await tek('select public.ozerp_varsayilan_sayfalar($1) s, public.ozerp_varsayilan_izin($1) i', [r]);
    dogrula(JSON.stringify(s.s) === JSON.stringify(S.ROL_SEKMELER[r] || []), r + ': SQL varsayılan sayfaları programdakiyle aynı olmalı');
    const jsIzin = A.rolIzinleri(r, {});
    dogrula(Object.keys(jsIzin).every(k => s.i[k] === jsIzin[k]), r + ': SQL varsayılan izinleri programdakiyle aynı olmalı');
  }
  const cfg = (await tek("select data from docs where col = 'config' and id = 'genel'")).data;

  console.log('5. Okuma: her rol yalnız kendi alanlarını görür');
  const roller = { yon: 'Yönetici', yon2: 'Yönetici', pla: 'Planlama', ope: 'Operatör', kal: 'Kalite', muh: 'Muhasebe', sat: 'Satış', usta: 'Usta', tablet: 'Operatör', ofis: 'Satış' };
  for (const kim of Object.keys(roller)){
    const gorunen = await olarak(kim, c => c.query('select col, id from docs')).then(r => new Set(r.rows.map(x => x.col + '/' + x.id)));
    const izin = A.rolAlanlari(roller[kim], cfg);
    const beklenen = new Set(tum.filter(r => izin.includes(A.alan(r.col, r.data))).map(r => r.col + '/' + r.id));
    const eksik = [...beklenen].filter(x => !gorunen.has(x)), fazla = [...gorunen].filter(x => !beklenen.has(x));
    dogrula(!eksik.length && !fazla.length, roller[kim] + ' [' + izin.join('+') + ']: eksik ' + eksik.slice(0, 3).join(',') + ' fazla ' + fazla.slice(0, 3).join(','));
    console.log('   ' + roller[kim].padEnd(9) + ' ' + izin.join('+').padEnd(26) + gorunen.size + ' / ' + tum.length + ' belge');
  }
  const gorur = (kim, yol) => olarak(kim, c => c.query("select count(*)::int n from docs where col || '/' || id = $1", [yol])).then(r => r.rows[0].n === 1);
  dogrula(!(await gorur('ope', 'teklifler/t1')) && !(await gorur('ope', 'tanimKayitlari/x-fiyat')) && !(await gorur('ope', 'tanimKayitlari/x-gorusme')), 'operatör teklif, fiyat listesi, görüşme görmez');
  dogrula(await gorur('sat', 'teklifler/t1') && await gorur('sat', 'tanimKayitlari/x-fiyat') && !(await gorur('sat', 'personelOzel/p1')), 'Satış teklif ve fiyatı görür, personelin telefonunu görmez');
  const opeP1 = await olarak('ope', c => c.query("select data from docs where col = 'personel' and id = 'p1'")).then(r => r.rows[0].data);
  dogrula(opeP1.ad && !('telefon' in opeP1) && !(await gorur('ope', 'personelOzel/p1')), 'operatör personelin adını görür, telefonunu görmez');
  dogrula(await gorur('muh', 'personelOzel/p1') && await gorur('pla', 'tanimKayitlari/x-virgo'), 'muhasebe personelOzel, planlama (maliyet) ortaklar hesabını görür');
  dogrula(!(await gorur('muh', 'arsiv/tanimKayitlari-2025-11-1')) && await gorur('yon', 'arsiv/tanimKayitlari-2025-11-1'), 'tanım kaydı arşivi yalnız yöneticiye');
  const ben = await olarak('ope', c => c.query('select public.ozerp_ben() b')).then(r => r.rows[0].b);
  dogrula(ben && ben.kisiler.length === 1 && ben.kisiler[0].id === 'u-ope' && ben.yonetici === false, 'ozerp_ben operatörü tanımalı');
  const benim = kim => olarak(kim, c => c.query('select public.ozerp_ben() b')).then(r => r.rows[0].b);
  dogrula((await benim('yon')).yonetici === true && (await benim('yon')).kisiler.length === 2, 'ortak yönetici hesabı: iki kişi, yönetici');
  dogrula(await olarak('YON@Ornek.TEST', c => c.query('select public.ozerp_ben() b')).then(r => r.rows[0].b.yonetici), 'büyük harfli e-posta da tanınmalı');
  dogrula((await benim('yabanci')) === null, 'bağlı olmayan hesap: ozerp_ben null');
  dogrula(await olarak('yabanci', c => c.query('select count(*)::int n from docs')).then(r => r.rows[0].n === 0), 'bağlı olmayan hesap hiçbir belgeyi görmemeli');
  const usta = await benim('usta'), ofis = await benim('ofis');
  dogrula(usta.izin.ekle === true && usta.izin.duzenle === false && usta.izin.sil === false, 'izinler JavaScript gibi doğru/yanlış sayılmalı (1, "", 0)');
  dogrula(ofis.alanlar.join() === 'genel,satis' && ofis.izin.sil === true && ofis.izin.duzenle === true, 'ortak hesap bağlı kişilerin yetkilerinin toplamını almalı: ' + JSON.stringify(ofis));
  const hs = await olarak('yon', c => c.query('select public.ozerp_hesaplar() h')).then(r => r.rows[0].h);
  dogrula(hs.length === 10 && hs.every(x => x.eposta && x.son), 'yönetici hesapları listeler');
  await reddedilir('ope', 'select public.ozerp_hesaplar()', [], 'operatör hesapları listeleyemez');
  await reddedilir('ope', "select public.ozerp_hesap_yetkisi('yon@ornek.test')", [], 'başka hesabın yetkisi sorulamaz');
  await reddedilir('ope', 'select * from ozerp_yedek.eski', [], 'saklanan eski kurallar okunamaz');

  console.log('6. Yazma');
  await gecer('ope', "insert into docs values ('uretim', 'yeni1', '{\"adet\":5}')", [], 'operatör üretim kaydı ekler');
  await reddedilir('ope', "insert into docs values ('giderler', 'yeni1', '{\"tutar\":5}')", [], 'operatör gider ekleyemez');
  await reddedilir('ope', "insert into docs values ('faturalar', 'yeni1', '{}')", [], 'operatör fatura ekleyemez');
  await reddedilir('ope', "insert into docs values ('teklifler', 'yeni1', '{}')", [], 'operatör teklif ekleyemez');
  await gecer('sat', "insert into docs values ('teklifler', 'yeni1', '{\"teklifNo\":\"TKL-9\"}')", [], 'Satış teklif ekler');
  const silinen = await gecer('ope', "delete from docs where col = 'uretim' and id = 'yeni1' returning id", [], 'operatör silme sorgusu');
  dogrula(silinen && silinen.rowCount === 0, 'operatör (silme yetkisi yok) kayıt silememeli');
  await gecer('pla', "delete from docs where col = 'uretim' and id = 'yeni1'", [], 'planlama (silme yetkisi var) siler');
  dogrula((await tek("select count(*)::int n from docs where col = 'uretim' and id = 'yeni1'")).n === 0, 'planlama silebilmeli');
  await gecer('ope', "select public.doc_merge('kullanicilar', 'u-ope', '{\"favoriler\":[\"uretim\",\"kayitlar\"]}')", [], 'kendi favorilerini değiştirir');
  await reddedilir('ope', "select public.doc_merge('kullanicilar', 'u-ope', '{\"rol\":\"Yönetici\"}')", [], 'kendi rolünü yükseltemez');
  await reddedilir('ope', "select public.doc_merge('kullanicilar', 'u-ope', '{\"epostalar\":[\"ope@ornek.test\",\"yon@ornek.test\"]}')", [], 'kendi giriş hesaplarını değiştiremez');
  await gecer('ope', "select public.doc_merge('kullanicilar', 'u-ope', '{\"parolaTuz\":\"yeni\",\"parolaHash\":\"yeniiz\",\"hesaplar\":{\"ope@ornek.test\":{\"g\":\"2026-12-08\",\"s\":501}}}')", [], 'kendi parolasını değiştirir');
  await gecer('tablet', "select public.doc_merge('kullanicilar', 'u-ope2', '{\"favoriler\":[\"uretim\"]}')", [], 'ortak hesapta ikinci kişi de kendi kaydını değiştirir');
  await gecer('ope', "insert into docs values ('sayaclar', 'uretim', '{\"n\":5}') on conflict (col, id) do update set data = excluded.data", [], 'numara sayacı yazılır');
  await gecer('ope', "update docs set data = data || '{\"_s\":\"a1\"}' where col = 'stok' and id = 's1' and data->>'_s' is null returning id", [], 'stok kartına koşullu yazma');
  await reddedilir('ope', "insert into docs values ('uretim', 'eski1', '{}')", [], 'eski sürümü açık sayfa kayıt yapamaz', { surum: 'supabase-js/2.121.0; platform=macOS' });
  await reddedilir('yon', "select public.doc_merge('personel', 'p1', '{\"netMaasTL\":0}')", [], 'eski sürüm yöneticide de yazamaz', { surum: 'ozerp/501' });
  await gecer('ope', "insert into docs values ('uretim', 'baslik1', '{}')", [], 'başlık hiç yoksa engellenmez', { surum: '' });
  await db.query("delete from docs where id = 'baslik1'");
  await reddedilir('ope', "select public.doc_merge('kullanicilar', 'u-kal', '{\"ad\":\"x\"}')", [], 'başkasının kaydını değiştiremez');
  await reddedilir('ope', "insert into docs values ('kullanicilar', 'u-yeni', '{\"ad\":\"x\",\"rol\":\"Yönetici\",\"epostalar\":[\"x@ornek.test\"]}')", [], 'kullanıcı ekleyemez');
  await gecer('ope', "select public.doc_merge('config', 'genel', '{\"isEmriSayac\":7}')", [], 'sayaç gibi ayarı değiştirir');
  await reddedilir('ope', "select public.doc_merge('config', 'genel', '{\"rolIzinleri\":{}}')", [], 'rol yetkilerini değiştiremez');
  await reddedilir('pla', "select public.doc_merge('config', 'genel', '{\"iskontoOnayLimiti\":99}')", [], 'planlama onay limitini değiştiremez');
  await reddedilir('ope', "select public.doc_merge('giderler', (select id from docs where col='giderler' limit 1), '{\"tutar\":1}')", [], 'göremediği belgeyi değiştiremez');
  await reddedilir('ope', "select public.doc_merge('uretim', 'yok-boyle-bir-kayit', '{\"adet\":1}')", [], 'olmayan belge: hata (sessiz geçmez)');
  await reddedilir('ope', "insert into docs values ('islemGecmisi', 'sahte', '{\"alan\":\"genel\",\"kayitlar\":{}}')", [], 'işlem geçmişine doğrudan yazamaz');
  // maaş: yetkisiz yazan maaşı değiştiremez, yetkili yazınca ayrı belgeye gider
  await gecer('ope', "insert into docs values ('personel', 'p1', '{\"ad\":\"Operatör 1\",\"netMaasTL\":1,\"telefon\":\"x\"}') on conflict (col, id) do update set data = excluded.data", [], 'operatör personel kaydını (görünen alanlarıyla) yazar');
  const oz1 = (await tek("select data from docs where col = 'personelOzel' and id = 'p1'")).data;
  dogrula(oz1.netMaasTL === veri['personel/p1'].data.netMaasTL && oz1.telefon === '0555 000 00 01', 'operatörün yazdığı maaş ve telefon yok sayılmalı');
  dogrula(!Object.keys((await tek("select data from docs where col = 'personel' and id = 'p1'")).data).some(k => A.OZEL_ALAN.includes(k)), 'personel kaydına maaş / telefon yazılmamalı');
  await gecer('muh', "select public.doc_merge('personel', 'p1', '{\"netMaasTL\":50000,\"telefon\":\"0532 000 00 02\"}')", [], 'muhasebe maaşı ve telefonu değiştirir');
  const oz2 = (await tek("select data from docs where col = 'personelOzel' and id = 'p1'")).data;
  dogrula(oz2.netMaasTL === 50000 && oz2.telefon === '0532 000 00 02' && oz2.dogumTarihi === '1990-05-01', 'yetkili değişiklik personelOzel\'e yazılmalı (öbür alanlar durur)');
  dogrula(!Object.keys((await tek("select data from docs where col = 'personel' and id = 'p1'")).data).some(k => A.OZEL_ALAN.includes(k)), 'yetkili yazınca da personel kaydında kalmamalı');
  await gecer('pla', "select public.doc_merge('config', 'genel', '{\"nakitEsik\":70000,\"isEmriSayac\":8}')", [], 'para ayarını para alanını okuyan değiştirir');
  await gecer('ope', "select public.doc_merge('config', 'genel', '{\"nakitEsik\":1,\"isEmriSayac\":9}')", [], 'operatörün yazdığı para ayarı yok sayılır');
  const ay2 = await tek("select (select data from docs where col = 'configOzel' and id = 'genel') o, (select data from docs where col = 'config' and id = 'genel') c");
  dogrula(ay2.o.nakitEsik === 70000 && ay2.o.kiraAylik === 1100 && ay2.c.isEmriSayac === 9 && !('nakitEsik' in ay2.c), 'para ayarı yalnız configOzel\'de ve yetkilinin değeriyle: ' + ay2.o.nakitEsik);
  // geçmiş
  const eid = await olarak('ope', c => c.query("select public.ozerp_gecmis_ekle($1, 'u-ope', $2) e", [{ koleksiyon: 'uretim', kayitId: 'u1', islem: 'Güncelleme', kullanici: 'sahte ad', ayrinti: 'adet: 1 → 2' }, { adet: 2 }])).then(r => r.rows[0].e);
  const gs = await tek("select id, data->>'alan' alan, data->'kayitlar'->$1 s from docs where col = 'islemGecmisi' and data->'kayitlar' ? $1", [eid]);
  dogrula(gs && gs.alan === 'genel' && gs.s.kullanici === 'Operatör Kişi', 'geçmiş satırı genel belgeye, kullanıcı adı oturumdan: ' + JSON.stringify(gs));
  const eid2 = await olarak('muh', c => c.query("select public.ozerp_gecmis_ekle($1, 'u-muh', $2) e", [{ koleksiyon: 'tanimKayitlari', kayitId: 'x-bordro', islem: 'Güncelleme' }, { tur: 'bordro' }])).then(r => r.rows[0].e);
  dogrula((await tek("select data->>'alan' a from docs where col = 'islemGecmisi' and data->'kayitlar' ? $1", [eid2])).a === 'para', 'bordro geçmişi para belgesine');
  dogrula(await olarak('ope', c => c.query("select count(*)::int n from docs where col = 'islemGecmisi' and data->'kayitlar' ? $1", [eid2])).then(r => r.rows[0].n === 0), 'operatör bordro geçmişini görmemeli');
  const kimYazdi = (kim, kisi) => olarak(kim, c => c.query("select public.ozerp_gecmis_ekle($1, $2) e", [{ koleksiyon: 'uretim', kayitId: 'u1', islem: 'Ekleme' }, kisi])).then(async r => (await tek("select data->'kayitlar'->$1->>'kullanici' k from docs where col = 'islemGecmisi' and data->'kayitlar' ? $1", [r.rows[0].e])).k);
  dogrula(await kimYazdi('tablet', 'u-ope2') === 'Operatör Öteki' && await kimYazdi('tablet', 'u-ope') === 'Operatör Kişi', 'ortak hesapta geçmişe seçilen kişi yazılır');
  dogrula(await kimYazdi('ope', 'u-yon') === 'Operatör Kişi', 'hesaba bağlı olmayan kişinin adı yazılamaz');
  const iz = (await tek("select data d from docs where col = 'islemGecmisi' and data->'kayitlar' ? $1", [eid])).d;
  dogrula(iz._s && iz._sg.length > 0 && iz._sg.length <= 8 && !iz._sg.includes(iz._s), 'sunucunun yazdığı belgede yazma izi yenilenir');
  // ayar değişiklikleri: kişinin son satırı yerine yazılır; başkasının satırı değişmez
  const ayar = (kim, ayrinti, yerine) => olarak(kim, c => c.query("select public.ozerp_gecmis_ekle($1, null, $2, $3) e", [{ koleksiyon: 'config', kayitId: 'genel', islem: 'Güncelleme', ayrinti }, {}, yerine || null])).then(r => r.rows[0].e);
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
  await gecer('yon', "insert into docs values ('kullanicilar', 'u-yeni', '{\"ad\":\"Yeni\",\"rol\":\"Operatör\",\"epostalar\":[\" YENI@ornek.test\",\"\"],\"parolaHash\":\"z\"}')", [], 'yönetici kullanıcı ekler');
  const yeni = (await tek("select data from docs where col = 'kullanicilar' and id = 'u-yeni'")).data;
  dogrula(JSON.stringify(yeni.epostalar) === '["yeni@ornek.test"]' && yeni.parolaHash === 'z', 'yeni kullanıcının hesabı küçük harf, parolası durur');
  await gecer('yon', "select public.doc_merge('kullanicilar', 'u-yon2', '{\"rol\":\"Planlama\"}')", [], 'iki yöneticiden biri rolünü bırakabilir');
  await reddedilir('yon', "select public.doc_merge('kullanicilar', 'u-yon', '{\"rol\":\"Planlama\"}')", [], 'son yönetici rolünü bırakamaz');
  await reddedilir('yon', "select public.doc_merge('kullanicilar', 'u-yon', '{\"epostalar\":[]}')", [], 'son yöneticinin hesabı kaldırılamaz');
  await reddedilir('yon', "delete from docs where col = 'kullanicilar' and id = 'u-yon'", [], 'son yönetici silinemez');
  // kapasite planı: para alanını gören değiştirince üretim kısmı kendiliğinden yenilenir, görmeyen onu değiştiremez
  await gecer('pla', "select public.doc_merge('config', 'genel', '{\"kapasitePlan\":{\"urunler\":[{\"id\":\"k1\",\"cevrimSn\":300,\"fiyat\":200,\"degisken\":5}],\"giderler\":[{\"ad\":\"Kira\",\"tutar\":1}],\"duzen\":{\"gunduz\":8}}}')", [], 'Planlama kapasite planını değiştirir');
  const plan2 = await plan(); dogrula(ayniPlan(plan2) && plan2.u.urunler[0].cevrimSn === 300 && plan2.u.duzen.gunduz === 8, 'planın üretim kısmı yenilenmeli: ' + JSON.stringify(plan2.u));
  await gecer('ope', "select public.doc_merge('config', 'genel', '{\"isEmriSayac\":9,\"kapasitePlan\":{\"urunler\":[]},\"kapasiteUretim\":{\"urunler\":[]}}')", [], 'Operatör ayara yazar (plan alanları yok sayılır)');
  const plan3 = await plan(); dogrula(ayniPlan(plan3) && plan3.u.urunler.length === 1 && plan3.u.urunler[0].cevrimSn === 300, 'para alanını görmeyen planı değiştirememeli: ' + JSON.stringify(plan3));
  await olarak('servis', c => c.query("update docs set data = jsonb_set(data, '{kapasitePlan,duzen,gunduz}', '7') where col = 'configOzel' and id = 'genel'"));
  const plan4 = await plan(); dogrula(ayniPlan(plan4) && plan4.u.duzen.gunduz === 7, 'para ayarları belgesi kendi başına yazılırsa üretim kısmı da yenilenmeli');
  // servis (gece yedeği / geri yükleme): her şeyi görür, maaş yine ayrılır
  dogrula(await olarak('servis', c => c.query('select count(*)::int n from docs')).then(r => r.rows[0].n > 1000), 'service_role her şeyi görmeli');
  await olarak('servis', c => c.query("insert into docs values ('personel', 'p2', '{\"ad\":\"Operatör 2\",\"netMaasTL\":41000}') on conflict (col, id) do update set data = excluded.data"));
  dogrula((await tek("select data->>'netMaasTL' m from docs where col = 'personelOzel' and id = 'p2'")).m === '41000', 'geri yüklemede maaş yine personelOzel\'e');
  await gecer('yon', "delete from docs where col = 'personel' and id = 'p2'", [], 'yönetici personel siler');
  dogrula((await tek("select count(*)::int n from docs where col = 'personelOzel' and id = 'p2'")).n === 0, 'maaşı gören personeli silince özel bilgi belgesi de silinmeli');
  await olarak('servis', c => c.query("insert into docs values ('personel', 'p-sil', '{\"ad\":\"Silinecek\",\"netMaasTL\":30000}')"));
  await gecer('sat', "delete from docs where col = 'personel' and id = 'p-sil'", [], 'silme yetkili Satış personel siler');
  dogrula((await tek("select count(*)::int n from docs where col = 'personel' and id = 'p-sil'")).n === 0, 'Satış personeli silebilmeli');
  dogrula((await tek("select data->>'netMaasTL' m from docs where col = 'personelOzel' and id = 'p-sil'")).m === '30000', 'maaşı görmeyen silince özel bilgi belgesi durmalı (geri yüklenince bağlanır)');

  console.log('7. Geri alma');
  const satirOnce = (await tek("select count(*)::int n from docs, jsonb_object_keys(data->'kayitlar') where col = 'islemGecmisi'")).n;
  await kayitSurerken(GERI_AL, 'geri alma');
  dogrula(await kurallar() === oncekiKural && await birlestir() === oncekiMerge, 'geri almada eski kurallar ve doc_merge birebir döner');
  dogrula((await tek("select count(*)::int n from pg_proc where proname like 'ozerp\\_%'")).n === 0 && !(await tek("select to_regnamespace('ozerp_yedek') y")).y, 'geri almada ozerp_ işlevleri kalmaz');
  dogrula((await tek("select count(*)::int n from docs, jsonb_object_keys(data->'kayitlar') where col = 'islemGecmisi'")).n === satirOnce, 'geri almada işlem geçmişi satırları durur');
  dogrula((await tek("select count(*)::int n from docs where col in ('personelOzel', 'configOzel')")).n === 0, 'geri almada ayrı belge kalmamalı');
  const gc = (await tek("select data from docs where col = 'config' and id = 'genel'")).data;
  dogrula(gc.nakitEsik === 70000 && gc.kapasitePlan.giderler.length === 1 && !('kapasiteUretim' in gc) && gc.isEmriSayac === 9, 'geri almada para ayarları yerine döner');
  dogrula((await db.query("select data from docs where col = 'kullanicilar'")).rows.every(k => k.data.parolaHash), 'geri almada parolalar durur');
  try { await db.query(GERI_AL); dogrula(false, 'ikinci geri alma durmalı'); } catch (e){ dogrula(/kurulu değil/.test(e.message), 'ikinci geri alma bir şey yapmadan durur'); await db.query('rollback'); }
  const gp1 = (await tek("select data from docs where col = 'personel' and id = 'p1'")).data;
  dogrula(gp1.netMaasTL === 50000 && gp1.telefon === '0532 000 00 02', 'geri almada maaş ve telefon personel kaydına dönmeli');
  dogrula(await olarak('yabanci', c => c.query('select count(*)::int n from docs')).then(r => r.rows[0].n > 1000), 'geri alınınca giriş yapan herkes yine her şeyi görür');
  await gecer('ope', "select public.doc_merge('uretim', (select id from docs where col='uretim' limit 1), '{\"not_\":\"x\"}')", [], 'geri alınınca doc_merge çalışır');
  // yeniden kurulum: eski hesaplar bağlı kalmış olmalı
  await db.query("update docs set data = data || '{\"rol\":\"Yönetici\"}' where id = 'u-yon2'; delete from docs where id = 'u-yeni'");
  await db.query(KURULUM);
  dogrula((await db.query("select data->>'alan' a from docs where col = 'islemGecmisi'")).rows.every(r => r.a), 'yeniden kurunca geçmiş yine ayrılır');
  dogrula((await tek("select count(*)::int n from docs where col = 'personel' and data ?| $1", [A.OZEL_ALAN])).n === 0, 'geri alıp yeniden kurunca maaşlar yine ayrılır');

  await db.end();
  console.log('\n' + (say - hatalar.length) + ' / ' + say + ' denetim geçti');
  if (hatalar.length){ console.log('BAŞARISIZ:\n - ' + hatalar.join('\n - ')); process.exit(1); }
}
main().catch(e => { console.error(e); process.exit(1); });
