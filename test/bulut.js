// Bulut veritabanının taklidi: yayındaki adres ve Supabase istekleri tarayıcıda yakalanır, bellekteki örnek veriyle yanıtlanır.
// Hiçbir istek dışarı çıkmaz. Adres biçimi gerçeğinkiyle aynı olduğundan, istenirse gerçek supabase-js dosyasıyla da çalışır (SB_JS=dosya yolu).
'use strict';
const fs = require('fs');
const path = require('path');
const KOK = path.resolve(__dirname, '..');
const ADRES = 'https://fatihozinal-bit.github.io/ozerp/', SUPA = 'https://chtssshyyaotgxcsujsh.supabase.co', OTURUM = 'sb-chtssshyyaotgxcsujsh-auth-token';
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// supabase-js'in programın kullandığı kadarı
const KUTUPHANE = '(' + function(){
  window.supabase = { createClient: function(url){
    var K = 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token', dinle = [];
    function iste(yol, sec){ return fetch(url + yol, sec).then(function(r){ return r.text().then(function(t){
      var v = t ? JSON.parse(t) : null, say = (r.headers.get('content-range') || '').split('/')[1];
      return r.ok ? { data: v, error: null, count: say ? Number(say) : null } : { data: null, error: v || { message: 'hata' } }; }); })
      .catch(function(e){ return { data: null, error: { name: 'AuthRetryableFetchError', message: String(e.message || e) } }; }); }
    var J = { 'Content-Type': 'application/json' };
    function sorgu(yol){ var q = []; var o = {
      select: function(s, c){ q.push('select=' + encodeURIComponent(s)); return o; }, order: function(){ return o; }, eq: function(a, b){ q.push(a + '=eq.' + encodeURIComponent(b)); return o; },
      range: function(a, b){ q.push('offset=' + a, 'limit=' + (b - a + 1)); return o; }, yontem: 'GET', maybeSingle: function(){ o.tek = true; return o; },
      delete: function(){ o.yontem = 'DELETE'; return o; }, upsert: function(v){ o.yontem = 'POST'; o.govde = v; return o; },
      then: function(a, b){ return iste(yol + '?' + q.join('&'), { method: o.yontem, headers: J, body: o.govde ? JSON.stringify(o.govde) : undefined }).then(function(r){ if (o.tek && r.data) r.data = r.data[0] || null; return r; }).then(a, b); } };
      return o; }
    return {
      auth: {
        getSession: function(){
          var s = JSON.parse(localStorage.getItem(K) || 'null'); if (!s) return Promise.resolve({ data: { session: null }, error: null });
          return iste('/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: J, body: '{}' }).then(function(r){
            if (!r.error) return { data: { session: s }, error: null };
            if (r.error.name !== 'AuthRetryableFetchError'){ localStorage.removeItem(K); dinle.forEach(function(f){ f('SIGNED_OUT', null); }); }
            return { data: { session: null }, error: r.error }; });
        },
        onAuthStateChange: function(f){ dinle.push(f); return { data: { subscription: { unsubscribe: function(){} } } }; },
        signOut: function(){ localStorage.removeItem(K); dinle.forEach(function(f){ f('SIGNED_OUT', null); }); return Promise.resolve({ error: null }); }
      },
      from: function(t){ return sorgu('/rest/v1/' + t); },
      rpc: function(ad, v){ return iste('/rest/v1/rpc/' + ad, { method: 'POST', headers: J, body: JSON.stringify(v) }); },
      channel: function(){ var c = { on: function(t, f, cb){ (window.__canli = window.__canli || []).push([f.table, cb]); return c; }, subscribe: function(){ return c; } }; return c; },
      removeChannel: function(){}
    };
  } };
} + ')();';

