// r502 sunucu yetkisi uçtan uca testi: program tarayıcıda Supabase moduyla (?bulut=1) ve gerçek supabase-js ile açılır. Supabase'in
// REST (PostgREST), giriş (auth) ve canlı bildirim (realtime) uçları burada küçük bir taklitle yanıtlanır; arkasında gerçek PostgreSQL ve
// supabase/yetki.sql çalışır. Asıl soru: betik kurulunca ve geri alınınca kimse dışarıda kalıyor mu? Her rol betikten önce girer, betik
// sayfalar açıkken kurulur, sonra herkes yeniler; yeni giriş, bağlanmamış hesap, ortak hesap ve geri alma da denenir.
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
const { tohum, KULLANICILAR, PAROLA } = require('./tohum');

const KOK = path.join(__dirname, '..', '..');
// İç işlevler testten çağrılabilsin diye sayfaya yalnız burada bir kanca eklenir
const KANCA = 'function testKancasiKur(){', HTML = fs.readFileSync(path.join(KOK, 'index.html'), 'utf8').replace(KANCA, 'window.__ozerp = { hesapla: function(x){ return eval(x); } };\n  ' + KANCA);
const KURULUM = fs.readFileSync(path.join(KOK, 'supabase', 'yetki.sql'), 'utf8');
const GERI_AL = fs.readFileSync(path.join(KOK, 'supabase', 'yetki-geri-al.sql'), 'utf8');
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
async function oturumla(claims, fn, basliklar){
  const c = await havuz.connect();
  try {
    await c.query('begin');
    await c.query('set local role ' + (['authenticated', 'service_role'].includes(claims.role) ? claims.role : 'anon'));
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    if (basliklar) await c.query("select set_config('request.headers', $1, true)", [JSON.stringify(basliklar)]);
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
    return await oturumla(claims, c => yol.startsWith('rpc/') ? rpc(c, yol.slice(4), istek.body || {}) : tablo(c, yol, istek), istek.headers);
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
  for (const [k, v] of q) {
    if ((k === 'col' || k === 'id') && v.startsWith('eq.')){ deger.push(v.slice(3)); kosul.push(k + ' = $' + deger.length); }
    else if (k === 'id' && v.startsWith('in.(')){ deger.push(v.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, ''))); kosul.push('id = any ($' + deger.length + ')'); }
    else if (k === 'data->>_s'){ if (v === 'is.null') kosul.push("data->>'_s' is null"); else { deger.push(v.replace(/^eq\./, '')); kosul.push("data->>'_s' = $" + deger.length); } }
  }
  const where = kosul.length ? ' where ' + kosul.join(' and ') : '';
  const secim = (q.get('select') || 'col,id,data').split(',').map(x => x.trim()).filter(x => ['col', 'id', 'data', 'xmin'].includes(x));
  const sec = r => { const o = {}; secim.forEach(k => { o[k] = r[k]; }); return o; };
  if (istek.method === 'GET'){
    const sira = (q.get('order') || '').split(',').filter(Boolean).map(o => { const [k, y] = o.split('.'); if (!['col', 'id'].includes(k)) throw { http: { status: 400, body: { message: 'sıra' } } }; return k + (y === 'desc' ? ' desc' : ''); });
    const off = parseInt(q.get('offset') || '0', 10) || 0, lim = q.get('limit') ? parseInt(q.get('limit'), 10) : null;
    const r = await c.query('select col, id, data, xmin::text from public.docs' + where + (sira.length ? ' order by ' + sira.join(', ') : '') + ' offset ' + off + (lim != null ? ' limit ' + lim : ''), deger);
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
  if (istek.method === 'PATCH'){
    deger.push(JSON.stringify(istek.body.data));
    const r = await c.query('update public.docs set data = $' + deger.length + where + ' returning col, id, data', deger);
    return /return=representation/.test(prefer) ? { status: 200, body: r.rows.map(sec) } : { status: 204 };
  }
  if (istek.method === 'DELETE'){
    const r = await c.query('delete from public.docs' + where + ' returning col, id, data', deger);
    return /return=representation/.test(prefer) ? { status: 200, body: r.rows.map(sec) } : { status: 204 };
  }
  throw { http: { status: 405, body: { message: istek.method } } };
}
const SIFRE = 'giris-sifresi';
function oturumNesnesi(eposta){
  const simdi = Math.floor(Date.now() / 1000), sub = 'h-' + eposta;
  return { access_token: jwt({ sub, email: eposta, role: 'authenticated', aud: 'authenticated', iat: simdi, exp: simdi + 36000 }), token_type: 'bearer', expires_in: 36000, expires_at: simdi + 36000, refresh_token: 'y-' + eposta, user: kullaniciNesnesi(eposta, sub) };
}
function auth(istek){
  const yol = istek.url.pathname.replace(/^\/auth\/v1\//, '');
  if (yol === 'logout') return { status: 204 };
  const c = jwtCoz(String(istek.headers.authorization || '').replace(/^Bearer /i, ''));
  if (yol.startsWith('token') && istek.body && istek.body.email && istek.body.password === SIFRE) return { status: 200, body: oturumNesnesi(istek.body.email.toLowerCase()) };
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
      if (y === '/index.html') return res.end(HTML);
      fs.createReadStream(f).pipe(res);
    });
    s.listen(0, '127.0.0.1', () => coz(s));
  });
}

