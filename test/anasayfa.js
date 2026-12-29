// r492: Ana Sayfa — programın açılış sayfası; herkes kutularını kendi dizer. İki bölüm:
//   anaDene(p)           örnek verili sayfada: rakamlar Özet'le aynı, tutarlar gizli açılır, her kutu her boyda sığar, düzenleme, yetki, canlı makine
//   acilisDene(tarayici) taklit bulutta: hangi adres hangi sayfayı açar, düzen kullanıcı kaydında durur ve başka cihaza gelir, rolün düzeni, çıkış
'use strict';
const { sahteBulut, ADRES, OTURUM } = require('./bulut');
const { veriKur, parola } = require('./kopya');

const denetim = l => { const f = (ad, bulunan, beklenen) => { f.n++; if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); }; f.n = 0; return f; };

async function anaDene(p){
  const l = [], tut = denetim(l), E = x => p.evaluate(x => { const d = window.__ozerp.hesapla(x); return d === undefined ? null : JSON.parse(JSON.stringify(d)); }, x), bekle = ms => p.waitForTimeout(ms);
  const tikla = s => p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, s);
  const duzen = s => E('(ANA.yerel.anaDuzen = ' + JSON.stringify(s) + ', ANA.goster = false, gitSekme("ana"), anaCiz(), 0)');
  const oku = () => E('anaMetin(anaListesi())'), kutu = k => p.evaluate(k => { const e = document.querySelector('#anaIzgara [data-anak="' + k + '"]'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, k);
  const rakam = s => (String(s).match(/[−-]?₺[\d.]+/) || [''])[0].replace('-', '−');
  const boy = p.viewportSize(), giris = await p.evaluate(() => { const g = document.getElementById('userGateOverlay'), a = g.classList.contains('open'); g.classList.remove('open'); return a; }); // giriş ekranı fareyi tutmasın
  try {
    await p.setViewportSize({ width: 1440, height: 900 }); await E('(ANA.yerel = {}, 0)'); await E('(gitSekme("ana"), 0)'); await bekle(200);
    const hazir = await E('Object.keys(ANA_HAZIR).map(function(k){ return ANA_HAZIR[k][1]; })'), K = await E('Object.keys(ANA_K).map(function(k){ return [k, ANA_K[k].b, ANA_K[k].ad]; })');
    tut('27 kutu', K.length, 27); tut('yönetici hazır düzenle başlar', await oku(), hazir[0]);
    for (const h of hazir) tut('hazır düzen geçerli', await E('anaMetin(anaCoz(' + JSON.stringify(h) + '))'), h);
    tut('bozuk kayıt düzeltilir', await E('anaMetin(anaCoz("ozet:x yok:s ozet:s toString:s hafta:s kasa"))'), 'ozet:s hafta:w kasa:s');

    // Tutarlar gizli açılır; gösterilince Özet kartlarıyla aynı
    await duzen('kasa:s kesilen:s gider:s kazanc:s aylikFatura:w aylikUretim:w odenecek:b tahsil:b faturasiz:s onay:b');
    tut('açılışta tutar görünmez', await p.evaluate(() => /₺\s*[\d−-]/.test(document.getElementById('panel-ana').innerText)), false);
    await tikla('#anaGoz'); tut('düğme gizle olur', await p.$eval('#anaGoz', b => [b.textContent, b.getAttribute('aria-pressed')]), ['Tutarları gizle', 'true']);
    const ana = {}; for (const k of ['kasa', 'kesilen', 'gider', 'kazanc', 'aylikFatura']) ana[k] = rakam(await kutu(k));
    await E('(gitSekme("ozet"), 0)'); await bekle(400);
    const oz = await p.evaluate(() => { const o = {}; document.querySelectorAll('#ozetCards .card').forEach(c => { const a = c.querySelector('.label'), v = c.querySelector('.value'); if (a && v) o[a.textContent.replace(/[ⓘi]?\s*$/, '').trim().toLocaleLowerCase('tr')] = v.textContent.trim(); }); return o; });
    const kart = re => rakam(oz[Object.keys(oz).find(k => re.test(k))] || JSON.stringify(oz));
    tut('kesilen fatura Özet\'le aynı', ana.kesilen, kart(/fatura/)); tut('gider Özet\'le aynı', ana.gider, kart(/^gider/)); tut('kazanç Özet\'le aynı', ana.kazanc, kart(/kazanç|kâr/)); tut('kasa Özet\'le aynı', ana.kasa, kart(/kasa/));
    tut('12 ay grafiğinin son ayı', ana.aylikFatura, ana.kesilen);
    await E('(gitSekme("ana"), 0)');
    const S = await E('(function(){ var S = sabahOzetiVeri(); return [S.odeme.length, S.tahBugun.length + S.tahGecmis.length, sevkFaturaVerisi().durum.faturasiz.length, onayIsleri().length]; })()');
    tut('liste sayıları Sabah özeti ve Özet\'le aynı', await E('["odenecek", "tahsil", "faturasiz", "onay"].map(function(k){ return ANA_LISTE[k]().l.length; })'), S);
    tut('örnek veride tahsilat ve onay var', S[1] > 1 && S[3] > 1, true);
    tut('aylık üretim Özet\'le aynı', (await kutu('aylikUretim')).includes(await E('fmt(Math.round(ozetUretimKovala(function(g){ return g.slice(0, 7); }, "2026-12-01", "")["2026-12"].adet))')), true);
    await tikla('#anaGoz');

    // Her kutu, her boyda: hata yok, yazı kutudan taşmaz (PC ve telefon). Ödemesi, vergisi, sevkiyatı çok bir güne bakılır.
    await E('(errorLog.length = 0, 0)');
    for (const [w, h] of [[1440, 900], [390, 844], [320, 640]]){
      await p.setViewportSize({ width: w, height: h }); await bekle(80);
      for (const b of ['s', 'w', 'b']){
        const x = K.filter(k => k[1].includes(b)); await duzen(x.map(k => k[0] + ':' + b).join(' '));
        const r = await p.evaluate(() => [document.querySelectorAll('#anaIzgara .ana-k').length, document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('#anaIzgara .ana-g')].filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1 || /Gösterilemedi/.test(e.textContent)).map(e => e.parentElement.dataset.anak + ' ' + e.scrollWidth + '×' + e.scrollHeight + ' / ' + e.clientWidth + '×' + e.clientHeight)]);
        tut(w + ' px, boy ' + b, r, [x.length, 0, []]);
      }
    }
    tut('kutular hatasız çizildi', await E('errorLog.slice()'), []);
    await p.setViewportSize({ width: 1440, height: 900 }); await bekle(80);

    // Kutular nereye götürür
    await duzen('ozet:s kesilen:s hafta:w tahsil:b onay:b ara:w not:w');
    const sayfa = () => E('aktifSekme()'), pencere = () => p.evaluate(() => document.getElementById('formOverlay').classList.contains('open') ? document.getElementById('formTitle').textContent : ''), kapat = () => p.evaluate(() => { if (document.querySelector('#formOverlay.open')) document.getElementById('formIptal').click(); });
    await tikla('[data-anak="ozet"] button'); tut('Özet kutusu', await sayfa(), 'ozet'); await E('(gitSekme("ana"), 0)');
    await tikla('[data-anak="kesilen"] button'); tut('tutar kutusu kendi sayfasını açar', await sayfa(), 'faturalar'); await E('(gitSekme("ana"), 0)');
    await tikla('[data-anak="hafta"] [data-anagun="2026-12-13"]'); await bekle(250); tut('gün Takvim\'de açılır', [await sayfa(), await E('_tkGun')], ['takvim', '2026-12-13']); await E('(gitSekme("ana"), 0)');
    await tikla('[data-anak="ara"] button'); tut('Arama kutusu', await p.evaluate(() => document.activeElement.id), 'globalArama');
    await tikla('[data-anak="onay"] [data-onayac]'); await bekle(150); tut('onay penceresi yerinde açılır', [await sayfa(), !!(await pencere())], ['ana', true]); await kapat();
    await tikla('[data-anak="tahsil"] .ana-bas'); await bekle(120); tut('listenin tamamı', await pencere(), 'Tahsil edilecek · ' + S[1]);
    const govde = () => p.evaluate(() => [document.querySelectorAll('.ana-tum .ana-sat').length, (document.querySelector('.ana-tum').innerText.match(/₺\s?[\d.]+/g) || []).length]);
    tut('pencerede de tutarlar gizli', await govde(), [S[1], 0]); await tikla('.ana-tum [data-anagoz]'); tut('pencerede tutarları göster', await govde(), [S[1], S[1]]);
    const no = await p.evaluate(() => document.querySelector('.ana-tum [data-git]').dataset.git); await tikla('.ana-tum [data-git]'); await bekle(500);
    tut('satır kaydı açar', [await sayfa(), await pencere(), await p.evaluate(id => !!document.querySelector('#panel-faturalar [data-rid="' + id + '"]'), no.split('|')[1])], ['faturalar', '', true]);

    // Düzenleme: düğmeler, geri al, klavye, fare ile taşıma, hazır düzenler
    await duzen('ozet:s kar:s hafta:w kasa:s'); await tikla('#anaDuzenle'); await bekle(80);
    tut('düzenlemede tek ana düğme', await p.evaluate(() => [...document.querySelectorAll('#panel-ana .btn:not(.secondary)')].filter(b => b.offsetParent).map(b => b.textContent)), ['Bitti']);
    await tikla('#anaBoy-hafta'); tut('boyut', await oku(), 'ozet:s kar:s hafta:b kasa:s'); await tikla('[data-anasil="kar"]'); tut('kaldır', await oku(), 'ozet:s hafta:b kasa:s');
    await tikla('#anaGeri'); await tikla('#anaGeri'); tut('geri al', [await oku(), await p.$eval('#anaGeri', b => b.disabled)], ['ozet:s kar:s hafta:w kasa:s', true]);
    await tikla('#anaEkle'); await tikla('[data-anakat="stok"]'); tut('kutu ekle', await oku(), 'ozet:s kar:s hafta:w kasa:s stok:s'); await tikla('[data-anakat="ozet"]'); tut('listeden kaldır', await oku(), 'kar:s hafta:w kasa:s stok:s');
    tut('katalogda bütün kutular', await p.$$eval('#anaKatalog button', b => b.length), 27);
    await p.focus('#anaTut-stok'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowUp'); tut('ok tuşuyla taşıma, odak kalır', [await oku(), await p.evaluate(() => document.activeElement.id)], ['kar:s stok:s hafta:w kasa:s', 'anaTut-stok']);
    const orta = k => p.evaluate(k => { const r = document.querySelector('#anaIzgara [data-anak="' + k + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, k);
    await p.keyboard.press('Escape'); await p.evaluate(() => scrollTo(0, 0)); await bekle(250);
    const a = await orta('kasa'), b = await orta('kar'); await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(a[0] - 20, a[1] - 5); await p.mouse.move(b[0], b[1], { steps: 8 }); await bekle(300);
    tut('taşırken yeri görünür', await p.evaluate(() => [!!document.querySelector('.ana-ucan'), document.querySelector('.ana-k.yer').dataset.anak]), [true, 'kasa']); await p.mouse.up(); await bekle(80);
    tut('fareyle taşıma', [await oku(), await p.evaluate(() => [!!document.querySelector('.ana-ucan'), document.body.className.includes('ana-suru')])], ['kasa:s kar:s stok:s hafta:w', [false, false]]);
    tut('düzenlerken sağ tık menüsü açılmaz', await p.evaluate(() => { document.querySelector('#anaIzgara .ana-k').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })); return !!document.querySelector('.islem-menu'); }), false);
    await tikla('[data-anahazir="muhasebe"]'); tut('hazır düzen', [await oku(), await p.$eval('[data-anahazir="muhasebe"]', b => b.classList.contains('aktif'))], [hazir[1], true]);
    await E('(gitSekme("stok"), 0)'); await E('(gitSekme("ana"), 0)'); tut('sayfadan çıkınca düzenleme biter, düzen kalır', [await E('ANA.duzen'), await oku()], [false, hazir[1]]);
    await duzen(''); tut('bütün kutular kaldırılmışsa', [await p.$$eval('#anaIzgara .ana-k', x => x.length), await p.$eval('.ana-bos', x => x.textContent)], [0, 'Ana sayfanız boşKutu ekle']);

    // Not: yazarken sayfa yenilense de yazı ve odak bozulmaz
    await duzen('not:w'); await p.focus('#anaNotKutu'); await p.keyboard.type('takım <b>al</b>'); await E('(renderAllNow(), 0)'); await p.keyboard.type('!');
    tut('not', [await p.evaluate(() => [document.activeElement.id, document.activeElement.value]), await E('ANA.yerel.anaNot')], [['anaNotKutu', 'takım <b>al</b>!'], 'takım <b>al</b>!']);
    await p.evaluate(() => document.activeElement.blur()); await E('(gitSekme("ozet"), gitSekme("ana"), 0)'); tut('not yerinde', await p.$eval('#anaNotKutu', x => x.value), 'takım <b>al</b>!');

    // Yetki: göremediği sayfanın kutusu ne sayfada ne listede; düzeni saklı kalır
    const rol = (izin, is) => p.evaluate(([izin, is]) => window.__ozerp.hesapla('(function(){ var e = sekmeIzinli, m = maliyetGorur, r = aktifRol; aktifRol = function(){ return "Deneme"; }; maliyetGorur = function(){ return false; }; sekmeIzinli = function(t){ return ' + JSON.stringify(izin) + '.indexOf(t === "takvim" || t === "ana" ? "ozet" : t) > -1; }; try { return ' + is + '; } finally { sekmeIzinli = e; maliyetGorur = m; aktifRol = r; anaCiz(); } })()'), [izin, is]);
    await duzen('ozet:s kasa:s kesilen:s faturalar:s kar:s odenecek:s onay:s stok:s hafta:w');
    tut('yetkisiz kutu çizilmez, düzende saklıdır', await rol(['ozet', 'stok'], '(anaCiz(), [anaMetin(anaGorunen()), anaMetin(anaListesi()), Array.prototype.map.call(document.querySelectorAll("#anaIzgara .ana-k"), function(x){ return x.dataset.anak; }).join(" "), byId("anaGoz").hidden])'), ['ozet:s stok:s hafta:w', 'ozet:s kasa:s kesilen:s faturalar:s kar:s odenecek:s onay:s stok:s hafta:w', 'ozet stok hafta', true]);
    tut('katalog ve hazır düzenler yetkiye göre', await rol(['ozet', 'stok'], '(anaDuzenle(), anaDolap(true), (function(){ var r = [Array.prototype.map.call(document.querySelectorAll("#anaKatalog button"), function(x){ return x.dataset.anakat; }).join(" "), Array.prototype.map.call(document.querySelectorAll("#anaHazir button"), function(x){ return x.dataset.anahazir; }).join(" ")]; anaBitir(true); return r; })())'),
      ['ozet takvim stok hafta makineler aylikUretim plan ara not doviz son', 'atolye']);
    tut('Özet yetkisi yoksa Ana Sayfa da yok', await E('(function(){ var e = rolSekmeleri; rolSekmeleri = function(){ return ["operator", "stok"]; }; var r = aktifRol; aktifRol = function(){ return "Operatör"; }; try { return [sekmeIzinli("ana"), sekmeIzinli("ozet"), sekmeIzinli("stok"), ilkIzinliSekme() === "ana"]; } finally { rolSekmeleri = e; aktifRol = r; } })()'), [false, false, true, false]);
    tut('rolün başlangıç düzeni', await E('["Muhasebe", "Kalite", "Yönetici"].map(function(x){ var r = aktifRol; aktifRol = function(){ return x; }; try { return anaVarsayilan(); } finally { aktifRol = r; } })'), [hazir[1], hazir[2], hazir[0]]);

    // Makineler: son üretim kaydı; köprü bağlıysa canlı durum; köprü susarsa "Veri gelmiyor"
    await duzen('makineler:b'); const mk = await kutu('makineler');
    const sonGun = await E('state.makineler.map(function(m){ return [m.ad, tumUretimKayitlari().filter(function(k){ return k.makineId === m.id; }).map(function(k){ return k.tarih; }).sort().pop()]; })'); // CNC denemesi bugüne kayıt eklemiş olabilir: beklenen, kayıtlardan
    tut('son üretim kaydı', [/^Makineler son üretim kaydı /.test(mk), sonGun.length, sonGun.filter(x => { const g = Math.round((Date.parse('2026-12-08') - Date.parse(x[1])) / 864e5); return !mk.includes(x[0] + ' ' + (g ? g + ' gün önce' : 'bugün') + ' '); })], [true, 3, []]);
    await p.evaluate(() => { const T = window.__anaT = { cnc_kopru: [{ id: 'k', son: '2026-12-08T09:59:50+03:00' }], cnc_canli: [{ makine_id: 'm1', kopru: 'k', durum: 'calisiyor', durum_bas: '2026-12-08T09:18:00+03:00', program: 'O9', sayac: 120, hedef: 300 }, { makine_id: 'm3', kopru: 'k', durum: 'alarm', durum_bas: '2026-12-08T09:40:00+03:00', program: '', sayac: null, hedef: null }] }; window.__anaSb = { from: a => ({ select: () => Promise.resolve({ data: T[a], error: null }) }) }; });
    const eskiCnc = 'window.__anaE = window.__anaE || { sb: cncSb, k: CNC.kurulu, o: CNC.ornek, y: state.makineler.map(function(m){ return m.cncYontem; }) }';
    await E('(' + eskiCnc + ', cncSb = window.__anaSb, CNC.kurulu = null, CNC.ornek = null, CNC.farklar = [], CNC.kayma = 0, state.makineler.forEach(function(m){ m.cncYontem = "focas"; }), ANA.okundu = 0, anaCncOku(), 0)'); await bekle(100);
    const m = await kutu('makineler'); tut('canlı durum, alarm önce', [/^Makineler canlı/.test(m), m.indexOf('Dik işlem merkezi Alarm') > 0 && m.indexOf('Dik işlem merkezi Alarm') < m.indexOf('CNC Torna 1 Çalışıyor'), /120 \/ 300/.test(m), /CNC Torna 2 1 gün önce/.test(m)], [true, true, true, true]);
    await p.evaluate(() => { window.__anaT.cnc_kopru[0].son = '2026-12-08T09:40:00+03:00'; }); await E('(ANA.okundu = 0, anaCncOku(), 0)'); await bekle(100); tut('köprü susunca çalışıyor demez', /CNC Torna 1 Veri gelmiyor/.test(await kutu('makineler')), true);
    await E('(cncSb = window.__anaE.sb, CNC.kurulu = window.__anaE.k, CNC.ornek = window.__anaE.o, CNC.farklar = [], CNC.kayma = 0, CNC.kopru = {}, state.makineler.forEach(function(m, i){ if (window.__anaE.y[i] === undefined) delete m.cncYontem; else m.cncYontem = window.__anaE.y[i]; }), ANA.canli = null, 0)');
  } finally { await p.setViewportSize(boy); await E('(ANA.duzen && anaBitir(true), ANA.yerel = {}, ANA.goster = false, anaCiz(), 0)'); if (giris) await p.evaluate(() => document.getElementById('userGateOverlay').classList.add('open')); }
  return { l, n: tut.n };
}