// veri: { 'col/id': data }. Dönen nesne: docs, yazma (gelen yazma istekleri), durum anahtarları (kapali, oturum), dosya (ada göre özel yanıt)
function sahteBulut(veri){
  const B = { docs: Object.assign({}, veri), yazma: [], kapali: false, oturum: true, dosya: {}, okuma: 0, bekle: null };
  B.durdur = () => { let ac; const s = new Promise(r => { ac = r; }); B.bekle = s; return () => { B.bekle = null; ac(); }; };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  const yanit = (r, kod, v, ek) => r.fulfill({ status: kod, headers: Object.assign({ 'content-type': 'application/json' }, cors, ek), body: v === undefined ? '' : JSON.stringify(v) });
  B.kullanici = { id: 'hesap-1', aud: 'authenticated', email: 'ornek@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  B.oturumNesnesi = () => ({ access_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJoZXNhcC0xIn0.x', token_type: 'bearer', expires_in: 3600, expires_at: 1, refresh_token: 'y', user: B.kullanici });
  B.kur = async ctx => {
    await ctx.route(u => u.hostname !== '127.0.0.1', r => r.fulfill({ status: 200, body: '' }));
    await ctx.route(ADRES + '**', r => {
      const ad = new URL(r.request().url()).pathname.replace(/^\/ozerp\//, '') || 'index.html', d = path.join(KOK, ad);
      if (B.dosya[ad]) return B.dosya[ad](r); // teste özel yanıt
      if (!d.startsWith(KOK) || !fs.existsSync(d)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ path: d, contentType: TUR[path.extname(d)] || 'application/octet-stream' });
    });
    await ctx.route(/supabase-js@2/, r => process.env.SB_JS ? r.fulfill({ path: process.env.SB_JS, contentType: 'text/javascript', headers: cors }) : r.fulfill({ status: 200, contentType: 'text/javascript', headers: cors, body: KUTUPHANE }));
    await ctx.route(SUPA + '/**', async r => {
      const q = r.request(), u = new URL(q.url()), m = q.method();
      if (m === 'OPTIONS') return yanit(r, 200);
      if (B.kapali) return r.abort('internetdisconnected');
      if (u.pathname.startsWith('/auth/v1/token')) return B.oturum ? yanit(r, 200, Object.assign(B.oturumNesnesi(), { expires_at: 4102444800 })) : yanit(r, 400, { code: 'refresh_token_not_found', error_code: 'refresh_token_not_found', message: 'Invalid Refresh Token', msg: 'Invalid Refresh Token' });
      if (u.pathname.startsWith('/auth/')) return yanit(r, 200, B.kullanici);
      const govde = q.postData() ? JSON.parse(q.postData()) : null, es = k => (u.searchParams.get(k) || '').replace(/^eq\./, '');
      if (u.pathname === '/rest/v1/rpc/doc_merge'){ const y = govde.p_col + '/' + govde.p_id; B.yazma.push(['merge', y, govde.p_patch]); B.docs[y] = Object.assign({}, B.docs[y], govde.p_patch); return yanit(r, 200, null); }
      if (u.pathname !== '/rest/v1/docs') return yanit(r, 200, []);
      if (m === 'POST'){ [].concat(govde).forEach(x => { B.yazma.push(['set', x.col + '/' + x.id]); B.docs[x.col + '/' + x.id] = x.data; }); return yanit(r, 201); }
      if (m === 'DELETE'){ const y = es('col') + '/' + es('id'); B.yazma.push(['delete', y]); delete B.docs[y]; return yanit(r, 204); }
      if (B.bekle) await B.bekle; if (B.kapali) return r.abort('internetdisconnected');
      B.okuma++;
      const satir = y => { const i = y.lastIndexOf('/'); return { col: y.slice(0, i), id: y.slice(i + 1), data: B.docs[y] }; };
      if (u.searchParams.get('id')){ const y = es('col') + '/' + es('id'); return yanit(r, 200, B.docs[y] ? [satir(y)] : []); }
      const l = Object.keys(B.docs).sort(), bas = +u.searchParams.get('offset') || 0, say = +u.searchParams.get('limit') || 1000, p = l.slice(bas, bas + say);
      return yanit(r, 206, p.map(satir), { 'content-range': (p.length ? bas + '-' + (bas + p.length - 1) : '*') + '/' + l.length });
    });
  };
  return B;
}
module.exports = { sahteBulut, ADRES, OTURUM };
