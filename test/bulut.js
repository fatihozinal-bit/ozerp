// Bulut veritabanının taklidi: yayındaki adres ve Supabase istekleri tarayıcıda yakalanır, bellekteki örnek veriyle yanıtlanır.
// Hiçbir istek dışarı çıkmaz. Adres biçimi gerçeğinkiyle aynı olduğundan, istenirse gerçek supabase-js dosyasıyla da çalışır (SB_JS=dosya yolu).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const KOK = path.resolve(__dirname, '..');
const ADRES = 'https://fatihozinal-bit.github.io/ozerp/', SUPA = 'https://chtssshyyaotgxcsujsh.supabase.co', OTURUM = 'sb-chtssshyyaotgxcsujsh-auth-token';
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// supabase-js'in programın kullandığı kadarı
const KUTUPHANE = '(' + function(){
  window.supabase = { createClient: function(url){
    var K = 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token', dinle = [];
    function iste(yol, sec){ return fetch(url + yol, sec).then(function(r){ return r.text().then(function(t){
      var v = t ? JSON.parse(t) : null, say = (r.headers.get('content-range') || '').split('/')[1];
      return r.ok ? { data: v, error: null, count: say ? Number(say) : null, status: r.status } : { data: null, error: v || { message: 'hata' }, status: r.status }; }); })
      .catch(function(e){ return { data: null, error: { name: 'AuthRetryableFetchError', message: String(e.message || e), code: '' }, status: 0 }; }); }
    var J = { 'Content-Type': 'application/json' };
    function sorgu(yol){ var q = [], tercih = []; var o = {
      select: function(s, c){ q.push('select=' + encodeURIComponent(s)); return o; }, order: function(){ return o; }, eq: function(a, b){ q.push(encodeURIComponent(a) + '=eq.' + encodeURIComponent(b)); return o; },
      is: function(a, b){ q.push(encodeURIComponent(a) + '=is.' + b); return o; }, in: function(a, l){ q.push(a + '=in.' + encodeURIComponent('(' + l.map(function(x){ return /[,()]/.test(x) ? '"' + x + '"' : x; }).join(',') + ')')); return o; },
      range: function(a, b){ q.push('offset=' + a, 'limit=' + (b - a + 1)); return o; }, yontem: 'GET', maybeSingle: function(){ o.tek = true; return o; },
      delete: function(){ o.yontem = 'DELETE'; return o; }, upsert: function(v){ o.yontem = 'POST'; o.govde = v; tercih.push('resolution=merge-duplicates'); return o; },
      insert: function(v){ o.yontem = 'POST'; o.govde = v; return o; }, update: function(v){ o.yontem = 'PATCH'; o.govde = v; return o; },
      then: function(a, b){ if (o.yontem !== 'GET' && q.some(function(x){ return /^select=/.test(x); })) tercih.push('return=representation');
        return iste(yol + '?' + q.join('&'), { method: o.yontem, headers: Object.assign({ Prefer: tercih.join(',') }, J), body: o.govde ? JSON.stringify(o.govde) : undefined }).then(function(r){ if (o.tek && r.data) r.data = r.data[0] || null; return r; }).then(a, b); } };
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
        signOut: function(o){ return iste('/auth/v1/logout?scope=' + (o && o.scope || 'global'), { method: 'POST', headers: J }).then(function(){ localStorage.removeItem(K); dinle.forEach(function(f){ f('SIGNED_OUT', null); }); return { error: null }; }); }
      },
      from: function(t){ return sorgu('/rest/v1/' + t); },
      rpc: function(ad, v){ return iste('/rest/v1/rpc/' + ad, { method: 'POST', headers: J, body: JSON.stringify(v) }); },
      // __canli: canlı bildirim alan kanallar [tablo, işlev]; __durum(x): kanallara bağlantı durumu bildirir (kopma / gelme testleri)
      channel: function(){ var l = window.__canli = window.__canli || [], k = window.__kanallar = window.__kanallar || [], c = { kayit: [],
        on: function(t, f, cb){ var x = [f.table, cb]; c.kayit.push(x); l.push(x); return c; },
        subscribe: function(cb){ c.durum = cb; k.push(c); setTimeout(function(){ if (cb && k.indexOf(c) >= 0 && !window.__kopuk) cb('SUBSCRIBED'); }, 0); return c; } }; return c; },
      removeChannel: function(c){ c.kayit.forEach(function(x){ window.__canli.splice(window.__canli.indexOf(x), 1); }); window.__kanallar.splice(window.__kanallar.indexOf(c), 1); return Promise.resolve('ok'); }
    };
  } };
  window.__durum = function(x){ window.__kopuk = x !== 'SUBSCRIBED'; (window.__kanallar || []).slice().forEach(function(c){ if (c.durum) c.durum(x); }); };
} + ')();';