async function acilisDene(tarayici, saat){
  const l = [], tut = denetim(l), hatalar = [];
  async function cihaz(B, boy){
    const ctx = await tarayici.newContext(Object.assign({ viewport: { width: 1400, height: 900 }, timezoneId: 'Europe/Istanbul', locale: 'tr-TR', serviceWorkers: 'block' }, boy)); await B.kur(ctx);
    await ctx.addInitScript(a => { if (!localStorage.getItem('deneme')){ localStorage.setItem('deneme', '1'); localStorage.setItem(a[0], JSON.stringify(a[1])); } }, [OTURUM, B.oturumNesnesi()]);
    const C = { p: null }; C.sayfa = async adres => { if (C.p) await C.p.close(); C.p = await ctx.newPage(); if (!C.gercekSaat) await C.p.clock.setFixedTime(new Date(saat)); C.p.on('pageerror', e => hatalar.push('sayfa hatası: ' + e.message)); await C.p.goto(ADRES + (adres || '')); };
    C.bekle = (f, a) => C.p.waitForFunction(f, a, { timeout: 20000 }); C.hazir = () => C.bekle(() => !document.getElementById('acilisEkrani') && /bağlı/.test(document.getElementById('statusBox').textContent) && document.getElementById('guncelNot').hidden);
    C.giris = async (id, sifre) => { await C.bekle(() => document.querySelector('#userGateOverlay.open') && !document.getElementById('acilisEkrani')); await C.p.click('[data-gateuser="' + id + '"]'); await C.p.fill('#gatePw1', sifre); await C.p.click('#gateGirisBtn'); await C.bekle(() => !document.querySelector('#userGateOverlay.open')); await C.p.waitForTimeout(250); };
    C.yer = () => C.p.evaluate(() => [document.querySelector('section.panel.active').id.slice(6), location.hash]); C.kutular = () => C.p.$$eval('#anaIzgara .ana-k', x => x.map(e => e.dataset.anak + ':' + e.className.split(' ')[1]).join(' ')); C.kapat = () => ctx.close(); return C;
  }
  const yeni = () => { const v = veriKur(); v['kullanicilar/k4'] = Object.assign({ ad: 'Muhasebe Dört', rol: 'Muhasebe' }, parola('4444')); return sahteBulut(v); };
  const isler = [
    async function acilisAdresi(){
      const C = await cihaz(yeni()); C.gercekSaat = true; // sabit saat, tarayıcının "bu sayfa nasıl açıldı" bilgisini (performance) boşaltıyor
      await C.sayfa(); await C.giris('k1', '1111'); await C.hazir(); await C.p.waitForTimeout(400);
      tut('program Ana Sayfa ile açılır', await C.yer(), ['ana', '#ana']); tut('ada göre selam', await C.p.$eval('#anaSelam', e => /^(Günaydın|İyi günler|İyi akşamlar|İyi geceler), Yönetici$/.test(e.textContent)), true);
      tut('açılışta Özet çizilmez', await C.p.$$eval('#ozetCards .card', x => x.length), 0);
      for (const [adres, yer] of [['#ozet', ['ana', '#ana']], ['#/ozet', ['ozet', '#/ozet']], ['#faturalar', ['faturalar', '#faturalar']], ['#yokboyle', ['ana', '#ana']]]){ await C.sayfa(adres); await C.hazir(); await C.p.waitForTimeout(300); tut('adres ' + adres, await C.yer(), yer); }
      await C.sayfa(); await C.hazir(); await C.p.waitForTimeout(200); await C.p.click('[data-anak="ozet"] button'); await C.p.waitForTimeout(200); tut('Özet kutusu Özet\'i açar', await C.yer(), ['ozet', '#ozet']);
      await C.p.reload(); await C.hazir(); await C.p.waitForTimeout(300); tut('yenileyince Özet\'te kalır', await C.yer(), ['ozet', '#ozet']);
      await C.p.goBack(); await C.p.waitForTimeout(300); tut('Geri Ana Sayfa\'ya döner', (await C.yer())[0], 'ana');
      const sekmede = s => C.p.evaluate(s => { let ac = ''; window.open = x => { ac = x; }; document.querySelector(s).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 200 })); [...document.querySelectorAll('.islem-menu button')].find(b => /Yeni sekmede aç/.test(b.textContent)).click(); return ac.slice(ac.indexOf('#')); }, s);
      tut('yeni sekmede aç: menüden ve kutudan', [await sekmede('.sidebar .navbtn[data-tab="ozet"]'), await sekmede('[data-anak="ozet"] button'), await sekmede('.sidebar .navbtn[data-tab="stok"]')], ['#/ozet', '#/ozet', '#stok']); await C.kapat();
    },
    async function duzenKayitta(){
      const B = yeni(), C = await cihaz(B); await C.sayfa(); await C.giris('k1', '1111'); await C.hazir(); await C.p.waitForTimeout(800); B.yazma.length = 0;
      await C.p.click('#anaDuzenle'); await C.p.click('[data-anahazir="sade"]'); await C.p.click('[data-anasil="ara"]'); await C.p.click('#anaBitti'); await C.bekle(() => /Ana sayfanız kaydedildi/.test(document.getElementById('toast').textContent));
      const D = 'ozet:s kar:s takvim:s faturalar:s onay:s odenecek:s'; tut('düzen kullanıcı kaydında', [B.docs['kullanicilar/k1'].anaDuzen, B.docs['kullanicilar/k1'].rol, !!B.docs['kullanicilar/k1'].parolaHash, B.docs['kullanicilar/k3'].anaDuzen], [D, 'Yönetici', true, undefined]);
      tut('yalnız kendi kaydı yazılır, işlem geçmişine girmez', Array.from(new Set(B.yazma.map(y => y[1]))), ['kullanicilar/k1']);
      const T = await cihaz(B, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await T.sayfa(); await T.giris('k1', '1111'); await T.hazir(); await T.p.waitForTimeout(300); tut('telefonda aynı düzen', await T.kutular(), D);
      for (const w of [390, 320]){ await T.p.setViewportSize({ width: w, height: 700 }); await T.p.waitForTimeout(100); tut(w + ' px alt çubuk', await T.p.evaluate(() => { const c = document.getElementById('altCubuk'), b = [...c.children]; return [b.map(x => x.textContent.replace(/\d+$/, '')).join(' '), b.every(x => x.scrollWidth <= x.clientWidth + 1 && x.offsetHeight >= 44 && x.offsetHeight <= 56), c.scrollWidth <= innerWidth, document.querySelector('#altCubuk .active').dataset.alt]; }), ['Ana Sayfa Özet Takvim Ara Favoriler Menü', true, true, 'ana']); }
      // parmakla taşıma: tutamaktan
      await T.p.setViewportSize({ width: 390, height: 844 }); await T.p.tap('#anaDuzenle'); await T.p.waitForTimeout(150);
      const s = await T.p.context().newCDPSession(T.p), yer = q => T.p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, q), a = await yer('#anaTut-kar'), b = await yer('[data-anak="takvim"]');
      await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] }); for (let i = 1; i <= 8; i++) await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }] });
      await T.p.waitForTimeout(250); await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await T.p.tap('#anaBitti'); await T.p.waitForTimeout(500);
      tut('telefonda taşınan düzen kaydedilir', B.docs['kullanicilar/k1'].anaDuzen, 'ozet:s takvim:s kar:s faturalar:s onay:s odenecek:s'); await T.kapat(); await C.kapat();
    },
    async function roller(){
      const B = yeni(), C = await cihaz(B); await C.sayfa(); await C.giris('k4', '4444'); await C.hazir(); await C.p.waitForTimeout(300);
      const M = await C.kutular(); tut('muhasebe kendi düzeniyle açılır', [(await C.yer())[0], M.split(' ').slice(0, 3)], ['ana', ['ozet:s', 'faturalar:s', 'odenecek:b']]);
      await C.p.click('#anaGoz'); tut('tutarlar görünür', await C.p.evaluate(() => /₺[\d.]+/.test(document.getElementById('anaIzgara').innerText)), true);
      await C.p.evaluate(() => document.querySelector('#activeUserBox button').click()); await C.giris('k4', '4444'); tut('çıkıp girince tutarlar yine gizli', await C.p.evaluate(() => /₺[\d.]+/.test(document.getElementById('anaIzgara').innerText)), false);
      await C.p.evaluate(() => document.querySelector('#activeUserBox button').click()); await C.giris('k2', '2222'); await C.p.waitForTimeout(300);
      tut('Özet\'i görmeyen Operatör kendi sayfasıyla açar', await C.p.evaluate(() => [document.querySelector('section.panel.active').id, document.querySelector('.sidebar .navbtn[data-tab="ana"]').classList.contains('yetkisiz')]), ['panel-isemirleri', true]);
      await C.sayfa(); await C.hazir(); await C.p.waitForTimeout(300); tut('Operatör yeniden açınca da', (await C.yer())[0], 'isemirleri'); await C.kapat();
    }
  ];
  await Promise.all(isler.map(async f => { try { await f(); } catch (e){ l.push(f.name + ' çalışamadı: ' + String(e && e.message || e).slice(0, 400)); } }));
  return { l: l.concat(Array.from(new Set(hatalar))), n: tut.n };
}
module.exports = { anaDene, acilisDene };

