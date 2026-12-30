// r493, r496: Ana Sayfa — programın açılış sayfası: arama, sayfa simgeleri, bekleyen işler, Atölye panosu. İki bölüm:
//   anaDene(p)           örnek verili sayfada: sayılar Özet'le aynı, tutar yazmaz, arama tek ve yerinde, simge düzenleme, yetki; Atölye: sayılar, makine kartları, canlı makine, düzenleme
//   acilisDene(tarayici) taklit bulutta: hangi adres hangi sayfayı açar, simgeler kullanıcı kaydında durur ve başka cihaza gelir, rolün düzeni, çıkış, Geri'nin Ana Sayfa'da bitmesi, logo
'use strict';
const { sahteBulut, ADRES, OTURUM } = require('./bulut');
const { veriKur, parola } = require('./kopya');

const denetim = l => { const f = (ad, bulunan, beklenen) => { f.n++; if (JSON.stringify(bulunan) !== JSON.stringify(beklenen)) l.push(ad + ': beklenen ' + JSON.stringify(beklenen) + ', bulunan ' + JSON.stringify(bulunan)); }; f.n = 0; return f; };

async function anaDene(p){
  const l = [], tut = denetim(l), E = x => p.evaluate(x => { const d = window.__ozerp.hesapla(x); return d === undefined ? null : JSON.parse(JSON.stringify(d)); }, x), bekle = ms => p.waitForTimeout(ms);
  const tikla = s => p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, s);
  const duzen = s => E('(ANA.yerel.anaDuzen = ' + JSON.stringify(s) + ', gitSekme("ana"), anaCiz(), 0)'), oku = () => E('anaListesi().join(" ")'), ofis = () => tikla('[data-anagor="ofis"]'), atolye = () => tikla('[data-anagor="atolye"]');
  const cizili = () => p.$$eval('#anaSimge [data-simge]', x => x.map(e => e.dataset.simge).join(' ')), sayfa = () => E('aktifSekme()');
  const pencere = () => p.evaluate(() => document.getElementById('formOverlay').classList.contains('open') ? document.getElementById('formTitle').textContent : '');
  const boy = p.viewportSize(), giris = await p.evaluate(() => { const g = document.getElementById('userGateOverlay'), a = g.classList.contains('open'); g.classList.remove('open'); return a; }); // giriş ekranı fareyi tutmasın
  await E('(window.__anaS = { ie: state.isemirleri, du: state.duruslar, ur: state.uretim }, 0)');
  try {
    await p.setViewportSize({ width: 1440, height: 900 }); await E('(ANA.yerel = {}, localStorage.removeItem("ozerp_ana_gorunum"), gitSekme("ana"), anaCiz(), 0)'); await bekle(200);
    const ILK = await E('ANA_ILK');
    for (const k of Object.keys(ILK)) tut('hazır düzen geçerli: ' + k, await E('anaCoz(ANA_ILK.' + k + ').join(" ")'), ILK[k]);
    tut('yönetici hazır düzenle başlar', [await cizili(), await p.$eval('#anaOfis', e => e.hidden)], [ILK.yonetici, false]);
    tut('bozuk kayıt düzeltilir', await E('anaCoz("ozet yok ozet toString ana  stok:s stok").join(" ")'), 'ozet stok');
    tut('sayfada tutar yok', await p.evaluate(() => /[₺€]/.test(document.getElementById('panel-ana').innerText)), false);
    tut('kapalıyken düzenleme düğmeleri görünmez', await p.evaluate(() => ['anaBitti', 'anaIlk', 'anaEkle'].filter(x => { const e = document.getElementById(x); return e && e.offsetParent; })), []);

    // Bekleyen işler: sayılar Sabah özeti ve Özet'le aynı; liste pencerede açılır, tutarlar gizli başlar
    const S = await E('(function(){ var S = sabahOzetiVeri(); return [S.odeme.length, S.tahBugun.length + S.tahGecmis.length, onayIsleri().length, sevkFaturaVerisi().durum.faturasiz.length]; })()');
    tut('bekleyen iş sayıları Özet\'le aynı', await p.$$eval('#anaBek .ana-kart b', x => x.map(e => Number(e.textContent))), S); tut('örnek veride tahsilat ve onay var', S[1] > 1 && S[2] > 1, true);
    await tikla('[data-anatum="tahsil"]'); await bekle(120); tut('listenin tamamı', await pencere(), 'Tahsil edilecek · ' + S[1]);
    const govde = () => p.evaluate(() => [document.querySelectorAll('.ana-tum .ana-sat').length, (document.querySelector('.ana-tum').innerText.match(/₺\s?[\d.]+/g) || []).length]);
    tut('pencerede tutarlar gizli', await govde(), [S[1], 0]); await tikla('.ana-tum [data-anagoz]'); tut('pencerede tutarları göster', await govde(), [S[1], S[1]]);
    await p.keyboard.press('Escape'); await bekle(80); await tikla('[data-anatum="tahsil"]'); await bekle(80); tut('yeniden açınca tutarlar yine gizli', await govde(), [S[1], 0]);
    const no = await p.evaluate(() => document.querySelector('.ana-tum [data-git]').dataset.git); await tikla('.ana-tum [data-git]'); await bekle(500);
    tut('satır kaydı açar', [await sayfa(), await pencere(), await p.evaluate(id => !!document.querySelector('#panel-faturalar [data-rid="' + id + '"]'), no.split('|')[1])], ['faturalar', '', true]);
    await E('(gitSekme("ana"), 0)'); await tikla('[data-anatum="onay"]'); await bekle(100); await tikla('.ana-tum [data-onayac]'); await bekle(200); tut('onay penceresi yerinde açılır', [await sayfa(), !!(await pencere())], ['ana', true]); await p.keyboard.press('Escape'); await bekle(80);

    // Arama: tek kutu; Ana Sayfa'da ortada, başka sayfada üst çubukta
    const ara = () => p.evaluate(() => { const i = document.getElementById('globalArama'); return [document.querySelectorAll('#globalArama').length, i.closest('.topbar') ? 'üst çubuk' : i.closest('#anaAra') ? 'orta' : '?', /Ara…/.test(i.placeholder)]; });
    tut('arama ortada', await ara(), [1, 'orta', false]); await E('(gitSekme("stok"), 0)'); tut('başka sayfada arama üst çubukta', [await ara(), await p.evaluate(() => document.querySelector('main > .topbar').children[1].className)], [[1, 'üst çubuk', true], 'arama-wrap']); await E('(gitSekme("ana"), 0)'); tut('dönünce yine ortada', await ara(), [1, 'orta', false]);
    await p.keyboard.press('Control+k'); await p.keyboard.type('stok kart'); await bekle(150); tut('Ctrl+K ortadaki kutuya yazar', await p.evaluate(() => [document.activeElement.id, document.querySelector('#anaAra .arama-sonuc').classList.contains('acik')]), ['globalArama', true]);
    await p.keyboard.press('Enter'); await bekle(200); tut('aramadan sayfa açılır, kutu yerine döner', [await sayfa(), await ara(), await p.$eval('#globalArama', i => i.value)], ['stok', [1, 'üst çubuk', true], '']); await E('(gitSekme("ana"), 0)');

    // Simgeler: açma ve düzenleme (kaldır, ekle, başa döndür, klavye, fare)
    await tikla('[data-simge="ozet"] .ana-b'); tut('Özet simgesi', await sayfa(), 'ozet');
    await duzen('ozet kardurumu takvim kasabanka stok'); await tikla('#anaDuzenle'); await bekle(80);
    tut('düzenlemede tek ana düğme', await p.evaluate(() => [...document.querySelectorAll('#panel-ana .btn:not(.secondary)')].filter(b => b.offsetParent).map(b => b.textContent)), ['Bitti']);
    await tikla('[data-simge="stok"] .ana-b'); tut('düzenlerken simge sayfa açmaz', await sayfa(), 'ana');
    await tikla('[data-anasil="kardurumu"]'); tut('kaldır', [await oku(), await cizili()], ['ozet takvim kasabanka stok', 'ozet takvim kasabanka stok']);
    await tikla('#anaEkle'); await bekle(100); tut('simge ekle penceresinde her sayfa var', await p.evaluate(() => { const v = [...document.querySelectorAll('.ana-kat [data-anakat]')].map(b => b.dataset.anakat), m = [...document.querySelectorAll('.sidebar .navbtn[data-tab]:not(.yetkisiz)')].map(b => b.dataset.tab).filter(t => t !== 'ana'); return m.filter(t => !v.includes(t)).concat(v.filter((t, i) => v.indexOf(t) !== i)); }), []);
    await tikla('[data-anakat="raporlar"]'); await tikla('[data-anakat="mizan"]'); await tikla('[data-anakat="ozet"]'); tut('pencereden ekle ve kaldır', [await oku(), await p.$eval('[data-anakat="mizan"]', b => [b.textContent.slice(-6), b.getAttribute('aria-pressed')])], ['takvim kasabanka stok raporlar mizan', ['Kaldır', 'true']]);
    await p.keyboard.press('Escape'); await bekle(80); tut('Esc pencereyi kapatır, düzenleme sürer', [await pencere(), await E('ANA.duzen')], ['', true]);
    await p.focus('#anaEkle'); await p.keyboard.press('Enter'); await bekle(100); await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Escape'); await bekle(80); tut('odak pencerede değilken de Esc yalnız pencereyi kapatır', [await pencere(), await E('ANA.duzen')], ['', true]);
    tut('kendi çizimi olmayan sayfa menüdeki simgesiyle', await p.evaluate(() => { const s = document.querySelector('[data-simge="mizan"] svg'); return s.innerHTML.length > 10 && s.getBoundingClientRect().width > 20; }), true);
    await p.focus('#anaTut-stok'); await p.keyboard.press('ArrowLeft'); tut('ok tuşuyla taşıma, odak kalır', [await oku(), await p.evaluate(() => document.activeElement.id)], ['takvim stok kasabanka raporlar mizan', 'anaTut-stok']);
    await p.keyboard.press('Delete'); tut('Delete ile kaldırma, odak yandakine geçer', [await oku(), await p.evaluate(() => document.activeElement.id)], ['takvim kasabanka raporlar mizan', 'anaTut-kasabanka']);
    const orta = k => p.evaluate(k => { const r = document.querySelector('#anaSimge [data-simge="' + k + '"] .ana-ik').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, k);
    await p.evaluate(() => scrollTo(0, 0)); await bekle(250); const a = await orta('mizan'), b = await orta('takvim'); await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(a[0] - 20, a[1] + 5); await p.mouse.move(b[0], b[1], { steps: 8 }); await bekle(300);
    tut('taşırken yeri görünür, Ekle sonda kalır', await p.evaluate(() => [!!document.querySelector('.ana-ucan'), document.querySelector('.ana-s.yer').dataset.simge, document.querySelector('.ana-s.ekle').style.order]), [true, 'mizan', '999']); await p.mouse.up(); await bekle(80);
    tut('fareyle taşıma', [await oku(), await cizili(), await p.evaluate(() => [!!document.querySelector('.ana-ucan'), document.body.className.includes('ana-suru')])], ['mizan takvim kasabanka raporlar', 'mizan takvim kasabanka raporlar', [false, false]]);
    tut('düzenlerken sağ tık menüsü açılmaz', await p.evaluate(() => { document.querySelector('#anaSimge .ana-s .ana-b').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })); return !!document.querySelector('.islem-menu.acik, .islem-menu:not([hidden]) button'); }), false);
    await tikla('#anaIlk'); tut('baştaki hâline döndür', [await oku(), await p.$eval('#anaIlk', b => b.hidden)], [ILK.yonetici, true]);
    await tikla('[data-anasil="ozet"]'); await E('(gitSekme("stok"), 0)'); await E('(gitSekme("ana"), 0)'); tut('sayfadan çıkınca düzenleme biter, düzen kalır', [await E('ANA.duzen'), await oku()], [false, ILK.yonetici.replace('ozet ', '')]);
    await duzen(''); tut('bütün simgeler kaldırılabilir', [await cizili(), await p.$eval('#anaDuzenle', b => b.offsetParent !== null)], ['', true]);

    // Yetki: göremediği sayfanın simgesi, kartı, Atölye'si yok; düzeni saklı kalır
    const rol = (izin, is) => p.evaluate(([izin, is]) => window.__ozerp.hesapla('(function(){ var e = sekmeIzinli, m = maliyetGorur, r = aktifRol; aktifRol = function(){ return "Deneme"; }; maliyetGorur = function(){ return false; }; sekmeIzinli = function(t){ return ' + JSON.stringify(izin) + '.indexOf(t) > -1; }; try { return ' + is + '; } finally { sekmeIzinli = e; maliyetGorur = m; aktifRol = r; } })()'), [izin, is]);
    await duzen('ozet kasabanka stok kardurumu takvim');
    tut('yetkisiz simge çizilmez, düzende saklıdır', await rol(['ana', 'ozet', 'takvim', 'stok'], '(anaCiz(), [anaGorunen().join(" "), anaListesi().join(" "), document.querySelectorAll("#anaSimge [data-simge]").length, byId("anaBekBlok").hidden, byId("anaSec").hidden])'), ['ozet stok takvim', 'ozet kasabanka stok kardurumu takvim', 3, true, true]);
    tut('yetkisiz sayfa eklenemez', await rol(['ana', 'ozet', 'stok'], '(anaDuzenle(), anaEkleAc(), (function(){ var r = Array.prototype.map.call(document.querySelectorAll(".ana-kat [data-anakat]"), function(x){ return x.dataset.anakat; }).sort().join(" "); byId("formOverlay").querySelector(".ana-kat"); anaBitir(true); return r; })())'), 'ozet stok'); await p.keyboard.press('Escape'); await bekle(80);
    tut('tutar görmeyen, tutarı pencerede de göremez', await rol(['ana', 'ozet', 'faturalar'], '(anaTum("tahsil"), [!!document.querySelector(".ana-tum [data-anagoz]"), /₺/.test(document.querySelector(".ana-tum").textContent), document.querySelectorAll(".ana-tum .ana-sat").length > 1])'), [false, false, true]); await p.keyboard.press('Escape'); await bekle(80);
    tut('Özet yetkisi yoksa Ana Sayfa da yok', await E('(function(){ var e = rolSekmeleri; rolSekmeleri = function(){ return ["operator", "stok"]; }; var r = aktifRol; aktifRol = function(){ return "Operatör"; }; try { return [sekmeIzinli("ana"), sekmeIzinli("stok")]; } finally { rolSekmeleri = e; aktifRol = r; } })()'), [false, true]);
    tut('rolün başlangıç düzeni ve görünümü', await E('["Muhasebe", "Kalite", "Yönetici"].map(function(x){ var r = aktifRol; aktifRol = function(){ return x; }; try { return [anaVarsayilan(), anaGorunum()]; } finally { aktifRol = r; } })'), [[ILK.muhasebe, 'ofis'], [ILK.uretim, 'atolye'], [ILK.yonetici, 'ofis']]);

    // Atölye: iş emri yokken de dolu; sayılar Özet'le, çubuklar üretim kayıtlarıyla aynı
    await duzen(ILK.yonetici); await atolye(); const kartlar = () => p.$$eval('#anaMakine > [data-oge]', x => x.map(e => e.dataset.oge).join(' ')), sayilar = () => p.$$eval('#anaSayi > [data-oge]', x => x.map(e => e.dataset.oge).join(' '));
    const kart = id => p.evaluate(id => { const e = document.querySelector('#anaMakine > [data-oge="' + id + '"]'), t = x => x.innerText.replace(/\s+/g, ' ').trim(); return e ? { ad: e.querySelector('.ana-mk-bas b').textContent, durum: e.querySelector('.ana-mk-bas small').textContent, renk: e.querySelector('.ana-ik').className.replace('ana-ik kucuk', '').trim(), say: e.querySelector('.ana-mk-say') ? t(e.querySelector('.ana-mk-say')) : '', cubuk: e.querySelectorAll('.ana-cubuk i').length, is: [...e.querySelectorAll('.ana-mk-is, .ana-mk-satir')].map(t), daha: e.querySelector('.ana-daha') ? t(e.querySelector('.ana-daha')) : '' } : null; }, id);
    const sayi = k => p.evaluate(k => { const e = document.querySelector('#anaSayi [data-oge="' + k + '"] .ana-kart'); return [e.querySelector('b').textContent, e.querySelector('small').textContent, !!e.querySelector('small.kir')]; }, k);
    tut('iş emri yokken', [await kartlar(), await sayilar(), (await kart('m1')).is, await p.$eval('#anaAcikta', e => e.textContent), await p.$eval('#anaDuzenle', b => b.textContent)], ['m1 m2 m3', 'uretilen ay fire duran', ['Son parça Gövde A'], '', 'Atölyeyi düzenle']);
    tut('kartta son üretim günü', await kart('m3'), { ad: 'Dik işlem merkezi', durum: 'Bugün kayıt yok', renk: '', say: '220 adet · dün', cubuk: 14, is: ['Son parça Kapak B'], daha: '' });
    tut('sayılar Özet\'le aynı', [(await sayi('ay'))[0], (await sayi('fire'))[0], (await sayi('uretilen'))[1]], await E('(function(){ var a = thisMonthKey(), v = ozetUretimKovala(function(g){ return g.slice(0, 7); })[a].adet, d = ozetUretimKovala(function(g){ return g; }, "2026-12-07", "2026-12-07")["2026-12-07"].adet; return [fmt(Math.round(v)), "%" + fmt2(ozetAyDeger(a).fireOran), "dün " + fmt(Math.round(d))]; })()'));
    tut('çubukların toplamı kayıtlarla aynı', await p.$$eval('#anaMakine .ana-cubuk', x => x.map(e => [...e.children].reduce((t, i) => t + Number((/· ([\d.]+) adet/.exec(i.title) || [0, '0'])[1].replace('.', '')), 0))), await E('["m1", "m2", "m3"].map(function(m){ return toplamla(state.uretim.filter(function(k){ return k.makineId === m && k.tarih >= "2026-11-25" && k.tarih <= "2026-12-08"; }), function(k){ return k.adet; }); })'));
    tut('atölyede tutar yok', await p.evaluate(() => /[₺€]/.test(document.getElementById('panel-ana').innerText)), false);
    // birkaç günlük kayıt günlere bölünür, gelecek güne yazılmaz
    tut('birkaç günlük kayıt', await E('(function(){ var e = state.uretim; state.uretim = [{ id: "g", tarih: "2026-12-07", bitisTarih: "2026-12-10", makineId: "m1", urunId: "s1", adet: 400, fireAdet: 0 }]; try { var u = anaUretim().m1; return [u.son, Object.keys(u.gun).sort().map(function(g){ return u.gun[g].a; })]; } finally { state.uretim = e; } })()'), ['2026-12-08', [100, 100]]);
    // makinenin penceresi: günler, üretim girişine makine seçili geçiş
    await tikla('[data-anamk="m2"]'); await bekle(120); tut('makine penceresi', [await pencere(), await p.evaluate(() => [document.querySelectorAll('.ana-mkp div.ana-sat').length, (document.querySelector('.ana-mkp').innerText.match(/[₺€]/g) || []).length])], ['CNC Torna 2', [await E('Object.keys(anaUretim().m2.gun).filter(function(g){ return g >= "2026-11-25"; }).length'), 0]]);
    await tikla('.ana-mkp [data-anagir]'); await bekle(300); tut('Üretim gir makineyi seçer', [await sayfa(), await pencere(), await p.$eval('#uMakine', x => x.value)], ['uretim', '', 'm2']); await E('(gitSekme("ana"), 0)');

    // İş emri varken Üretim Planı'ndaki sıra, kalan adet, gecikme, duruş
    await E(`(function(){ var u = state.uretim.find(function(k){ return k.makineId === "m1"; }), I = function(id, m, bas, plan, ek){ return Object.assign({ id: id, isEmriNo: "İE-" + id, stokId: "s1", urunAdi: "Parça " + id, planlanan: plan, planMakineId: m, planBaslangic: bas, termin: "2026-12-30", durum: "Açık", oncelik: "Normal", gerekliOperasyonlar: [] }, ek); };
      state.isemirleri = [I("3", "m1", "2026-12-10", 300), I("1", "m1", "2026-12-01", 1000, { termin: "2026-12-05" }), I("2", "m1", "2026-12-10", 200, { oncelik: "Acil" }), I("4", "m1", "2026-12-12", 50), I("5", "m1", "2026-12-13", 60), I("6", "m2", "2026-12-02", 100, { durum: "İptal" }), I("7", "", "", 700), I("8", "m2", "2026-12-03", 40)];
      state.uretim = state.uretim.concat([Object.assign({}, u, { id: "az1", isEmriId: "1", adet: 400, tarih: "2026-12-07" }), Object.assign({}, u, { id: "az2", isEmriId: "8", adet: 40, tarih: "2026-12-07" })]);
      state.duruslar = state.duruslar.concat([{ id: "az", makineId: "m3", tarih: "2026-12-08", baslangic: "09:10", bitis: "", neden: "Arıza" }]); anaCiz(); return 0; })()`);
    const m1 = await kart('m1'); tut('makinenin sırası Üretim Planı\'yla aynı', [m1.is, m1.daha], [['Sıradaki iş Parça 1 600 kaldı İE-1 · 400 / 1.000 · 3 gün gecikti', 'Parça 2 acil 200', 'Parça 3 300'], '+2 iş daha']);
    tut('ilerleme çubuğu', await p.$eval('#anaMakine .ana-yol i', i => i.style.width), '40%'); tut('iptal ve biten iş sırada değil', (await kart('m2')).is.length === 1 && /^Son parça/.test((await kart('m2')).is[0]), true);
    tut('duruştaki makine', [(await kart('m3')).durum, (await kart('m3')).renk, await sayi('duran')], ['Duruşta · Arıza · 50 dk', 'dur', ['1', 'Dik işlem merkezi', true]]);
    tut('açık iş emri sayısı', [await sayilar(), await sayi('acik')], ['uretilen acik fire duran', ['6', '1 gecikmiş', true]]); tut('kartındaki arıza ve bakım', await E('["Arızalı", "Bakımda", "Aktif"].map(function(x){ var d = anaDurum({ id: "yok", durum: x }, null); return d.t + " " + d.ad; })'), ['dur Arızalı', 'cik Bakımda', ' Üretim kaydı yok']);
    tut('makinesi seçilmemiş işler ayrı', await p.$eval('#anaAcikta', e => e.innerText.replace(/\s+/g, ' ').trim()), 'Makinesi seçilmemiş · 1 Parça 7 700');
    await tikla('[data-anamk="m1"]'); await bekle(120); tut('pencerede bütün sıra', await p.$$eval('.ana-mkp button.ana-sat', x => x.map(b => b.dataset.git)), ['1', '2', '3', '4', '5'].map(x => 'isemirleri|' + x)); await tikla('.ana-mkp [data-git="isemirleri|3"]'); await bekle(300); tut('pencereden iş emri açılır', [await sayfa(), await pencere()], ['isemirleri', '']); await E('(gitSekme("ana"), 0)');
    tut('görünüm hatırlanır', [await E('anaGorunum()'), await p.$eval('#anaOfis', e => e.hidden)], ['atolye', true]); await tikla('#anaMakine .ana-mk-is'); await bekle(300); tut('iş satırı iş emrini açar', await sayfa(), 'isemirleri'); await E('(gitSekme("ana"), 0)');
    tut('İş Emirleri yetkisi yoksa iş satırı düğme değil, sayısı yok', await rol(['ana', 'ozet', 'kayitlar'], '(anaCiz(), [document.querySelectorAll("#anaAtolye button.ana-mk-satir, #anaAtolye .ana-daha").length, anaSayiGorunen().join(" ")])'), [0, 'uretilen fire']); await E('(anaCiz(), 0)');
    await tikla('[data-oge="acik"] .ana-kart'); await bekle(150); tut('sayı sayfasını açar', await sayfa(), 'isemirleri'); await E('(gitSekme("ana"), 0)');

    // Atölyeyi düzenleme: sayılar ve makineler (kaldır, ekle, taşı), kartta görünenler, başa döndür
    const at = () => E('[anaAlan("anaSayi"), anaAlan("anaMakine"), anaAlan("anaParca")]'), dz = (a, m, r) => E('(ANA.yerel.anaSayi = ' + JSON.stringify(a) + ', ANA.yerel.anaMakine = ' + JSON.stringify(m) + ', ANA.yerel.anaParca = ' + JSON.stringify(r) + ', anaCiz(), 0)');
    await tikla('#anaDuzenle'); await bekle(80); tut('atölye düzenlemesi', await p.evaluate(() => [document.getElementById('anaOfis').hidden, [...document.querySelectorAll('#panel-ana .btn:not(.secondary)')].filter(b => b.offsetParent).map(b => b.textContent), document.querySelectorAll('#anaAtolye .ana-tutamak').length, document.getElementById('anaIlk').hidden]), [true, ['Bitti'], 7, true]);
    await p.mouse.click(...await p.$eval('[data-oge="m1"] .ana-mk-is', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + 30, r.top + 20]; })); await bekle(80); tut('düzenlerken kart ve iş açılmaz', [await sayfa(), await pencere()], ['ana', '']);
    await tikla('[data-anasil="fire"]'); await tikla('[data-anasil="m2"]'); tut('sayı kaldırma ve makine gizleme', [await sayilar(), await kartlar(), await at(), await p.$$eval('#anaParca [data-anageri]', x => x.map(b => b.textContent))], ['uretilen acik duran', 'm1 m3', ['uretilen acik duran', 'm1 m3 -m2', null], ['+ CNC Torna 2']]);
    await tikla('#anaSayiEkle'); await bekle(100); tut('sayı listesi', await p.$$eval('.ana-kat [data-anakat]', x => x.map(b => b.dataset.anakat).join(' ')), 'uretilen hafta ay fire acik duran durus teslim bakim stok'); await tikla('[data-anakat="hafta"]'); await tikla('[data-anakat="uretilen"]'); await p.keyboard.press('Escape'); await bekle(80); tut('listeden ekle ve kaldır', [await sayilar(), await E('ANA.duzen')], ['acik duran hafta', true]);
    await tikla('[data-anageri="m2"]'); tut('gizli makine geri gelir', [await kartlar(), await p.$$eval('[data-anageri]', x => x.length)], ['m1 m3 m2', 0]);
    await p.focus('#anaMakTut-m2'); await p.keyboard.press('ArrowLeft'); tut('makine ok tuşuyla taşınır, odak kalır', [await kartlar(), await p.evaluate(() => document.activeElement.id)], ['m1 m2 m3', 'anaMakTut-m2']);
    await p.focus('#anaSayiTut-hafta'); await p.keyboard.press('Delete'); tut('Delete ile sayı kaldırma', [await sayilar(), await p.evaluate(() => document.activeElement.id)], ['acik duran', 'anaSayiTut-duran']);
    const yeri = s => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + 30]; }, s); await p.evaluate(() => scrollTo(0, 0)); await p.setViewportSize({ width: 1440, height: 1300 }); await bekle(250); const x3 = await yeri('[data-oge="m3"]'), x1 = await yeri('[data-oge="m1"]');
    await p.mouse.move(...x3); await p.mouse.down(); await p.mouse.move(x3[0] - 20, x3[1] + 5); await p.mouse.move(...x1, { steps: 8 }); await bekle(300); tut('taşırken yeri görünür', await p.evaluate(() => [!!document.querySelector('.ana-ucan'), document.querySelector('.ana-oge.yer').dataset.oge]), [true, 'm3']); await p.mouse.up(); await bekle(80); tut('makine fareyle taşınır', [await kartlar(), (await at())[1]], ['m3 m1 m2', 'm3 m1 m2']); await p.setViewportSize({ width: 1440, height: 900 });
    await tikla('[data-anaparca="gunler"]'); await tikla('[data-anaparca="sira"]'); tut('kartta görünenler', [await p.$$eval('#anaMakine .ana-cubuk, #anaMakine .ince', x => x.length), await p.$$eval('#anaMakine .ana-mk-is', x => x.length), (await at())[2]], [0, 3, 'is']);
    await tikla('[data-anaparca="is"]'); await tikla('[data-anaparca="sira"]'); tut('ilk iş kapalıyken sıra ilk işten başlar', (await kart('m1')).is, ['Parça 1 3 gün gecikti 600', 'Parça 2 acil 200']);
    await tikla('#anaIlk'); tut('atölye başa döner', [await sayilar(), await kartlar(), await p.$$eval('#anaMakine .ana-cubuk', x => x.length), await p.$eval('#anaIlk', b => b.hidden)], ['uretilen acik fire duran', 'm1 m2 m3', 3, true]);
    await tikla('[data-anasil="m1"]'); await tikla('[data-anagor="ofis"]'); await tikla('#anaBitti'); tut('Bitti düzeni bırakır, simgelere dokunmaz', [await kartlar(), await E('ANA.duzen'), await oku(), await p.$$eval('#anaAtolye .ana-tutamak, #anaAtolye .sil', x => x.length)], ['m2 m3', false, ILK.yonetici, 0]);
    tut('gizli makinenin işleri "seçilmemiş"e düşmez, sayılarda kalır', [await p.$eval('#anaAcikta h2', e => e.textContent), (await sayi('acik'))[0]], ['Makinesi seçilmemiş · 1', '6']);
    await dz('fire yok fire toString uretilen', 'yok m3 -m9 m3', ''); tut('bozuk kayıt düzeltilir, yazmayan makine sona gelir', [await sayilar(), await kartlar(), await p.$$eval('#anaMakine .ana-mk-satir, #anaMakine .ana-cubuk', x => x.length)], ['fire uretilen', 'm3 m1 m2', 0]);
    await dz('', '-m1 -m2 -m3', 'gunler'); tut('hepsi gizliyken yol gösterir', [await sayilar(), await kartlar(), /Makinelerin hepsi gizli/.test(await p.$eval('#anaAcikta', e => e.textContent)), await p.$eval('#anaDuzenle', b => b.offsetParent !== null)], ['', '', true, true]);
    await E('(ANA.yerel = { anaDuzen: ANA.yerel.anaDuzen }, anaCiz(), 0)');

    // Canlı makine: köprü bağlıysa durumu; köprü susarsa "Veri gelmiyor"
    await p.evaluate(() => { const T = window.__anaT = { cnc_kopru: [{ id: 'k', son: '2026-12-08T09:59:50+03:00' }], cnc_canli: [{ makine_id: 'm1', kopru: 'k', durum: 'calisiyor', durum_bas: '2026-12-08T09:18:00+03:00', program: 'O9', sayac: 120, hedef: 300 }, { makine_id: 'm3', kopru: 'k', durum: 'alarm', durum_bas: '2026-12-08T09:50:00+03:00' }] }; window.__anaSb = { from: ad => ({ select: () => Promise.resolve({ data: T[ad], error: null }) }) }; });
    await E('(window.__anaE = { sb: cncSb, k: CNC.kurulu, o: CNC.ornek, y: state.makineler.map(function(m){ return m.cncYontem; }) }, cncSb = window.__anaSb, CNC.kurulu = null, CNC.ornek = null, CNC.farklar = [], CNC.kayma = 0, state.makineler.forEach(function(m){ m.cncYontem = "focas"; }), ANA.okundu = 0, anaCiz(), anaCncOku(), 0)'); await bekle(120);
    const durum = () => p.$$eval('#anaMakine .ana-mk-bas small', x => x.slice(0, 3).map(e => e.textContent)); const d1 = await durum(); tut('canlı durum', [/^Çalışıyor · 120 \/ 300$/.test(d1[0]), /^Alarm/.test(d1[2])], [true, true]);
    await p.evaluate(() => { window.__anaT.cnc_kopru[0].son = '2026-12-08T09:40:00+03:00'; }); await E('(ANA.okundu = 0, anaCncOku(), 0)'); await bekle(120); tut('köprü susunca çalışıyor demez', /^Veri gelmiyor/.test((await durum())[0]), true);
    await E('(cncSb = window.__anaE.sb, CNC.kurulu = window.__anaE.k, CNC.ornek = window.__anaE.o, CNC.farklar = [], CNC.kayma = 0, CNC.kopru = {}, state.makineler.forEach(function(m, i){ if (window.__anaE.y[i] === undefined) delete m.cncYontem; else m.cncYontem = window.__anaE.y[i]; }), ANA.canli = null, 0)');

    // Her boyda sığar (atölye ve ofis, ikisinin düzenlemesi)
    for (const [w, h] of [[1440, 900], [960, 800], [390, 844], [320, 640]]){
      await p.setViewportSize({ width: w, height: h }); await bekle(100); const r = [], olc = () => p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('#panel-ana :is(.ana-ad, .ana-kart, .ana-mk, .ana-mk-ust, .ana-mk-is, .ana-mk-is > span, .ana-parca button, h2, .ana-sec button, .btn)')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.slice(0, 20))]);
      for (const gor of [atolye, ofis]){ await gor(); r.push(await olc()); await tikla('#anaDuzenle'); await bekle(40); r.push(await olc()); await tikla('#anaBitti'); } tut(w + ' px sığar', r, [[0, []], [0, []], [0, []], [0, []]]);
    }
  } finally {
    await p.setViewportSize(boy); await E('(state.isemirleri = window.__anaS.ie, state.duruslar = window.__anaS.du, state.uretim = window.__anaS.ur, ANA.duzen && anaBitir(true), ANA.yerel = {}, localStorage.removeItem("ozerp_ana_gorunum"), anaCiz(), 0)');
    if (giris) await p.evaluate(() => document.getElementById('userGateOverlay').classList.add('open'));
  }
  return { l, n: tut.n };
}

