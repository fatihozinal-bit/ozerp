// Sunucu yetkisi uçtan uca testi: program tarayıcıda Supabase moduyla (?bulut=1) açılır. Supabase'in REST (PostgREST),
// giriş (auth) ve canlı bildirim (realtime) uçları burada küçük bir taklitle yanıtlanır; arkasında gerçek PostgreSQL ve
// supabase/yetki.sql çalışır. Önce betik kurulmadan (eski düzen), sonra kurulup rollerle denenir.
//   PGHOST=… PGPORT=… PGUSER=postgres node test/yetki/uctan-uca.js
// Bağlanılan sunucuda ozerp_yetki_uu veritabanı silinip yeniden açılır (gerçek veriye dokunmaz). Gereken: playwright, pg, @supabase/supabase-js.
// Taklidin canlı bildirimi Supabase gibi davranır: değişen satırı her aboneye yalnız o abone okuyabiliyorsa gönderir.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { Pool, Client } = require('pg');
const { chromium } = require('playwright');
const { tohum, KULLANICILAR } = require('./tohum');

const KOK = path.join(__dirname, '..', '..');
const HTML = fs.readFileSync(path.join(KOK, 'index.html'), 'utf8');
const KURULUM = fs.readFileSync(path.join(KOK, 'supabase', 'yetki.sql'), 'utf8');
const TAKLIT = fs.readFileSync(path.join(__dirname, 'supabase-taklit.sql'), 'utf8');
const SUPABASE_JS = path.join(__dirname, '..', 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js');
const SUPA_HOST = new URL(/var SUPABASE_URL = '([^']+)'/.exec(HTML)[1]).hostname;
const VT = 'ozerp_yetki_uu';
const SIR = crypto.randomBytes(24).toString('hex');
const EKRAN = process.env.UU_EKRAN || ''; // klasör verilirse ekran görüntüleri oraya yazılır
const ekran = async (s, ad) => { if (EKRAN) await s.p.screenshot({ path: path.join(EKRAN, ad + '.png') }); };

const hatalar = [];
let say = 0;
function dogrula(kosul, mesaj){ say++; if (!kosul){ hatalar.push(mesaj); console.log('  ✗ ' + mesaj); } }
const uyu = ms => new Promise(r => setTimeout(r, ms));
async function bekle(fn, ms = 8000){ const son = Date.now() + ms; let x; while (Date.now() < son){ x = await fn(); if (x) return x; await uyu(150); } return x; }

// ---------- JWT (HS256) ----------
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(claims){ const g = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64(claims); return g + '.' + crypto.createHmac('sha256', SIR).update(g).digest('base64url'); }
function jwtCoz(t){
  const p = String(t || '').split('.'); if (p.length !== 3) return null;
  if (crypto.createHmac('sha256', SIR).update(p[0] + '.' + p[1]).digest('base64url') !== p[2]) return null;
  const c = JSON.parse(Buffer.from(p[1], 'base64url').toString()); return c.exp && c.exp < Date.now() / 1000 ? null : c;
}
const kullaniciNesnesi = (eposta, sub) => ({ id: sub, aud: 'authenticated', role: 'authenticated', email: eposta, app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });

// ---------- PostgREST taklidi (programın kullandığı kadarı) ----------
let havuz;
async function oturumla(claims, fn){
  const c = await havuz.connect();
  try {
    await c.query('begin');
    await c.query('set local role ' + (['authenticated', 'service_role'].includes(claims.role) ? claims.role : 'anon'));
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e){ await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}
const ADI = /^[a-z_][a-z0-9_]*$/;
async function rest(istek){
  const claims = jwtCoz(String(istek.headers.authorization || '').replace(/^Bearer /i, '')) || { role: 'anon' };
  const yol = istek.url.pathname.replace(/^\/rest\/v1\//, '');
  try {
    return await oturumla(claims, c => yol.startsWith('rpc/') ? rpc(c, yol.slice(4), istek.body || {}) : tablo(c, yol, istek));
  } catch (e){
    if (e.http) return e.http;
    const durum = e.code === '42501' ? (claims.role === 'anon' ? 401 : 403) : e.code === '23505' ? 409 : 400;
    return { status: durum, body: { code: e.code, message: e.message, details: e.detail || null, hint: e.hint || null } };
  }
}
async function rpc(c, ad, govde){
  const anahtar = Object.keys(govde);
  if (!ADI.test(ad) || !anahtar.every(k => ADI.test(k))) throw { http: { status: 400, body: { code: 'PGRST100', message: 'geçersiz ad' } } };
  const adaylar = (await c.query("select p.proargnames a, pg_get_function_result(p.oid) r from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1", [ad])).rows;
  const f = adaylar.find(x => anahtar.every(k => (x.a || []).includes(k)));
  if (!f) throw { http: { status: 404, body: { code: 'PGRST202', message: 'Could not find the function public.' + ad + '(' + anahtar.join(', ') + ') in the schema cache', details: null, hint: null } } };
  const r = await c.query('select public.' + ad + '(' + anahtar.map((k, i) => k + ' => $' + (i + 1)).join(', ') + ') as r',
    anahtar.map(k => govde[k] !== null && typeof govde[k] === 'object' ? JSON.stringify(govde[k]) : govde[k]));
  return f.r === 'void' ? { status: 204 } : { status: 200, body: r.rows[0].r };
}
async function tablo(c, ad, istek){
  if (ad !== 'docs') throw { http: { status: 404, body: { code: 'PGRST205', message: 'tablo yok: ' + ad } } };
  const q = istek.url.searchParams, prefer = String(istek.headers.prefer || ''), kosul = [], deger = [];
  for (const [k, v] of q) if ((k === 'col' || k === 'id') && v.startsWith('eq.')){ deger.push(v.slice(3)); kosul.push(k + ' = $' + deger.length); }
  const where = kosul.length ? ' where ' + kosul.join(' and ') : '';
  const secim = (q.get('select') || 'col,id,data').split(',').map(x => x.trim()).filter(x => ['col', 'id', 'data'].includes(x));
  const sec = r => { const o = {}; secim.forEach(k => { o[k] = r[k]; }); return o; };
  if (istek.method === 'GET'){
    const sira = (q.get('order') || '').split(',').filter(Boolean).map(o => { const [k, y] = o.split('.'); if (!['col', 'id'].includes(k)) throw { http: { status: 400, body: { message: 'sıra' } } }; return k + (y === 'desc' ? ' desc' : ''); });
    const off = parseInt(q.get('offset') || '0', 10) || 0, lim = q.get('limit') ? parseInt(q.get('limit'), 10) : null;
    const r = await c.query('select col, id, data from public.docs' + where + (sira.length ? ' order by ' + sira.join(', ') : '') + ' offset ' + off + (lim != null ? ' limit ' + lim : ''), deger);
    const basliklar = {};
    if (/count=exact/.test(prefer)){
      const n = (await c.query('select count(*)::int n from public.docs' + where, deger)).rows[0].n;
      basliklar['content-range'] = (r.rows.length ? off + '-' + (off + r.rows.length - 1) : '*') + '/' + n;
    }
    if (/vnd\.pgrst\.object/.test(String(istek.headers.accept || ''))){
      if (r.rows.length !== 1) return { status: 406, body: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: 'The result contains ' + r.rows.length + ' rows', hint: null } };
      return { status: 200, headers: basliklar, body: sec(r.rows[0]) };
    }
    return { status: 200, headers: basliklar, body: r.rows.map(sec) };
  }
  if (istek.method === 'POST'){
    const donen = [];
    for (const s of (Array.isArray(istek.body) ? istek.body : [istek.body])){
      const r = await c.query('insert into public.docs (col, id, data) values ($1, $2, $3)' + (/resolution=merge-duplicates/.test(prefer) ? ' on conflict (col, id) do update set data = excluded.data' : '') + ' returning col, id, data', [s.col, s.id, JSON.stringify(s.data)]);
      donen.push(...r.rows);
    }
    return /return=representation/.test(prefer) ? { status: 201, body: donen.map(sec) } : { status: 201 };
  }
  if (istek.method === 'DELETE'){
    const r = await c.query('delete from public.docs' + where + ' returning col, id, data', deger);
    return /return=representation/.test(prefer) ? { status: 200, body: r.rows.map(sec) } : { status: 204 };
  }
  throw { http: { status: 405, body: { message: istek.method } } };
}
function auth(istek){
  const yol = istek.url.pathname.replace(/^\/auth\/v1\//, '');
  if (yol === 'logout') return { status: 204 };
  const c = jwtCoz(String(istek.headers.authorization || '').replace(/^Bearer /i, ''));
  if (yol === 'user' && c) return { status: 200, body: kullaniciNesnesi(c.email, c.sub) };
  return { status: 400, body: { error: 'invalid_grant', error_description: 'test: giriş yalnız hazır oturumla' } };
}

// ---------- Realtime taklidi (Phoenix 2.0.0 dizisi: [join_ref, ref, topic, event, payload]) ----------
const aboneler = new Set();
let aboneSayac = 0, bildirimZinciri = Promise.resolve();
function canli(ws){
  const yolla = (...m) => { try { ws.send(JSON.stringify(m)); } catch (e){} };
  ws.onMessage(ham => {
    let m; try { m = JSON.parse(String(ham)); } catch (e){ return; }
    const [joinRef, ref, topic, olay, yuk] = m;
    if (olay === 'heartbeat') return yolla(null, ref, topic, 'phx_reply', { status: 'ok', response: {} });
    if (olay === 'phx_join'){
      const pc = (yuk && yuk.config && yuk.config.postgres_changes) || [];
      const a = { ws, yolla, topic, joinRef, ids: pc.map(() => ++aboneSayac), claims: jwtCoz(yuk && yuk.access_token) };
      aboneler.add(a);
      ws.onClose(() => aboneler.delete(a));
      return yolla(joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: pc.map((f, i) => Object.assign({}, f, { id: a.ids[i] })) } });
    }
    if (olay === 'access_token'){ aboneler.forEach(a => { if (a.ws === ws && a.topic === topic) a.claims = jwtCoz(yuk && yuk.access_token) || a.claims; }); return; }
    if (olay === 'phx_leave'){ aboneler.forEach(a => { if (a.ws === ws && a.topic === topic) aboneler.delete(a); }); return yolla(joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }); }
  });
}
const SUTUNLAR = [{ name: 'col', type: 'text' }, { name: 'id', type: 'text' }, { name: 'data', type: 'jsonb' }];
function degisiklik(b){
  bildirimZinciri = bildirimZinciri.then(async () => {
    for (const a of [...aboneler]){
      if (!a.claims || !a.ids.length) continue;
      let kayit = {};
      if (b.t !== 'DELETE'){
        const r = await oturumla(a.claims, c => c.query('select col, id, data from public.docs where col = $1 and id = $2', [b.col, b.id])).catch(() => ({ rows: [] }));
        if (!r.rows.length) continue; // bu abone okuyamıyor: Supabase de göndermez
        kayit = r.rows[0];
      }
      a.yolla(null, null, a.topic, 'postgres_changes', { ids: a.ids, data: { type: b.t, schema: 'public', table: 'docs', commit_timestamp: new Date().toISOString(),
        columns: SUTUNLAR, record: kayit, old_record: b.t === 'INSERT' ? {} : { col: b.col, id: b.id }, errors: null } });
    }
  }).catch(e => console.log('canlı bildirim hatası', e.message));
}