// veri: { 'col/id': data }. Dönen nesne: docs, yazma (gelen yazma istekleri), durum anahtarları (kapali, oturum), dosya (ada göre özel yanıt),
// xmin (false: satır sürümü verilmez, sunucu hata döndürür), once (istek işlenmeden önce çağrılır), sonra (yazma işlendikten sonra, yanıttan önce),
// ret(yol) (true dönerse sunucu yazmayı yetki hatasıyla reddeder)
function sahteBulut(veri){
  const B = { docs: Object.assign({}, veri), yazma: [], kapali: false, oturum: true, dosya: {}, okuma: 0, belge: 0, xmin: true, bekle: null, once: null, sonra: null, ret: null };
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
      if (u.pathname === '/auth/v1/logout'){ B.cikis = u.searchParams.get('scope'); if (B.cikis !== 'local') B.oturum = false; return yanit(r, 204); } // gerçeğindeki gibi: kapsam yazılmazsa hesabın bütün oturumları biter
      if (u.pathname.startsWith('/auth/')) return yanit(r, 200, B.kullanici);
      if (B.once) await B.once(m, u, q);
      const govde = q.postData() ? JSON.parse(q.postData()) : null, es = k => (u.searchParams.get(k) || '').replace(/^eq\./, '');
      const sec = u.searchParams.get('select') || '', kos = u.searchParams.get('data->>_s');
      // Yazma işlendi: canlı bildirim (B.yayin) ve yanıt. Yanıt yolda kaybolabilir (B.sonra false dönerse)
      const yazildi = async (tur, y, eski, kod, v) => { if (B.yayin) B.yayin(tur, y, B.docs[y], eski); if (B.sonra && await B.sonra(m, y) === false) return r.abort('connectionreset'); return yanit(r, kod, v); };
      const kimlik = y => { const i = y.lastIndexOf('/'); return { col: y.slice(0, i), id: y.slice(i + 1) }; };
      if (u.pathname === '/rest/v1/rpc/doc_merge'){ const y = govde.p_col + '/' + govde.p_id; B.yazma.push(['merge', y, govde.p_patch]); if (!B.docs[y]) return yanit(r, 200, null); B.docs[y] = Object.assign({}, B.docs[y], govde.p_patch); return yazildi('UPDATE', y, null, 200, null); }
      if (u.pathname.startsWith('/rest/v1/rpc/')) return yanit(r, 404, { code: 'PGRST202', details: null, hint: null, message: 'Could not find the function public.' + u.pathname.split('/').pop() + ' in the schema cache' }); // kurulu olmayan işlev
      if (u.pathname !== '/rest/v1/docs') return yanit(r, 200, []);
      if (B.ret && m !== 'GET' && B.ret(m === 'POST' ? [].concat(govde)[0].col + '/' + [].concat(govde)[0].id : es('col') + '/' + es('id'))) return yanit(r, 403, { code: '42501', details: null, hint: null, message: 'new row violates row-level security policy for table "docs"' });
      if (m === 'POST'){
        const l = [].concat(govde), ustune = /merge-duplicates/.test(q.headers().prefer || '');
        if (!ustune && l.some(x => B.docs[x.col + '/' + x.id])) return yanit(r, 409, { code: '23505', details: null, hint: null, message: 'duplicate key value violates unique constraint "docs_pkey"' });
        l.forEach(x => { const y = x.col + '/' + x.id; B.yazma.push([ustune ? 'set' : 'insert', y]); B.docs[y] = x.data; });
        l.slice(1).forEach(x => { if (B.yayin) B.yayin('UPDATE', x.col + '/' + x.id, x.data); });
        return yazildi('UPDATE', l[0].col + '/' + l[0].id, null, 201, l.map(x => ({ id: x.id })));
      }
      if (m === 'PATCH'){ // koşullu yazma: yalnız okunan iz (_s) hâlâ duruyorsa
        const y = es('col') + '/' + es('id'), d = B.docs[y], iz = d && d._s;
        if (!d || (kos === 'is.null' ? iz != null : kos != null && iz !== kos.replace(/^eq\./, ''))){ B.yazma.push(['uymadi', y]); return yanit(r, 200, []); }
        B.yazma.push(['patch', y]); B.docs[y] = govde.data; return yazildi('UPDATE', y, d, 200, [{ id: es('id') }]);
      }
      if (m === 'DELETE'){ const y = es('col') + '/' + es('id'); B.yazma.push(['delete', y]); delete B.docs[y]; return yazildi('DELETE', y, null, 204); }
      if (B.bekle) await B.bekle; if (B.kapali) return r.abort('internetdisconnected');
      B.okuma++;
      if (/xmin/.test(sec) && !B.xmin) return yanit(r, 400, { code: '42703', details: null, hint: null, message: 'column docs.xmin does not exist' });
      const satir = y => { const o = kimlik(y); if (/data/.test(sec)){ o.data = B.docs[y]; B.belge++; } if (/xmin/.test(sec)) o.xmin = crypto.createHash('md5').update(JSON.stringify(B.docs[y])).digest('hex').slice(0, 8); return o; };
      if (/^in\./.test(u.searchParams.get('id') || '')){ const idler = u.searchParams.get('id').slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return yanit(r, 200, idler.map(i => es('col') + '/' + i).filter(y => B.docs[y]).map(satir)); }
      if (u.searchParams.get('id')){ const y = es('col') + '/' + es('id'); return yanit(r, 200, B.docs[y] ? [satir(y)] : []); }
      const l = Object.keys(B.docs).sort(), bas = +u.searchParams.get('offset') || 0, say = +u.searchParams.get('limit') || 1000, p = l.slice(bas, bas + say);
      return yanit(r, 206, p.map(satir), { 'content-range': (p.length ? bas + '-' + (bas + p.length - 1) : '*') + '/' + l.length });
    });
  };
  return B;
}
module.exports = { sahteBulut, ADRES, OTURUM };