async function acilisDene(tarayici, saat){
  const l = [], tut = denetim(l), hatalar = [];
  async function cihaz(B, boy){
    const ctx = await tarayici.newContext(Object.assign({ viewport: { width: 1400, height: 900 }, timezoneId: 'Europe/Istanbul', locale: 'tr-TR', serviceWorkers: 'block' }, boy)); await B.kur(ctx);
    await ctx.addInitScript(a => { if (location.protocol === 'about:') return; if (!localStorage.getItem('deneme')){ localStorage.setItem('deneme', '1'); localStorage.setItem(a[0], JSON.stringify(a[1])); } }, [OTURUM, B.oturumNesnesi()]);
    const C = { p: null }; C.sayfa = async adres => { if (C.p) await C.p.close(); C.p = await ctx.newPage(); if (!C.gercekSaat) await C.p.clock.setFixedTime(new Date(saat)); C.p.on('pageerror', e => hatalar.push('sayfa hatası: ' + e.message)); await C.p.goto(ADRES + (adres || '')); };
    C.bekle = (f, a) => C.p.waitForFunction(f, a, { timeout: 20000 }); C.hazir = () => C.bekle(() => !document.getElementById('acilisEkrani') && /bağlı/.test(document.getElementById('statusBox').textContent) && document.getElementById('guncelNot').hidden);
    C.giris = async (id, sifre) => { await C.bekle(() => document.querySelector('#userGateOverlay.open') && !document.getElementById('acilisEkrani')); await C.p.click('[data-gateuser="' + id + '"]'); await C.p.fill('#gatePw1', sifre); await C.p.click('#gateGirisBtn'); await C.bekle(() => !document.querySelector('#userGateOverlay.open')); await C.p.waitForTimeout(250); };
    C.yer = () => C.p.evaluate(() => [document.querySelector('section.panel.active').id.slice(6), location.hash]); C.simgeler = () => C.p.$$eval('#anaSimge [data-simge]', x => x.map(e => e.dataset.simge).join(' ')); C.kapat = () => ctx.close(); return C;
  }
  const yeni = () => { const v = veriKur(); v['kullanicilar/k4'] = Object.assign({ ad: 'Muhasebe Dört', rol: 'Muhasebe' }, parola('4444')); return sahteBulut(v); };
  const isler = [
    async function acilisAdresi(){
      const C = await cihaz(yeni()); C.gercekSaat = true; // sabit saat, tarayıcının "bu sayfa nasıl açıldı" bilgisini (performance) boşaltıyor
      await C.sayfa(); await C.giris('k1', '1111'); await C.hazir(); await C.p.waitForTimeout(400);
      tut('program Ana Sayfa ile açılır', await C.yer(), ['ana', '#ana']); tut('açılışta tutar yok', await C.p.evaluate(() => /[₺€]/.test(document.getElementById('panel-ana').innerText)), false);
      tut('açılışta Özet çizilmez', await C.p.$$eval('#ozetCards .card', x => x.length), 0);
      for (const [adres, yer] of [['#ozet', ['ana', '#ana']], ['#/ozet', ['ozet', '#/ozet']], ['#faturalar', ['faturalar', '#faturalar']], ['#yokboyle', ['ana', '#ana']]]){ await C.sayfa(adres); await C.hazir(); await C.p.waitForTimeout(300); tut('adres ' + adres, await C.yer(), yer); }
      await C.sayfa(); await C.hazir(); await C.p.waitForTimeout(200); await C.p.click('[data-simge="ozet"] button'); await C.p.waitForTimeout(200); tut('Özet simgesi Özet\'i açar', await C.yer(), ['ozet', '#ozet']);
      await C.p.reload(); await C.hazir(); await C.p.waitForTimeout(300); tut('yenileyince Özet\'te kalır', await C.yer(), ['ozet', '#ozet']);
      await C.p.goBack(); await C.p.waitForTimeout(300); tut('Geri Ana Sayfa\'ya döner', (await C.yer())[0], 'ana');
      const sekmede = s => C.p.evaluate(s => { let ac = ''; window.open = x => { ac = x; }; document.querySelector(s).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 200 })); [...document.querySelectorAll('.islem-menu button')].find(b => /Yeni sekmede aç/.test(b.textContent)).click(); return ac.slice(ac.indexOf('#')); }, s);
      tut('yeni sekmede aç: menüden ve simgeden', [await sekmede('.sidebar .navbtn[data-tab="ozet"]'), await sekmede('[data-simge="ozet"] button'), await sekmede('.sidebar .navbtn[data-tab="stok"]')], ['#/ozet', '#/ozet', '#stok']); await C.kapat();
    },
    async function duzenKayitta(){
      const B = yeni(), C = await cihaz(B); await C.sayfa(); await C.giris('k1', '1111'); await C.hazir(); await C.p.waitForTimeout(800); B.yazma.length = 0;
      await C.p.click('#anaDuzenle'); for (const t of ['stok', 'uretim', 'isemirleri', 'alisfatura', 'sevkiyat', 'siparisler', 'takvim']) await C.p.click('[data-anasil="' + t + '"]'); await C.p.click('#anaBitti'); await C.bekle(() => /Ana sayfanız kaydedildi/.test(document.getElementById('toast').textContent));
      const D = 'ozet faturalar carihesap kasabanka kardurumu'; tut('düzen kullanıcı kaydında', [B.docs['kullanicilar/k1'].anaDuzen, B.docs['kullanicilar/k1'].rol, !!B.docs['kullanicilar/k1'].parolaHash, B.docs['kullanicilar/k3'].anaDuzen], [D, 'Yönetici', true, undefined]);
      tut('yalnız kendi kaydı yazılır, işlem geçmişine girmez', Array.from(new Set(B.yazma.map(y => y[1]))), ['kullanicilar/k1']);
      const T = await cihaz(B, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await T.sayfa(); await T.giris('k1', '1111'); await T.hazir(); await T.p.waitForTimeout(300); tut('telefonda aynı düzen', await T.simgeler(), D);
      for (const [w, yazi] of [[390, ''], [320, ''], [320, 'DejaVu Sans']]){ await T.p.setViewportSize({ width: w, height: 700 }); await T.p.evaluate(f => { document.querySelectorAll('#altCubuk button').forEach(b => { b.style.fontFamily = f; }); }, yazi); await T.p.waitForTimeout(100); tut(w + ' px alt çubuk' + (yazi ? ', geniş yazı tipi' : ''), await T.p.evaluate(() => { const c = document.getElementById('altCubuk'), b = [...c.children]; return [b.map(x => x.textContent.replace(/\d+$/, '')).join(' '), b.every(x => x.scrollWidth <= x.clientWidth + 1 && x.offsetHeight >= 44 && x.offsetHeight <= 56), c.scrollWidth <= innerWidth, document.querySelector('#altCubuk .active').dataset.alt]; }), ['Ana Sayfa Özet Takvim Ara Favoriler Menü', true, true, 'ana']); }
      // parmakla taşıma
      await T.p.setViewportSize({ width: 390, height: 844 }); await T.p.tap('#anaDuzenle'); await T.p.waitForTimeout(150);
      const s = await T.p.context().newCDPSession(T.p), yer = q => T.p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, q), a = await yer('#anaTut-kardurumu .ana-ik'), b = await yer('#anaTut-faturalar .ana-ik');
      await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] }); for (let i = 1; i <= 8; i++) await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }] });
      await T.p.waitForTimeout(250); await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await T.p.tap('#anaBitti'); await T.p.waitForTimeout(500);
      tut('telefonda taşınan düzen kaydedilir', B.docs['kullanicilar/k1'].anaDuzen, 'ozet kardurumu faturalar carihesap kasabanka');
      // Atölye düzeni de kişinin kendi kaydında; parmakla yalnız tutamaktan taşınır, kartın üstünden sayfa kayar
      B.yazma.length = 0; await T.p.tap('[data-anagor="atolye"]'); await T.p.waitForTimeout(150); const M = await T.p.$$eval('#anaMakine > [data-oge]', x => x.map(e => e.dataset.oge)); tut('taklit bulutta iki makineden çok var', M.length > 1, true); await T.p.tap('#anaDuzenle'); await T.p.waitForTimeout(150); await T.p.tap('#anaSayi [data-anasil="fire"]');
      const cek = async (bas, son) => { await T.p.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), bas); await T.p.waitForTimeout(100); const a = await yer(bas), b = son ? await yer(son) : { x: a.x, y: a.y - 200 }; await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] }); for (let i = 1; i <= 8; i++) await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }] }); await T.p.waitForTimeout(200); const u = await T.p.evaluate(() => !!document.querySelector('.ana-ucan')); await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await T.p.waitForTimeout(150); return u; };
      tut('kartın üstünden parmakla taşınmaz', await cek('#anaMakine > [data-oge]:nth-child(2) .ana-mk-bas b'), false); tut('tutamaktan taşınır', await cek('#anaMakTut-' + M[1], '#anaMakTut-' + M[0]), true); await T.p.tap('#anaBitti'); await T.p.waitForTimeout(500);
      const k1 = B.docs['kullanicilar/k1']; tut('atölye düzeni kullanıcı kaydında', [k1.anaMakine, k1.anaSayi.split(' ').includes('fire'), k1.anaDuzen, Array.from(new Set(B.yazma.map(y => y[1]).filter(y => /^kullanicilar/.test(y)))), /anaMakine|anaSayi/.test(JSON.stringify(Object.keys(B.docs).filter(y => /^islemGecmisi/.test(y)).map(y => B.docs[y])))], [[M[1], M[0]].concat(M.slice(2)).join(' '), false, 'ozet kardurumu faturalar carihesap kasabanka', ['kullanicilar/k1'], false]);
      await C.sayfa(); await C.hazir(); await C.p.waitForTimeout(300); await C.p.click('[data-anagor="atolye"]'); await C.p.waitForTimeout(200); tut('başka cihazda aynı atölye', await C.p.$$eval('#anaMakine > [data-oge]', x => x.map(e => e.dataset.oge)), [M[1], M[0]].concat(M.slice(2))); await T.kapat(); await C.kapat();
    },
    async function roller(){
      const B = yeni(), C = await cihaz(B); await C.sayfa(); await C.giris('k4', '4444'); await C.hazir(); await C.p.waitForTimeout(300);
      tut('muhasebe kendi düzeniyle açılır', [(await C.yer())[0], (await C.simgeler()).split(' ').slice(0, 3)], ['ana', ['ozet', 'faturalar', 'alisfatura']]);
      await C.p.click('#anaDuzenle'); await C.p.click('[data-anasil="bordro"]'); await C.p.waitForTimeout(100); await C.p.evaluate(() => document.querySelector('#activeUserBox button').click()); await C.p.waitForTimeout(300);
      tut('çıkınca yarım düzenleme kapanır', await C.p.$eval('#anaBitti', b => b.hidden), true); await C.giris('k4', '4444'); await C.p.waitForTimeout(400); tut('yapılan değişiklik kaydedilmiştir', [/bordro/.test(await C.simgeler()), /bordro/.test(B.docs['kullanicilar/k4'].anaDuzen), !!B.docs['kullanicilar/k4'].anaDuzen], [false, false, true]);
      await C.p.evaluate(() => document.querySelector('#activeUserBox button').click()); await C.giris('k2', '2222'); await C.p.waitForTimeout(300);
      tut('Özet\'i görmeyen Operatör kendi sayfasıyla açar', await C.p.evaluate(() => [document.querySelector('section.panel.active').id, document.querySelector('.sidebar .navbtn[data-tab="ana"]').classList.contains('yetkisiz')]), ['panel-isemirleri', true]);
      await C.sayfa(); await C.hazir(); await C.p.waitForTimeout(300); tut('Operatör yeniden açınca da', (await C.yer())[0], 'isemirleri'); await C.kapat();
    },
    // r495: Geri en fazla Ana Sayfa'ya kadar gider; logo Ana Sayfa'yı açar
    async function geriDibi(){
      const C = await cihaz(yeni()), bekle = ms => C.p.waitForTimeout(ms), git = async (...s) => { for (const t of s) await C.p.evaluate(t => document.querySelector('.sidebar .navbtn[data-tab="' + t + '"]').click(), t); await bekle(200); };
      const geri = async () => { await C.p.goBack(); await bekle(250); }, sayfa = async () => (await C.yer())[0], bildirim = () => C.p.evaluate(() => /Bir kez daha Geri/.test(document.getElementById('toast').textContent)), dugme = () => C.p.$eval('#geriBtn', b => [b.disabled, !!b.offsetParent]);
      const dipte = async ad => { tut(ad + ': Geri düğmesi yok', [await C.yer(), await dugme()], [['ana', '#ana'], [true, false]]); await geri(); tut(ad + ': tarayıcının Geri\'si Ana Sayfa\'da kalır', [await C.yer(), await bildirim()], [['ana', '#ana'], true]); };
      await C.sayfa(); await C.giris('k1', '1111'); await C.hazir(); await bekle(300);
      await C.p.click('[data-simge="stok"] button'); await git('faturalar', 'carihesap'); await geri(); tut('Geri önceki sayfaya döner', await C.yer(), ['faturalar', '#faturalar']);
      await C.p.click('#geriBtn'); await bekle(250); await C.p.click('#geriBtn'); await bekle(250); await dipte('Geri ile gelinen Ana Sayfa');
      await C.p.goForward(); await bekle(250); await C.p.goForward(); await bekle(250); tut('İleri', await sayfa(), 'stok');
      await git('faturalar', 'carihesap', 'giderler', 'ana'); await dipte('menüden');
      await C.p.click('[data-simge="faturalar"] button'); await git('stok'); await C.p.click('.sidebar .brand'); await bekle(200); await dipte('logodan');
      await C.p.click('#anaDuzenle'); await C.p.click('#anaEkle'); await bekle(100); await geri(); tut('açık pencerede Geri yalnız pencereyi kapatır', [await sayfa(), await C.p.$eval('#formOverlay', e => e.classList.contains('open'))], ['ana', false]); await C.p.click('#anaBitti'); await dipte('pencereden sonra');
      await C.p.reload(); await C.hazir(); await bekle(300); tut('dipte yenileyince', await C.yer(), ['ana', '#ana']);
      // Ana Sayfa'dan hemen başka sayfaya geçilirse o sayfa kalır, Geri Ana Sayfa'ya döner
      await git('stok', 'faturalar', 'ana', 'giderler'); tut('hızlı geçiş', [await C.yer(), await dugme()], [['giderler', '#giderler'], [false, true]]); await C.p.click('#geriBtn'); await bekle(250); await C.p.click('#anaDuzenle'); await C.p.click('#anaBitti'); await dipte('hızlı geçişten sonra');
      // sayfa içindeki bağlantı (href="#stok"): satırı tarayıcı ekler, Geri düğmesi çalışır, sıra bozulmaz
      await git('faturalar'); await C.p.evaluate(() => { location.hash = '#stok'; }); await bekle(250); tut('bağlantıyla açılan sayfada Geri', [await sayfa(), await dugme()], ['stok', [false, true]]); await C.p.click('#geriBtn'); await bekle(250); tut('bağlantıdan Geri', await sayfa(), 'faturalar');
      await C.p.evaluate(() => { location.hash = '#stok'; }); await bekle(250); await git('ana'); await dipte('bağlantıdan sonra');
      // tarayıcı en çok 50 satır tutar: ilk satır düşmüş olsa da Geri eski sayfalara inmez
      for (let i = 0; i < 30; i++) await C.p.evaluate(() => ['stok', 'faturalar'].forEach(t => document.querySelector('.sidebar .navbtn[data-tab="' + t + '"]').click())); await git('ana'); await dipte('60 sayfadan sonra');
      await C.sayfa('#faturalar'); await C.hazir(); await bekle(300); await git('stok'); await C.p.click('.sidebar .brand'); await bekle(200); await dipte('bağlantıyla açılan programda');
      await C.p.goBack(); await C.p.waitForTimeout(300); tut('ikinci Geri programdan çıkar', C.p.url(), 'about:blank'); await C.kapat();
      const T = await cihaz(yeni(), { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await T.sayfa('#faturalar'); await T.giris('k1', '1111'); await T.hazir(); await T.p.waitForTimeout(300);
      await T.p.tap('#altCubuk [data-alt="menu"]'); await T.p.tap('#telPanel [data-tpev]'); await T.p.waitForTimeout(250); tut('telefonda menüdeki logo', [await T.yer(), await T.p.$eval('#telPanel', e => e.classList.contains('acik'))], [['ana', '#ana'], false]);
      await T.p.tap('#altCubuk [data-alt="menu"]'); await T.p.waitForTimeout(100); await T.p.goBack(); await T.p.waitForTimeout(250); tut('telefonda Geri önce menüyü kapatır', [await T.yer(), await T.p.$eval('#telPanel', e => e.classList.contains('acik'))], [['ana', '#ana'], false]); await T.kapat();
      const O = await cihaz(yeni()); await O.sayfa(); await O.giris('k2', '2222'); await O.hazir(); await O.p.waitForTimeout(300); await O.p.evaluate(() => { const b = [...document.querySelectorAll('.sidebar .navbtn[data-tab]')].filter(b => !b.classList.contains('yetkisiz') && !b.classList.contains('active')); b[b.length - 1].click(); }); await O.p.waitForTimeout(150); const once = (await O.yer())[0];
      await O.p.click('.sidebar .brand'); await O.p.waitForTimeout(200); tut('Ana Sayfa\'yı görmeyen Operatörde logo kendi ilk sayfasını açar', [once !== 'isemirleri', (await O.yer())[0]], [true, 'isemirleri']); await O.kapat();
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
  await p.goto('http://127.0.0.1:' + s.port + '/'); await p.waitForFunction(() => window.__ozerp && window.__ozerp.state().config && document.querySelector('#anaSimge .ana-s')); await p.waitForTimeout(500);
  const r = await Promise.all([anaDene(p), acilisDene(b, SAAT)]), l = r[0].l.concat(r[1].l, hata);
  console.log((r[0].n + r[1].n) + ' denetim, ' + l.length + ' hata, ' + (Date.now() - t) + ' ms\n' + l.join('\n')); await b.close(); s.sunucu.close(); process.exit(l.length ? 1 : 0);
})();
