// OZerp — uygulama olarak kurulum ve hızlı açılış için önbellek (r371, r480)
// Program dosyası (index.html) önce sunucuya sorulur. Sunucudaki sürüm cihazdakiyle aynıysa cihazdaki açılır; yenisi SURE içinde inerse o açılır.
// İnternet yavaşsa ya da yoksa (sunucu hata verirse de) cihazdaki son sürüm açılır, yenisi arkada iner ve sonraki açılışta gelir (sayfa da haber verir).
// Simgeler ağ önce alınır. Kur, TÜFE ve sürüm dosyaları saklanmaz (eskisi bugünün kuru sanılmasın); veri (Supabase), yazı tipleri ve kütüphaneler de.
var ONBELLEK = 'ozerp-kabuk-v1', PROGRAM = './index.html', SURE = 1500;
var KABUK = [PROGRAM, './manifest.webmanifest', './simge/simge-192.png', './simge/simge-512.png', './simge/apple-touch-icon.png'];

self.addEventListener('install', function(e){
  // no-cache: tarayıcının kısa süreli önbelleğindeki eski dosya saklanmasın
  e.waitUntil(caches.open(ONBELLEK).then(function(c){ return c.addAll(KABUK.map(function(y){ return new Request(y, { cache: 'no-cache' }); })); }).catch(function(){}).then(function(){ return self.skipWaiting(); }));
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(ad){
    return Promise.all(ad.filter(function(k){ return k.indexOf('ozerp-kabuk-') === 0 && k !== ONBELLEK; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return caches.open(ONBELLEK); }).then(function(c){ // r480 öncesinden kalanlar: ikinci program kopyası, her günün kur dosyası
    return c.keys().then(function(l){ return Promise.all(l.filter(function(r){ var u = new URL(r.url); return /\.json$/.test(u.pathname) || u.href === self.registration.scope; }).map(function(r){ return c.delete(r); })); }); })
    .catch(function(){}).then(function(){ return self.clients.claim(); }));
});

function programMi(url){ var kok = new URL(self.registration.scope).pathname; return url.pathname === kok || url.pathname === kok + 'index.html'; }
function etiket(r){ return r ? (r.headers.get('etag') || '').replace(/^W\//, '') : ''; }
function saglam(r){ return !!r && r.ok && !r.redirected && /text\/html/.test(r.headers.get('content-type') || ''); }

// Sunucudan alınan program: { cevap, bitti }. Dosya tam inince saklanır (yarım inen dosya eskisinin yerine geçmez).
function programIste(req, c, eski){ // adresle istenir: gezinme isteğini seçenekle yeniden kurmak her tarayıcıda aynı çalışmıyor
  return fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function(cevap){
    if (!saglam(cevap)) return { cevap: cevap, bitti: Promise.resolve(false) };
    if (eski && etiket(eski) && etiket(eski) === etiket(cevap)){ // değişmemiş: yeniden indirmeye gerek yok
      if (cevap.body) cevap.body.cancel().catch(function(){});
      return { cevap: null, bitti: Promise.resolve(true) };
    }
    return { cevap: cevap, bitti: c.put(PROGRAM, cevap.clone()).then(function(){ return true; }) };
  });
}
// Sayfa açılışı
function programAc(req, beklet){
  return caches.open(ONBELLEK).then(function(c){ return c.match(PROGRAM).then(function(eski){
    var istek = programIste(req, c, eski);
    beklet(istek.then(function(s){ return s.bitti; }).catch(function(){}));
    if (!eski) return istek.then(function(s){ return s.cevap.redirected ? fetch(req) : s.cevap; }); // cihazda program yok: inerken açılır
    var gelen = istek.then(function(s){
      if (!s.cevap || !saglam(s.cevap)) return eski;
      return s.bitti.then(function(){ return s.cevap; }, function(){ return eski; }); // yarıda kalırsa (ya da yer yoksa) eskisi
    }, function(){ return eski; });
    return Promise.race([gelen, new Promise(function(r){ setTimeout(function(){ r(eski); }, SURE); })]);
  }); });
}

self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, yazı tipleri, CDN: tarayıcı kendisi alır
  if (programMi(url)){
    if (req.mode === 'navigate'){
      var bitir, sure = new Promise(function(r){ bitir = r; }); e.waitUntil(sure);
      e.respondWith(programAc(req, function(p){ p.then(bitir); }).catch(function(){ bitir(); return fetch(req); }));
    } else { // sayfa yeni sürümü önceden indiriyor (yeniSurumBak): süre sınırı yok, tam inince saklanır
      e.respondWith(caches.open(ONBELLEK).then(function(c){ return programIste(req, c, null).then(function(s){ return s.bitti.catch(function(){}).then(function(){ return s.cevap; }); }); }));
    }
    return;
  }
  if (req.mode === 'navigate' || !/\.(png|webmanifest)$/.test(url.pathname)) return;
  e.respondWith(
    fetch(req).then(function(cevap){
      if (cevap && cevap.ok){ var kopya = cevap.clone(); e.waitUntil(caches.open(ONBELLEK).then(function(c){ return c.put(req, kopya); }).catch(function(){})); }
      return cevap;
    }).catch(function(){
      return caches.match(req, { ignoreSearch: true }).then(function(r){ return r || Response.error(); });
    })
  );
});