async function main(){
  // Veritabanı: Supabase taklidi + örnek veri. İki kişinin hesabı bağlanmamış: programdan bağlanacak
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
  ['u-kal', 'u-sat'].forEach(id => { delete veri['kullanicilar/' + id].data.epostalar; });
  const satirlar = Object.keys(veri).map(k => [k.slice(0, k.lastIndexOf('/')), k.slice(k.lastIndexOf('/') + 1), JSON.stringify(veri[k].data)]);
  for (let i = 0; i < satirlar.length; i += 500){
    const p = satirlar.slice(i, i + 500);
    await db.query('insert into public.docs (col, id, data) values ' + p.map((_, j) => '($' + (j * 3 + 1) + ',$' + (j * 3 + 2) + ',$' + (j * 3 + 3) + ')').join(','), p.flat());
  }
  await db.query('insert into auth.users (email, last_sign_in_at) select x, now() from unnest($1::text[]) x', [Object.values(KULLANICILAR).filter(x => !/^kimse/.test(x))]);
  const tek = async (sql, p) => (await db.query(sql, p)).rows[0];
  const belge = async yol => ((await tek("select data from docs where col || '/' || id = $1", [yol])) || {}).data;
  havuz = new Pool({ database: VT, max: 10 });
  const dinleyici = new Client({ database: VT });
  await dinleyici.connect(); await dinleyici.query('listen ozerp_uu');
  dinleyici.on('notification', n => { try { degisiklik(JSON.parse(n.payload)); } catch (e){} });

  const sunucu = await statikSunucu(), adres = 'http://127.0.0.1:' + sunucu.address().port + '/?bulut=1', tarayici = await chromium.launch(), sayfalar = [];
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS', 'access-control-expose-headers': 'content-range' };
  // hesap: cihazda açık olan e-posta hesabı; null ise e-posta girişi ekranı gelir
  async function cihaz(hesap){
    const ctx = await tarayici.newContext({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: EKRAN ? 2 : 1, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' });
    if (hesap) await ctx.addInitScript(([k, d]) => { if (location.protocol !== 'about:' && !localStorage.getItem('__uu')){ localStorage.setItem('__uu', '1'); localStorage.setItem(k, d); } }, ['sb-' + SUPA_HOST.split('.')[0] + '-auth-token', JSON.stringify(oturumNesnesi(KULLANICILAR[hesap] || hesap))]);
    await ctx.route('**/*', async route => {
      const r = route.request(), u = new URL(r.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (u.hostname === SUPA_HOST){
        if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: Object.assign({ 'access-control-allow-headers': r.headers()['access-control-request-headers'] || '*' }, CORS) });
        let govde = null; try { govde = r.postData() ? JSON.parse(r.postData()) : null; } catch (e){}
        const istek = { method: r.method(), url: u, headers: r.headers(), body: govde };
        const y = u.pathname.startsWith('/rest/v1/') ? await rest(istek) : u.pathname.startsWith('/auth/v1/') ? auth(istek) : { status: 404, body: {} };
        return route.fulfill({ status: y.status, headers: Object.assign({ 'content-type': 'application/json' }, CORS, y.headers || {}), body: y.status === 204 || !('body' in y) ? '' : JSON.stringify(y.body) }).catch(() => {});
      }
      if (u.hostname === 'cdn.jsdelivr.net' && /supabase-js/.test(u.pathname)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(SUPABASE_JS, 'utf8') });
      return route.fulfill({ status: 200, body: '' }); // yazı tipi vb. dış kaynaklar
    });
    await ctx.routeWebSocket(/\/realtime\/v1\//, canli);
    const p = await ctx.newPage(), s = { hesap, p, ctx, hatalar: [] };
    p.on('pageerror', e => s.hatalar.push(e.message));
    p.on('dialog', d => (d.type() === 'beforeunload' ? d.accept() : d.dismiss()).catch(() => {}));
    s.yap = x => p.evaluate(x => window.__ozerp.hesapla(x), x);
    // Ekranda ne var: giris (e-posta) | bagsiz | kim ("Kim kullanıyor?") | icerde
    s.ekran = () => p.waitForFunction(() => { if (!window.__ozerp || document.getElementById('acilisEkrani') && !document.querySelector('#girisOverlay.open')) return false;
      if (document.querySelector('#girisOverlay.open')) return document.getElementById('girisBagsiz').style.display === 'flex' ? 'bagsiz' : 'giris';
      if (document.querySelector('#userGateOverlay.open')) return 'kim'; return window.__ozerp.hesapla('state.kullanicilar.length && state.config && aktifKullaniciAdi()') ? 'icerde' : false; }, null, { timeout: 30000 }).then(h => h.jsonValue());
    s.ekranOl = async (e, ms) => { let x; await bekle(async () => (x = await s.ekran().catch(() => '')) === e, ms || 15000); return x; }; // tıklamadan sonra önceki ekran bir an daha durur
    s.kisiler = () => p.evaluate(() => [...document.querySelectorAll('#userGateList [data-gateuser]')].map(b => b.dataset.gateuser).sort().join());
    s.sec = async (id, hatirla = true) => { await p.click('[data-gateuser="' + id + '"]'); await p.fill('#gatePw1', PAROLA); if (!hatirla) await p.uncheck('#gateHatirla'); await p.click('#gateGirisBtn'); return s.ekranOl('icerde'); };
    s.yenile = async () => { await p.reload(); return s.ekran(); };
    s.bekle = (x, ms) => bekle(() => s.yap(x).catch(() => false), ms);
    sayfalar.push(s); await p.goto(adres); return s;
  }
  const HERKES = 'u-kal,u-muh,u-ope,u-ope2,u-pla,u-sat,u-ust,u-yon,u-yon2';
  const ROL = { yon: 'u-yon', pla: 'u-pla', ope: 'u-ope', kal: 'u-kal', muh: 'u-muh', sat: 'u-sat', usta: 'u-ust', tablet: 'u-ope2' }, C = {};

  console.log('1. Betikten önce: herkes bugünkü gibi girer');
  await Promise.all(Object.keys(ROL).map(async h => {
    const c = C[h] = await cihaz(h);
    dogrula(await c.ekran() === 'kim' && await c.kisiler() === HERKES, h + ': "Kim kullanıyor?" herkesi listeler');
    dogrula(await c.sec(ROL[h]) === 'icerde' && await c.yap('sunucuYetki === null'), h + ': parolasıyla girer, sunucu yetkisi kapalı');
  }));
  const Y = C.yon;
  dogrula(!!(await bekle(async () => (await belge('kullanicilar/u-kal')).hesaplar && (await belge('kullanicilar/u-sat')).hesaplar)), 'girenlerin hesabı kendi kaydında görünür');
  let durdu = ''; await db.query(KURULUM).catch(async e => { durdu = e.message; await db.query('rollback'); });
  dogrula(/Kaliteci, Satışçı/.test(durdu) && /hiçbir şey değişmedi/.test(durdu), 'bağlanmamış kişi varken betik kurulmaz');
  await Y.yap("gitSekme('kullanicilar')"); await Y.p.waitForSelector('#hesapBagla');
  dogrula(/kapalı/.test(await Y.p.textContent('#sunucuYetkisi')) && !(await Y.p.$('#betikKopyala')), 'yönetici: "kapalı", betik henüz verilmez'); await ekran(Y, 'kapali');
  await Y.p.click('#hesapBagla'); await Y.p.waitForSelector('#confirmOverlay.open');
  dogrula(/kal@ornek\.test → Kaliteci \(Kalite\)/.test(await Y.p.textContent('#confirmOverlay')), 'bağlamadan önce kimin hangi yetkiyi alacağı yazar'); await ekran(Y, 'bagla');
  await Y.p.click('#confirmOverlay.open .btn:has-text("Bağla")');
  await Y.p.waitForSelector('#betikKopyala', { timeout: 10000 }).catch(() => {}); await ekran(Y, 'hazir');
  dogrula(JSON.stringify([(await belge('kullanicilar/u-kal')).epostalar, (await belge('kullanicilar/u-yon')).epostalar]) === '[["kal@ornek.test"],[" Yon@Ornek.test ","yon@ornek.test"]]' && !!(await Y.p.$('#betikKopyala')), 'hesaplar bağlanınca betik verilir: ' + JSON.stringify([(await belge('kullanicilar/u-kal')).epostalar, (await belge('kullanicilar/u-yon')).epostalar]));
  dogrula(await Y.bekle('_yetkiBetigi && _yetkiBetigi.length > 1000'), 'betik kopyalanmaya hazır');
  dogrula(/yalnız yönetici/.test(await C.ope.yap("db.collection('kullanicilar').doc('u-ope').update({ epostalar: ['yon@ornek.test'] }).then(function(){ return 'yazıldı'; }, dbErrMsg)")), 'başkası kendine hesap bağlayamaz');

  console.log('2. Betik, sayfalar açıkken kurulur');
  const O2 = h => C[h].yap("(function(){ var p = state.config.kapasitePlan || {}, u = (p.urunler || [])[0] || {}; return JSON.stringify([u.cevrimSn, u.degisken === undefined ? null : u.degisken, (p.giderler || []).length]); })()");
  const maas = (await belge('personel/p1')).netMaasTL;
  await db.query(KURULUM);
  await Promise.all(Object.keys(ROL).map(async h => { dogrula(await C[h].bekle('!!sunucuYetki', 15000), h + ': açık sayfa yeni düzene kendiliğinden geçer'); }));
  dogrula(await C.ope.bekle('!state.giderler.length && !state.faturalar.length && state.uretim.length > 0', 25000), 'operatörün açık sayfasından gider ve fatura kalkar, üretim durur');
  dogrula(await Y.bekle("state.personel.find(function(p){ return p.id === 'p1'; }).netMaasTL === " + maas), 'yöneticinin ekranında maaş durur');
  dogrula(await Y.yap("(state.config.kapasitePlan || {}).giderler.length") === 1, 'yöneticinin ekranında kapasite planı giderleri durur');
  dogrula(await O2('ope') === '[270,null,0]' && await O2('pla') === '[270,4,1]', 'planın süresi herkeste, giderleri yalnız para alanını görende: ' + await O2('ope') + ' ' + await O2('pla'));

  console.log('3. Herkes sayfayı yeniler: kimse dışarıda kalmaz, yeniden parola sorulmaz');
  await Promise.all(Object.keys(ROL).map(async h => {
    const c = C[h], e = await c.yenile();
    dogrula(e === 'icerde' && await c.yap('aktifKullaniciId()') === ROL[h] && await c.yap('!!sunucuYetki'), h + ': yenileyince içeride (' + e + ')');
    dogrula(await c.yap('state.uretim.length > 0 && state.stok.length > 0 && state.isemirleri.length >= 0'), h + ': üretim ve stok kayıtları gelir');
  }));
  const gorur = async h => C[h].yap("[state.teklifler, state.faturalar, state.giderler, state.odemeler].map(function(l){ return l.length ? 1 : 0; }).join('') + (state.personel.some(function(p){ return p.netMaasTL || p.telefon; }) ? 1 : 0) + ((state.config.nakitEsik || ((state.config.kapasitePlan || {}).giderler || []).length) ? 1 : 0)");
  const g = {}; for (const h of Object.keys(ROL)) g[h] = await gorur(h);
  dogrula(JSON.stringify(g) === JSON.stringify({ yon: '111111', pla: '111111', ope: '000000', kal: '110000', muh: '111111', sat: '110000', usta: '000000', tablet: '000000' }), 'teklif, fatura, gider, ödeme, maaş, para ayarı kime geliyor: ' + JSON.stringify(g));

  console.log('4. Kayıt ve geçmiş');
  const O = C.ope, T = C.tablet, M = C.muh;
  const ekle = (c, not) => c.yap("kayitEkle('uretim', { tarih: todayISO(), adet: 7, not_: '" + not + "' }).then(function(r){ return r.id; }, dbErrMsg)");
  const satir = kayit => bekle(async () => tek("select data->>'alan' alan, s.value s from docs, jsonb_each(data->'kayitlar') s where col = 'islemGecmisi' and s.value->>'kayitId' = $1 order by s.value->>'olusturma' desc limit 1", [kayit]));
  const u1 = await ekle(O, 'uu1'), u2 = await ekle(T, 'uu2');
  dogrula(!!(await belge('uretim/' + u1)) && !!(await belge('uretim/' + u2)), 'operatörler üretim kaydı ekler: ' + u1 + ' ' + u2);
  const s1 = await satir(u1), s2 = await satir(u2);
  dogrula(s1 && s1.alan === 'genel' && s1.s.kullanici === 'Operatör Kişi' && s2 && s2.s.kullanici === 'Operatör Öteki', 'geçmişi sunucu yazar, ortak hesapta seçilen kişinin adıyla: ' + JSON.stringify([s1 && s1.s.kullanici, s2 && s2.s.kullanici]));
  dogrula(await O.bekle("state.islemGecmisi.some(function(g){ return g.kayitId === '" + u1 + "'; })"), 'geçmiş satırı ekrana canlı gelir');
  const stokOnce = await O.yap("stokKart('s1').miktar");
  await O.yap("stokHareketi({ stokId: 's1', miktar: 3, tur: 'Düzeltme', aciklama: 'uu' }).then(function(){ return 1; })");
  dogrula(await bekle(async () => (await belge('stok/s1')).miktar === stokOnce + 3) && !!(await tek("select 1 x from docs, jsonb_each(data->'kayitlar') s where col = 'stokHareketleri' and s.value->>'aciklama' = 'uu'")), 'operatörün stok hareketi karta ve hareketlere işlenir');
  const red = await O.yap("hamDb.doc('giderler/uu1').set({ tutar: 1 }).then(function(){ return 'yazıldı'; }, function(e){ return dbErrMsg(e); })");
  dogrula(/yetkiniz yok/.test(red) && !(await belge('giderler/uu1')), 'operatör gider yazamaz: ' + red);
  const silRed = await O.yap("hamDb.doc('uretim/" + u1 + "').delete().then(function(){ return 'silindi'; }, dbErrMsg)");
  dogrula(/silme yetkiniz yok/.test(silRed) && !!(await belge('uretim/' + u1)) && await O.bekle("state.uretim.some(function(u){ return u.id === '" + u1 + "'; })"), 'yetkisiz silme sessiz geçmez, kayıt ekranda durur: ' + silRed);
  const korumali = await O.yap("hamDb.doc('config/genel').update({ rolIzinleri: {} }).then(function(){ return 'yazıldı'; }, dbErrMsg)");
  dogrula(/yalnız yönetici/.test(korumali), 'operatör rol yetkilerini değiştiremez: ' + korumali);
  await db.query("insert into docs values ('uretim', 'uu-dis', '{\"adet\":3,\"tarih\":\"2026-12-10\"}'), ('giderler', 'uu-dis', '{\"tutar\":9,\"tarih\":\"2026-12-10\"}')");
  dogrula(await O.bekle("state.uretim.some(function(u){ return u.id === 'uu-dis'; })") && await O.yap('state.giderler.length') === 0, 'başkasının üretim kaydı canlı gelir, gideri gelmez');
  await M.yap("db.collection('personel').doc('p1').update({ netMaasTL: 55555, telefon: '0532 111 11 11' })");
  dogrula(await M.yap("state.personel.find(function(p){ return p.id === 'p1'; }).netMaasTL") === 55555, 'muhasebe maaşı değiştirir, ekranında hemen görünür');
  const oz = await belge('personelOzel/p1'), pk = await belge('personel/p1');
  dogrula(oz.netMaasTL === 55555 && oz.telefon === '0532 111 11 11' && !('netMaasTL' in pk) && !('telefon' in pk), 'maaş ve telefon yalnız ayrı belgede');
  const ps = await bekle(async () => { const x = await satir('p1'); return x && /55555/.test(x.s.ayrinti) && x; });
  dogrula(ps && ps.alan === 'para' && /55555/.test(ps.s.ayrinti), 'maaş değişikliğinin geçmişi yalnız para alanında: ' + JSON.stringify(ps && [ps.alan, ps.s.ayrinti]));
  dogrula(await Y.bekle("state.personel.find(function(p){ return p.id === 'p1'; }).netMaasTL === 55555"), 'yöneticinin ekranına yeni maaş canlı gelir');
  dogrula(await O.yap("!state.islemGecmisi.some(function(g){ return /55555/.test(g.ayrinti || ''); }) && !state.personel.some(function(p){ return p.netMaasTL || p.telefon; })"), 'operatöre maaş da geçmişi de gelmez');
  await C.pla.yap("configWrite({ nakitEsik: 12345 })"); await C.pla.yap("configWrite({ nakitEsik: 23456 })");
  const as = await bekle(async () => { const r = (await db.query("select data->>'alan' alan, s.value->>'ayrinti' a from docs, jsonb_each(data->'kayitlar') s where col = 'islemGecmisi' and s.value->>'koleksiyon' = 'config' and s.value->>'kullanici' = 'Planlamacı'")).rows; return r.some(x => /23456|23\.456/.test(x.a)) && r; });
  dogrula(as && as.length === 1 && as[0].alan === 'para' && (await belge('configOzel/genel')).nakitEsik === 23456, 'para ayarı ayrı belgede; iki değişikliğin geçmişi tek satır, para alanında: ' + JSON.stringify(as));

  console.log('5. Kim kullanıyor: ortak hesap, başka hesap, yeni çalışan');
  await T.p.click('#kullaniciDegistirBtn'); await T.ekranOl('kim');
  dogrula(await T.kisiler() === 'u-ope,u-ope2' && /tablet@ornek\.test/.test(await T.p.textContent('#userGateHesap')), 'tablette yalnız ortak hesabın kişileri listelenir'); await ekran(T, 'ortak');
  dogrula(await T.sec('u-ope') === 'icerde' && await T.yap('aktifKullaniciAdi()') === 'Operatör Kişi', 'öteki operatör kendi parolasıyla girer');
  await T.p.click('#kullaniciDegistirBtn'); await T.ekranOl('kim'); await T.p.click('#gateHesapCikis');
  dogrula(await T.ekranOl('giris') === 'giris', '"Başka hesapla gir" e-posta girişine götürür');
  await T.p.fill('#girisEposta', 'muh@ornek.test'); await T.p.fill('#girisSifre', SIFRE); await T.p.click('#girisBtn');
  dogrula(await T.ekranOl('kim') === 'kim' && await T.kisiler() === 'u-muh' && await T.sec('u-muh', false) === 'icerde', 'orada kendi hesabıyla giren kişi adını bulur ve girer');
  const N = await cihaz('yabanci');
  dogrula(await N.ekran() === 'bagsiz' && /kimse@ornek\.test/.test(await N.p.textContent('#girisBagsiz')), 'bağlanmamış hesap ne yapacağını söyleyen ekranı görür'); await ekran(N, 'bagsiz');
  await N.p.click('#girisBagsizTekrar'); dogrula(await bekle(async () => /henüz bağlanmamış/.test(await N.p.textContent('#girisMsg'))), 'bağlanmadan "Tekrar dene" söyler');
  await db.query("insert into auth.users (email, last_sign_in_at) values ('kimse@ornek.test', now())");
  await Y.yap("_sunucuHesapZaman = 0; gitSekme('kullanicilar')");
  dogrula(await bekle(async () => /kimse@ornek\.test/.test(await Y.p.textContent('#sunucuYetkisi'))), 'yönetici bağlanmamış hesabı ekranda görür'); await ekran(Y, 'acik');
  await Y.p.click('[data-kuduz="u-ope2"]'); await Y.p.waitForFunction(() => document.activeElement.id === 'kuAd'); await Y.p.fill('#kuEposta', 'tablet@ornek.test, Kimse@Ornek.test'); await ekran(Y, 'form'); await Y.p.click('#formKaydet');
  dogrula(await bekle(async () => ((await belge('kullanicilar/u-ope2')).epostalar || []).includes('kimse@ornek.test')), 'yönetici hesabı kullanıcıya bağlar');
  await N.p.click('#girisBagsizTekrar');
  dogrula(await N.ekranOl('kim') === 'kim' && await N.kisiler() === 'u-ope2' && await N.sec('u-ope2') === 'icerde' && await N.yap('state.uretim.length > 0'), '"Tekrar dene" ile girer');
  await Y.p.click('[data-kuduz="u-yon"]'); await Y.p.waitForFunction(() => document.activeElement.id === 'kuAd'); await Y.p.fill('#kuEposta', 'baska@ornek.test'); await Y.p.click('#formKaydet');
  dogrula(/kaldıramazsınız/.test(await Y.p.textContent('#pwMsg')), 'yönetici kendi hesabını kendi kaydından kaldıramaz'); await Y.p.click('#formIptal');

  console.log('6. Program açıkken yetki değişir');
  await Y.yap("db.collection('kullanicilar').doc('u-kal').update({ rol: 'Muhasebe' })");
  dogrula(await C.kal.bekle("aktifRol() === 'Muhasebe' && state.giderler.length > 0", 15000), 'rolü yükselen kişiye kayıtlar yenilemeden gelir');
  await Y.yap("db.collection('kullanicilar').doc('u-kal').update({ rol: 'Operatör' })");
  dogrula(await C.kal.bekle("aktifRol() === 'Operatör' && !state.giderler.length && !state.faturalar.length && state.uretim.length > 0", 15000), 'rolü düşen kişinin ekranından kayıtlar kalkar');
  await Y.yap("db.collection('kullanicilar').doc('u-ust').update({ epostalar: [] })");
  await bekle(async () => !((await belge('kullanicilar/u-ust')).epostalar || []).length); await C.usta.yap('hamDb.arkadaTazele()'); // uykudan uyanma / bağlantının geri gelmesi
  dogrula(await C.usta.ekranOl('bagsiz') === 'bagsiz', 'hesabı kaldırılan kişinin açık sayfası "bağlı değil" ekranına geçer');
  // Yöneticinin cihazında veri kopyası durur (r479): bağlantısı kaldırılınca kopyayla da açılmamalı
  const Y2 = await cihaz('yon2'); await Y2.ekran();
  dogrula(await Y2.sec('u-yon2') === 'icerde' && await Y2.bekle("_kopyaTam === 'u-yon2' && !_kopyaYaziyor", 20000), 'ikinci yönetici girer, cihazında kopya oluşur');
  dogrula(await Y2.yenile() === 'icerde' && await Y2.yap("!!_kopyaBilgi") && await Y2.bekle('!!sunucuYetki && !veriEski()'), 'yönetici cihazdaki kopyayla açar, sonra sunucuya bağlanır');
  await Y2.p.goto('about:blank'); await Y.yap("db.collection('kullanicilar').doc('u-yon2').update({ epostalar: [] })"); await bekle(async () => !((await belge('kullanicilar/u-yon2')).epostalar || []).length);
  await Y2.p.goto(adres);
  dogrula(await Y2.ekranOl('bagsiz') === 'bagsiz' && await Y2.yap("!kopyaIsareti()"), 'bağlantısı kaldırılan yöneticinin cihazındaki kopya silinir, "bağlı değil" ekranı gelir');
  await Y.yap("db.collection('kullanicilar').doc('u-kal').update({ epostalar: [] })"); await bekle(async () => !((await belge('kullanicilar/u-kal')).epostalar || []).length);
  await ekle(C.kal, 'uu-kal').catch(() => {});
  dogrula(await C.kal.ekranOl('bagsiz') === 'bagsiz' && !(await tek("select 1 x from docs where col = 'uretim' and data->>'not_' = 'uu-kal'")), 'hesabı kaldırılan kişi kayıt eklemeye çalışınca da: kayıt yazılmaz, "bağlı değil" ekranı gelir');

  console.log('7. Geri alma: herkes eskisi gibi girer');
  await Y.yap("db.collection('kullanicilar').doc('u-ust').update({ epostalar: ['usta@ornek.test'] })");
  await db.query(GERI_AL);
  dogrula(await O.bekle('sunucuYetki === null && state.giderler.length > 0', 15000), 'açık sayfa eski düzene kendiliğinden döner');
  await Promise.all(['yon', 'pla', 'ope', 'muh', 'sat', 'usta'].map(async h => {
    const e = await C[h].yenile(); dogrula(e === 'icerde' && await C[h].yap('sunucuYetki === null'), h + ': geri aldıktan sonra içeride, parola sorulmaz (' + e + ')');
  }));
  dogrula(await Y.yap("state.personel.find(function(p){ return p.id === 'p1'; }).netMaasTL") === 55555 && await Y.yap('state.config.nakitEsik') === 23456, 'geri alınca maaş ve para ayarı yerinde');
  const u3 = await ekle(O, 'uu3'); dogrula(!!(await belge('uretim/' + u3)) && !!(await satir(u3)), 'geri alınca kayıt ve geçmiş çalışır');

  for (const s of sayfalar) s.hatalar.forEach(h => dogrula(false, s.hesap + ' sayfa hatası: ' + h));
  await tarayici.close(); sunucu.close();
  await dinleyici.end(); await havuz.end(); await db.end();
  console.log('\n' + (say - hatalar.length) + ' / ' + say + ' denetim geçti');
  if (hatalar.length){ console.log('BAŞARISIZ:\n - ' + hatalar.join('\n - ')); process.exit(1); }
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