// Tek başına: node test/anasayfa.js
if (require.main === module) (async () => {
  const { chromium } = require('playwright'), { baslat } = require('./sunucu'), { ornekVeri } = require('./ornek-veri'), SAAT = '2026-12-08T10:00:00+03:00';
  const s = await baslat(ornekVeri(), 0), b = await chromium.launch(), t = Date.now(), ctx = await b.newContext({ timezoneId: 'Europe/Istanbul', locale: 'tr-TR', serviceWorkers: 'block' }), hata = [];
  await ctx.route(u => u.hostname !== '127.0.0.1', r => r.fulfill({ status: 200, body: '' })); const p = await ctx.newPage(); await p.clock.setFixedTime(new Date(SAAT)); p.on('pageerror', e => hata.push('sayfa hatası: ' + e.message));
  await p.goto('http://127.0.0.1:' + s.port + '/'); await p.waitForFunction(() => window.__ozerp && window.__ozerp.state().config && document.querySelector('#anaIzgara .ana-k')); await p.waitForTimeout(500);
  const r = await Promise.all([anaDene(p), acilisDene(b, SAAT)]), l = r[0].l.concat(r[1].l, hata);
  console.log((r[0].n + r[1].n) + ' denetim, ' + l.length + ' hata, ' + (Date.now() - t) + ' ms\n' + l.join('\n')); await b.close(); s.sunucu.close(); process.exit(l.length ? 1 : 0);
})();