// ---------- Program dosyaları ----------
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.sql': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
function statikSunucu(){
  return new Promise(coz => {
    const s = http.createServer((req, res) => {
      let y = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (y === '/') y = '/index.html';
      const f = path.join(KOK, y);
      if (!f.startsWith(KOK + path.sep) || y.startsWith('/api/') || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': TUR[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
    });
    s.listen(0, '127.0.0.1', () => coz(s));
  });
}

async function main(){
  // veritabanı: Supabase taklidi + örnek veri; yöneticinin e-postası yok (programdan "Benim kaydıma yaz" ile girilecek)
  const ana = new Client({ database: process.env.PGDATABASE || 'postgres' });
  await ana.connect();
  await ana.query('drop database if exists ' + VT + ' with (force)');
  await ana.query('create database ' + VT);
  await ana.end();
  const db = new Client({ database: VT });
  await db.connect();
  await db.query(TAKLIT);
  await db.query(`create function public._uu_bildir() returns trigger language plpgsql as $$ begin
    perform pg_notify('ozerp_uu', json_build_object('t', tg_op, 'col', coalesce(new.col, old.col), 'id', coalesce(new.id, old.id))::text); return null; end $$;
    create trigger _uu_bildir after insert or update or delete on public.docs for each row execute function public._uu_bildir();`);
  const veri = tohum();
  delete veri['kullanicilar/u-yon'].data.eposta;
  const satirlar = Object.keys(veri).map(k => [k.slice(0, k.lastIndexOf('/')), k.slice(k.lastIndexOf('/') + 1), JSON.stringify(veri[k].data)]);
  for (let i = 0; i < satirlar.length; i += 500){
    const p = satirlar.slice(i, i + 500);
    await db.query('insert into public.docs (col, id, data) values ' + p.map((_, j) => '($' + (j * 3 + 1) + ',$' + (j * 3 + 2) + ',$' + (j * 3 + 3) + ')').join(','), p.flat());
  }
  const tek = async (sql, p) => (await db.query(sql, p)).rows[0];
  havuz = new Pool({ database: VT, max: 6 });
  const dinleyici = new Client({ database: VT });
  await dinleyici.connect();
  await dinleyici.query('listen ozerp_uu');
  dinleyici.on('notification', n => { try { degisiklik(JSON.parse(n.payload)); } catch (e){} });

  const sunucu = await statikSunucu();
  const adres = 'http://127.0.0.1:' + sunucu.address().port + '/?bulut=1&test=1';
  const tarayici = await chromium.launch();
  const sayfalar = [];
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS', 'access-control-expose-headers': 'content-range' };
  async function ac(kim, { oturumId } = {}){
    const eposta = KULLANICILAR[kim] || kim, simdi = Math.floor(Date.now() / 1000);
    const oturum = { access_token: jwt({ sub: 'k-' + kim, email: eposta, role: 'authenticated', aud: 'authenticated', iat: simdi, exp: simdi + 3600 }),
      token_type: 'bearer', expires_in: 3600, expires_at: simdi + 3600, refresh_token: 'yenile-' + kim, user: kullaniciNesnesi(eposta, 'k-' + kim) };
    const ctx = await tarayici.newContext({ viewport: { width: 1400, height: 1000 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' });
    // oturum yalnız ilk açılışta hazır (çıkış yapıp yenileyince giriş ekranı gelmeli)
    await ctx.addInitScript(([anahtar, deger, oid]) => {
      if (sessionStorage.getItem('__uu')) return;
      sessionStorage.setItem('__uu', '1'); localStorage.setItem(anahtar, deger); if (oid) sessionStorage.setItem('ozerp_oturum_v1', oid);
    }, ['sb-' + SUPA_HOST.split('.')[0] + '-auth-token', JSON.stringify(oturum), oturumId || '']);
    await ctx.route('**/*', async route => {
      const r = route.request(), u = new URL(r.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (u.hostname === SUPA_HOST){
        if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: Object.assign({ 'access-control-allow-headers': r.headers()['access-control-request-headers'] || '*' }, CORS) });
        let govde = null; try { govde = r.postData() ? JSON.parse(r.postData()) : null; } catch (e){}
        const istek = { method: r.method(), url: u, headers: r.headers(), body: govde };
        const y = u.pathname.startsWith('/rest/v1/') ? await rest(istek) : u.pathname.startsWith('/auth/v1/') ? auth(istek) : { status: 404, body: {} };
        return route.fulfill({ status: y.status, headers: Object.assign({ 'content-type': 'application/json' }, CORS, y.headers || {}), body: y.status === 204 || !('body' in y) ? '' : JSON.stringify(y.body) });
      }
      if (u.hostname === 'cdn.jsdelivr.net' && /supabase-js/.test(u.pathname)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(SUPABASE_JS, 'utf8') });
      return route.fulfill({ status: 200, body: '' }); // yazı tipi vb. dış kaynaklar
    });
    await ctx.routeWebSocket(/\/realtime\/v1\//, canli);
    const p = await ctx.newPage();
    const s = { kim, p, ctx, hatalar: [] };
    p.on('pageerror', e => s.hatalar.push(e.message));
    // "sayfadan ayrılınsın mı?" (örnek veride şirket ayarları boş, Tanımlar kaydedilmemiş sayılır): kişi gibi "ayrıl" denir
    p.on('dialog', d => (d.type() === 'beforeunload' ? d.accept() : d.dismiss()).catch(() => {}));
    await p.goto(adres);
    sayfalar.push(s);
    return s;
  }
  const hazir = s => s.p.waitForFunction(() => window.__ozerp && window.__ozerp.state().config && window.__ozerp.state().kullanicilar.length, null, { timeout: 30000 });
  const hesapla = (s, ifade) => s.p.evaluate(x => window.__ozerp.hesapla(x), ifade);
  const durum = s => s.p.evaluate(() => { const st = window.__ozerp.state(); return { personel: st.personel, giderler: st.giderler, faturalar: st.faturalar, teklifler: st.teklifler, uretim: st.uretim, kasa: st.odemeler, gecmis: st.islemGecmisi }; });

  console.log('1. Betik kurulmadan (eski düzen)');
  const yon0 = await ac('yon', { oturumId: 'u-yon' });
  await hazir(yon0);
  dogrula(await hesapla(yon0, 'sunucuYetki === null && supabaseModu'), 'betik yokken eski düzen (sunucuYetki boş, Supabase modu)');
  await hesapla(yon0, "gitSekme('kullanicilar')");
  await yon0.p.waitForSelector('#sunucuYetkiIcerik #benimEpostamBtn', { timeout: 10000 });
  dogrula(/Kapalı/.test(await yon0.p.textContent('#sunucuYetkiIcerik')), 'Kullanıcılar: "Sunucu yetkisi: Kapalı" ve adımlar görünür');
  dogrula(await yon0.p.isDisabled('#yetkiBetikKopyala'), 'yöneticinin e-postası yokken betik kopyalanamaz');
  await ekran(yon0, 'kullanicilar-kapali');
  await yon0.p.click('#benimEpostamBtn');
  dogrula(await bekle(async () => (await tek("select data->>'eposta' e from docs where col = 'kullanicilar' and id = 'u-yon'")).e === 'yon@ornek.test'), '"Benim kaydıma yaz" yöneticinin e-postasını kaydeder');
  await yon0.p.waitForSelector('#yetkiBetikKopyala:not([disabled])', { timeout: 10000 });
  dogrula(await bekle(() => hesapla(yon0, '_yetkiBetigi.length > 1000')), 'betik programın yanından okunup kopyalanmaya hazır');
  dogrula(await bekle(async () => (await durum(yon0)).personel.some(x => x.netMaasTL > 0)), 'eski düzende maaşlar personel kaydında');
  await yon0.ctx.close();

  console.log('2. Betik kuruldu');
  await db.query(KURULUM);
  dogrula((await tek("select count(*)::int n from docs where col = 'personelOzel'")).n > 0, 'kurulum maaşları ayırdı');

  console.log('3. Operatör');
  const ope = await ac('ope');
  await hazir(ope);
  dogrula(await hesapla(ope, "sunucuYetki && sunucuYetki.rol === 'Operatör'"), 'operatör e-postasıyla tanındı');
  dogrula(!(await ope.p.evaluate(() => document.getElementById('userGateOverlay').classList.contains('open'))), 'kullanıcı seçme / parola ekranı çıkmaz');
  dogrula(/Operatör Kişi/.test(await ope.p.textContent('#activeUserBox')), 'üstte operatörün adı yazar');
  let d = await durum(ope);
  dogrula(d.personel.length > 0 && d.personel.every(x => x.netMaasTL == null && x.isverenMaliyetTL == null && x.telefon == null && x.dogumTarihi == null), 'operatöre maaş, telefon, doğum tarihi gelmez (' + d.personel.length + ' personel)');
  dogrula(!d.giderler.length && !d.faturalar.length && !(d.kasa || []).length && !d.teklifler.length, 'operatöre gider, fatura, ödeme, teklif gelmez');
  dogrula(d.gecmis.length > 0 && d.gecmis.every(g => /-genel-/.test(g._kova)), 'operatör yalnız genel işlem geçmişini görür');
  dogrula(await hesapla(ope, "!sekmeIzinli('kasabanka') && sekmeIzinli('uretim')"), 'menü rolün sayfalarını gösterir');
  // kayıt ekleme: geçmiş satırı sunucuda, adı oturumdan
  const yeniId = await hesapla(ope, "kayitEkle('uretim', { tarih: todayISO(), adet: 7, not_: 'uu' }).then(function(r){ return r.id; })");
  dogrula(!!(await bekle(async () => tek('select 1 from docs where col = $1 and id = $2', ['uretim', yeniId]))), 'operatörün eklediği üretim kaydı sunucuda');
  const gs = await bekle(async () => tek("select id, data->>'alan' alan, s.value s from docs, jsonb_each(data->'kayitlar') s where col = 'islemGecmisi' and s.value->>'kayitId' = $1", [yeniId]));
  dogrula(gs && gs.alan === 'genel' && gs.s.kullanici === 'Operatör Kişi' && gs.s.islem === 'Ekleme', 'işlem geçmişi sunucuda yazıldı (genel, Operatör Kişi): ' + JSON.stringify(gs && { alan: gs.alan, kullanici: gs.s.kullanici }));
  dogrula(await bekle(async () => (await durum(ope)).gecmis.some(g => g.kayitId === yeniId)), 'geçmiş satırı canlı bildirimle ekrana geldi');
  // sunucunun reddettiği yazmalar programa hata olarak döner
  const red = await hesapla(ope, "hamDb.doc('giderler/uu1').set({ tutar: 1 }).then(function(){ return 'yazıldı'; }, function(e){ return dbErrMsg(e); })");
  dogrula(/yetkiniz yok/.test(red), 'operatör gider yazamaz, mesaj: ' + red);
  dogrula(!(await tek("select 1 x from docs where col = 'giderler' and id = 'uu1'")), 'reddedilen gider sunucuda yok');
  const silRed = await hesapla(ope, "hamDb.doc('uretim/" + yeniId + "').delete().then(function(){ return 'silindi'; }, function(e){ return e.code + ' ' + dbErrMsg(e); })");
  dogrula(/^42501 .*silme yetkiniz yok/.test(silRed), 'silme yetkisi olmayan silemez, sessiz geçmez: ' + silRed);
  dogrula(!!(await tek('select 1 x from docs where col = $1 and id = $2', ['uretim', yeniId])), 'silinemeyen kayıt sunucuda duruyor');
  dogrula(await bekle(async () => (await durum(ope)).uretim.some(x => x.id === yeniId)), 'silinemeyen kayıt ekrana geri geldi');
  // başkasının yazdığı: üretim gelir, gider gelmez
  await db.query("insert into docs values ('uretim', 'uu-dis', '{\"adet\":3,\"tarih\":\"2026-12-10\"}'), ('giderler', 'uu-dis', '{\"tutar\":9,\"tarih\":\"2026-12-10\"}')");
  dogrula(await bekle(async () => (await durum(ope)).uretim.some(x => x.id === 'uu-dis')), 'başkasının üretim kaydı canlı geldi');
  await uyu(600);
  dogrula(!(await durum(ope)).giderler.length, 'başkasının gider kaydı operatöre gelmedi');

  console.log('4. Muhasebe');
  const muh = await ac('muh');
  await hazir(muh);
  const ozel = (await tek("select data from docs where col = 'personelOzel' and id = 'p1'")).data;
  d = await durum(muh);
  const p1 = d.personel.find(x => x.id === 'p1');
  dogrula(p1 && p1.netMaasTL === ozel.netMaasTL && p1.telefon === '0555 000 00 01' && p1.ad, 'muhasebe personeli maaşı ve telefonuyla görür (birleştirilmiş): ' + (p1 && p1.netMaasTL));
  dogrula(d.teklifler.length > 0, 'muhasebe teklifleri görür');
  await hesapla(muh, "db.collection('personel').doc('p1').update({ netMaasTL: 55555, telefon: '0532 111 11 11' })");
  dogrula(await bekle(async () => (await tek("select data from docs where col = 'personelOzel' and id = 'p1'")).data.netMaasTL === 55555), 'maaş değişikliği personelOzel\'e yazıldı');
  dogrula((await tek("select data from docs where col = 'personelOzel' and id = 'p1'")).data.telefon === '0532 111 11 11', 'telefon değişikliği personelOzel\'e yazıldı');
  const kp1 = (await tek("select data from docs where col = 'personel' and id = 'p1'")).data;
  dogrula(!kp1.netMaasTL && !kp1.telefon, 'personel kaydında maaş ve telefon yok');
  await uyu(800);
  const mp1 = (await durum(muh)).personel.find(x => x.id === 'p1');
  dogrula(mp1.netMaasTL === 55555 && mp1.telefon === '0532 111 11 11', 'canlı bildirimden sonra da ekranda yeni maaş ve telefon');
  const pg = await bekle(async () => tek("select data->>'alan' alan from docs, jsonb_each(data->'kayitlar') s where col = 'islemGecmisi' and s.value->>'kayitId' = 'p1' and s.value->>'ayrinti' like '%55555%'"));
  dogrula(pg && pg.alan === 'para', 'maaş değişikliğinin geçmişi para alanında: ' + (pg && pg.alan));
  await uyu(600);
  dogrula(!(await durum(ope)).gecmis.some(g => /55555/.test(g.ayrinti || '')), 'operatöre maaş geçmişi gelmedi');
  const op1 = (await durum(ope)).personel.find(x => x.id === 'p1');
  dogrula(op1.netMaasTL == null && op1.telefon == null, 'operatörün ekranında maaş ve telefon hâlâ yok');

  console.log('5. Ayar değişikliği tek satırda birleşir');
  await hesapla(ope, "db.collection('config').doc('genel').update({ uuDeneme: 'bir' })");
  await bekle(async () => (await durum(ope)).gecmis.some(g => g.koleksiyon === 'config' && /bir/.test(g.ayrinti || '')));
  await hesapla(ope, "db.collection('config').doc('genel').update({ uuDeneme: 'iki' })");
  await bekle(async () => (await durum(ope)).gecmis.some(g => g.koleksiyon === 'config' && /iki/.test(g.ayrinti || '')));
  const ayarSatir = (await db.query("select s.value->>'ayrinti' a from docs, jsonb_each(data->'kayitlar') s where col = 'islemGecmisi' and s.value->>'koleksiyon' = 'config' and s.value->>'kullanici' = 'Operatör Kişi'")).rows;
  dogrula(ayarSatir.length === 1 && /iki/.test(ayarSatir[0].a), 'operatörün iki ayar değişikliği tek satır: ' + JSON.stringify(ayarSatir));
  const korumali = await hesapla(ope, "hamDb.doc('config/genel').update({ rolIzinleri: {} }).then(function(){ return 'yazıldı'; }, function(e){ return dbErrMsg(e); })");
  dogrula(/yalnız yönetici/.test(korumali), 'operatör rol yetkilerini değiştiremez: ' + korumali);

  console.log('6. E-postası tanımsız kişi');
  const yab = await ac('yabanci');
  await yab.p.waitForSelector('#girisTanimsiz', { state: 'visible', timeout: 20000 });
  dogrula(/kimse@ornek\.test/.test(await yab.p.textContent('#girisTanimsiz')), '"Kullanıcı tanımlı değil" ekranı e-postayı gösterir');
  await ekran(yab, 'tanimsiz');
  await db.query("insert into docs values ('kullanicilar', 'u-uu', '{\"ad\":\"Yeni Gelen\",\"rol\":\"Kalite\",\"eposta\":\"kimse@ornek.test\"}')");
  await yab.p.click('#girisTanimsizTekrar');
  await hazir(yab);
  dogrula(await hesapla(yab, "sunucuYetki.id === 'u-uu' && aktifRol() === 'Kalite'"), 'yönetici e-postayı ekleyince "Tekrar dene" ile girer');
  d = await durum(yab);
  dogrula(d.faturalar.length > 0 && !d.giderler.length, 'kalite faturaları görür, giderleri görmez');

  console.log('7. Yönetici');
  const yon = await ac('yon');
  await hazir(yon);
  await hesapla(yon, "gitSekme('kullanicilar')");
  await yon.p.waitForSelector('#sunucuYetkiBlok:not([style*="none"])', { timeout: 10000 });
  dogrula(/Açık/.test(await yon.p.textContent('#sunucuYetkiIcerik')), 'Kullanıcılar: "Sunucu yetkisi: Açık"');
  await ekran(yon, 'kullanicilar-acik');
  dogrula(!(await yon.p.$('[data-kupw]')), 'sunucu yetkisinde "Parola belirle" düğmesi yok');
  dogrula(/✉ ope@ornek\.test/.test(await yon.p.textContent('#kullaniciListe')), 'listede e-postalar görünür');
  d = await durum(yon);
  dogrula(d.giderler.length > 0 && d.personel.find(x => x.id === 'p1').netMaasTL === 55555, 'yönetici her şeyi görür');
  dogrula(d.gecmis.some(g => g.koleksiyon === 'config' && g.kullanici === 'Operatör Kişi'), 'yönetici operatörün ayar geçmişini görür');
  // kullanıcı formu: e-posta zorunlu biçim, tekil
  await yon.p.click('[data-kuduz="u-kal"]');
  await ekran(yon, 'kullanici-formu');
  await yon.p.fill('#kuEposta', 'ope@ornek.test');
  await yon.p.click('#formKaydet');
  dogrula(/başka bir kullanıcıda/.test(await yon.p.textContent('#pwMsg')), 'aynı e-posta iki kullanıcıya yazılamaz');
  await yon.p.fill('#kuEposta', 'Kalite2@Ornek.test');
  await yon.p.click('#formKaydet');
  dogrula(await bekle(async () => (await tek("select data->>'eposta' e from docs where col = 'kullanicilar' and id = 'u-kal'")).e === 'kalite2@ornek.test'), 'yönetici e-postayı değiştirir (küçük harfe çevrilir)');
  // çıkış: Supabase oturumu kapanır, giriş ekranı gelir
  await yon.p.click('#kullaniciDegistirBtn');
  await yon.p.waitForSelector('#girisNormal', { state: 'visible', timeout: 15000 });
  dogrula(true, 'çıkış Supabase giriş ekranına döner');

  console.log('8. Açıkken e-postası kaldırılan kişi');
  let istek = 0;
  ope.p.on('request', r => { if (r.url().includes(SUPA_HOST)) istek++; });
  await db.query("update docs set data = data || '{\"eposta\":\"\"}' where col = 'kullanicilar' and id = 'u-ope'");
  await hesapla(ope, "kayitEkle('uretim', { tarih: todayISO(), adet: 1 }).catch(function(){})").catch(() => {});
  await ope.p.waitForSelector('#girisTanimsiz', { state: 'visible', timeout: 15000 }).catch(() => {});
  dogrula(await ope.p.isVisible('#girisTanimsiz'), 'ilk reddedilen yazmadan sonra "Kullanıcı tanımlı değil" ekranı');
  await uyu(1500);
  dogrula(istek < 60, 'reddedilen yazmalar döngüye girmez (' + istek + ' istek)');

  console.log('9. Kurulumdan önceki yedeği geri yükleme');
  // gece yedeği / taşıma dosyası: kullanıcılarda e-posta yok, maaş ve telefon personel kaydında, işlem geçmişi eski düzende
  const eskiVeri = tohum();
  const eskiDosya = { surum: 'OzERP-tasima-1', tarih: '2026-10-01T03:30:00+03:00', belgeler: Object.keys(eskiVeri).map(k => ({ col: k.slice(0, k.lastIndexOf('/')), id: k.slice(k.lastIndexOf('/') + 1), data: eskiVeri[k].data })) };
  eskiDosya.belgeler.filter(b => b.col === 'kullanicilar').forEach(b => { delete b.data.eposta; });
  eskiDosya.belgeler.push({ col: 'uretim', id: 'uu-yedek-son', data: { tarih: '2026-10-01', adet: 1 } }); // son paket yazıldı mı
  const yon2 = await ac('yon');
  await hazir(yon2);
  await hesapla(yon2, "gitSekme('veri')");
  await yon2.p.waitForSelector('#tasimaDosya', { state: 'attached', timeout: 10000 });
  await yon2.p.setInputFiles('#tasimaDosya', { name: 'ozerp-tasima-2026-10-01.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(eskiDosya)) });
  await yon2.p.waitForSelector('#confirmOverlay.open', { timeout: 10000 });
  dogrula(/yetki\.sql/.test(await yon2.p.textContent('#confirmMsg')), 'onay: eski işlem geçmişi için betiğin yeniden çalıştırılması söylenir');
  await yon2.p.click('#confirmOnayla');
  const kul = async id => (await tek("select data from docs where col = 'kullanicilar' and id = $1", [id])).data;
  dogrula(await bekle(async () => (await kul('u-pla')).eposta === 'pla@ornek.test' && !('parolaHash' in await kul('u-ope')), 20000), 'yedek yüklendi, e-postalar korundu, parola izi gelmedi');
  dogrula((await kul('u-yon')).eposta === 'yon@ornek.test' && (await kul('u-kal')).eposta === 'kalite2@ornek.test', 'yöneticinin ve sonradan değişen e-posta korunur');
  // dosyadaki her belge yazılana kadar (500'lük paketler)
  dogrula(await bekle(async () => (await tek("select count(*)::int n from docs where col = 'uretim' and id = 'uu-yedek-son'")).n === 1, 20000), 'dosyanın tamamı yüklendi');
  const yp1 = (await tek("select data from docs where col = 'personel' and id = 'p1'")).data;
  const yoz1 = (await tek("select data from docs where col = 'personelOzel' and id = 'p1'")).data;
  dogrula(!('netMaasTL' in yp1) && !('telefon' in yp1) && yoz1.netMaasTL === eskiVeri['personel/p1'].data.netMaasTL && yoz1.telefon === '0555 000 00 01',
    'yedekteki maaş ve telefon yine personelOzel\'e ayrılır: ' + JSON.stringify(yoz1));
  await yon2.p.waitForFunction(() => window.__ozerp && window.__ozerp.state().config && window.__ozerp.state().kullanicilar.length && window.__ozerp.hesapla("sunucuYetki && sunucuYetki.rol === 'Yönetici'"), null, { timeout: 30000 });
  dogrula(true, 'yüklemeden sonra sayfa yenilendi, yönetici yine tanındı');
  const sat2 = await ac('pla');
  await hazir(sat2);
  dogrula(await hesapla(sat2, "sunucuYetki && sunucuYetki.rol === 'Planlama'"), 'yüklemeden sonra öbür kullanıcılar da girer');

  for (const s of sayfalar) s.hatalar.forEach(h => dogrula(false, s.kim + ' sayfa hatası: ' + h));
  await tarayici.close();
  sunucu.close();
  await dinleyici.end(); await havuz.end(); await db.end();
  console.log('\n' + (say - hatalar.length) + ' / ' + say + ' denetim geçti');
  if (hatalar.length){ console.log('BAŞARISIZ:\n - ' + hatalar.join('\n - ')); process.exit(1); }
}
main().catch(e => { console.error(e); process.exit(1); });
