-- OzERP · sunucu yetkisi (r502)
--
-- Rol yetkilerini veritabanında da uygular. Giriş değişmez: herkes yine kendi Supabase hesabıyla, sonra "Kim kullanıyor?"
-- ekranından kendi adı ve parolasıyla girer. Adım adım kurulum: supabase/README.md
--
-- NASIL: Supabase › SQL Editor › New query'ye yapıştırıp Run. Eksik bir şey varsa HİÇBİR ŞEYİ DEĞİŞTİRMEDEN durur ve
-- eksikleri yazar. Bitince alttaki tabloda her hesabın ne görebileceği çıkar. Tekrar çalıştırmak zararsızdır.
-- GERİ ALMAK: supabase/yetki-geri-al.sql (bir dakikada eski hâline döner, kayıt kaybolmaz).
--
-- Ne değişir:
--  1. Kimlik: hesap (e-posta), Kullanıcılar ekranında bağlandığı kişi(ler)in yetkisini alır (kullanicilar.epostalar).
--     Bir hesabı birkaç kişi kullanıyorsa hesap hepsinin yetkisini birden alır. Hiç kimseye bağlı olmayan hesap kayıt göremez.
--  2. Okuma: her belge bir alandadır (ozerp_alan); hesap yalnız kendi alanlarını alır:
--       genel      üretim, stok, iş emri, sipariş, kalite, bakım, cari kartlar, personel listesi, ayarlar…   herkes
--       satis      teklif, fiyat listesi, görüşme, satış faturası, tahsilat, satış iadesi                    üretim dışı bir sayfası olan rol
--       para       kasa / banka, gider, ödeme, çek, muhasebe, bordro, maaş, telefon, ortaklar hesabı,        "maliyet" işaretli ya da
--                  kredi, sabit kıymet, maliyet hesapları, kapasite planının giderleri                       para sayfası olan rol
--       yonetici   ayrılamayan eski kayıtlar                                                                 yalnız Yönetici
--  3. Yazma: Kullanıcılar › Rol yetkileri'ndeki ekle / düzenle / sil burada da geçerlidir. Kullanıcıları, rolleri, yetkileri ve onay
--     sınırlarını yalnız Yönetici değiştirir; herkes kendi kaydında yalnız kişisel alanlarını (parola, favoriler…) değiştirir.
--  4. Maaş, telefon, doğum tarihi personel kaydından (personelOzel), para ile ilgili ayarlar genel ayarlardan (configOzel) ayrı belgeye
--     taşınır. Program ikisini birleştirip eskisi gibi gösterir.
--  5. İşlem geçmişini sunucu yazar (ozerp_gecmis_ekle); satırlar alanına göre ayrı belgelerde durur.
--  6. r502'den eski sürümü açık kalmış sayfa kayıt yapamaz, "sayfayı yenileyin" uyarısı alır.

begin;

-- Programa girmesini İSTEMEDİĞİNİZ hesaplar ya da kullanıcılar varsa (ör. işten ayrılan) iki tırnağın arasına virgülle yazın:
select set_config('ozerp.disarida', '', true);

-- 0) Ön koşullar ----------------------------------------------------------------------------------------------
do $$
declare
  v_dis text[] := array(select lower(btrim(x)) from unnest(string_to_array(coalesce(current_setting('ozerp.disarida', true), ''), ',')) x where btrim(x) <> '');
  v_kisi text; v_hesap text; v_yon int; v_eksik text := '';
begin
  if to_regclass('public.docs') is null then
    raise exception 'OzERP: public.docs tablosu yok. Bu betik OzERP veritabanında çalıştırılmalı.';
  end if;
  -- Betik sürerken kayıt yapan bekler (birkaç saniye), kaydı sonra yazılır; önce süren kayıtların bitmesi beklenir
  begin
    set local lock_timeout = '20s';
    execute 'lock table public.docs in access exclusive mode';
  exception when lock_not_available then
    raise exception 'OzERP: şu anda uzun süren bir kayıt var, hiçbir şey değişmedi. Bir dakika sonra yeniden çalıştırın.';
  end;
  if not exists (
    select 1 from pg_index i
     where i.indrelid = 'public.docs'::regclass and i.indisunique
       and (select array_agg(a.attname::text order by a.attname) from pg_attribute a
             where a.attrelid = i.indrelid and a.attnum = any (i.indkey)) = array['col', 'id']
  ) then
    raise exception 'OzERP: docs tablosunda (col, id) tekil anahtarı yok; kurulum yapılmadı.';
  end if;

  create temp table _kisi on commit drop as
    select d.id, coalesce(d.data->>'ad', d.id) as ad, coalesce(nullif(d.data->>'rol', ''), 'Yönetici') as rol,
           array(select lower(btrim(x)) from jsonb_array_elements_text(case when jsonb_typeof(d.data->'epostalar') = 'array' then d.data->'epostalar' else '[]'::jsonb end) x) as epostalar
      from public.docs d where d.col = 'kullanicilar';
  create temp table _hesap on commit drop as
    select lower(btrim(u.email)) as eposta, u.last_sign_in_at as son from auth.users u where coalesce(btrim(u.email), '') <> '' and u.deleted_at is null;

  -- Kullanıcı: var olan bir hesaba bağlı olmalı
  select string_agg(k.ad, ', ' order by k.ad) into v_kisi from _kisi k
   where lower(btrim(k.ad)) <> all (v_dis) and not exists (select 1 from _hesap h where h.eposta = any (k.epostalar));
  -- Hesap: son üç ayda giriş yapmışsa bir kullanıcıya bağlı olmalı
  select string_agg(h.eposta, ', ' order by h.eposta) into v_hesap from _hesap h
   where h.son > now() - interval '90 days' and h.eposta <> all (v_dis) and not exists (select 1 from _kisi k where h.eposta = any (k.epostalar));
  select count(*) into v_yon from _kisi k where k.rol = 'Yönetici' and exists (select 1 from _hesap h where h.eposta = any (k.epostalar));

  if v_kisi is not null then v_eksik := v_eksik || E'\n  • Giriş hesabı bağlı olmayan kullanıcı: ' || v_kisi; end if;
  if v_hesap is not null then v_eksik := v_eksik || E'\n  • Hiçbir kullanıcıya bağlı olmayan hesap: ' || v_hesap; end if;
  if v_yon = 0 then v_eksik := v_eksik || E'\n  • Giriş hesabı bağlı bir yönetici yok'; end if;
  if v_eksik <> '' then
    raise exception using message = 'OzERP: Kurulum yapılmadı, hiçbir şey değişmedi. Önce şunları tamamlayın:' || v_eksik
      || E'\nBağlantılar programda Sistem › Kullanıcılar › Sunucu yetkisi bölümünden yapılır. Girmesini istemedikleriniz varsa betiğin başındaki satıra yazın.';
  end if;
end $$;

-- Şimdiki kurallar saklanır: geri alma betiği birebir bunları geri kurar
create schema if not exists ozerp_yedek;
revoke all on schema ozerp_yedek from public, anon, authenticated;
create table if not exists ozerp_yedek.eski (sira int primary key, tanim text not null);
do $$
declare r record; n int := 0;
begin
  if exists (select 1 from ozerp_yedek.eski) then return; end if; -- betik yeniden çalıştırılıyor: ilk saklanan geçerli
  insert into ozerp_yedek.eski values (0, 'alter table public.docs ' || case when (select c.relrowsecurity from pg_class c where c.oid = 'public.docs'::regclass) then 'enable' else 'disable' end || ' row level security');
  for r in select * from pg_policies where schemaname = 'public' and tablename = 'docs' order by policyname loop
    n := n + 1;
    insert into ozerp_yedek.eski values (n, format('create policy %I on public.docs as %s for %s to %s', r.policyname, r.permissive, r.cmd,
      (select string_agg(quote_ident(x), ', ') from unnest(r.roles) x))
      || coalesce(' using (' || r.qual || ')', '') || coalesce(' with check (' || r.with_check || ')', ''));
  end loop;
  for r in select p.oid, p.proowner, p.proacl from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'doc_merge' loop
    insert into ozerp_yedek.eski values (n + 1, pg_get_functiondef(r.oid));
    insert into ozerp_yedek.eski values (n + 2, 'revoke all on function ' || r.oid::regprocedure || ' from public, anon, authenticated, service_role');
    n := n + 2;
    insert into ozerp_yedek.eski select n + row_number() over (), 'grant execute on function ' || r.oid::regprocedure || ' to '
        || case when a.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(a.grantee)) end
      from aclexplode(coalesce(r.proacl, acldefault('f', r.proowner))) a where a.privilege_type = 'EXECUTE';
    select max(sira) into n from ozerp_yedek.eski;
  end loop;
end $$;

-- 1) Belge hangi alanda ---------------------------------------------------------------------------------------
-- Programdaki eşi: test/yetki/alan.js (test/yetki/sql.js ikisini karşılaştırır)
-- Yalnız para alanını okuyanların gördüğü bilgiler: ayrı belgede (<koleksiyon>Ozel/<id>) durur. Programdaki eşi: OZEL_ALANLAR
create or replace function public.ozerp_ozel(p_col text)
returns text[] language sql immutable as $$
  select case p_col
    when 'personel' then array['netMaasTL','isverenMaliyetTL','maasAylik','brutMaliyet','telefon','dogumTarihi']
    when 'config' then array['kapasitePlan','kiraAylik','digerGiderAylik','nakitEsik','giderButce','virgoKisiler','virgoOrtakPay','virgoOrtakKur','virgoOrtakPb']
    else array[]::text[]
  end
$$;

-- Aylık kapasite planının üretim kısmı (ürün, süre, makine, stok kartındaki gibi satış fiyatı, çalışma düzeni; gider yok): config/genel içinde
-- kapasiteUretim adıyla durur, üretim sayfaları ve Özet'teki plan yüzdesi para alanını görmeyen rolde de aynı planla hesaplar. Plan her değiştiğinde sunucu yeniler.
create or replace function public.ozerp_uretim_plani(p_plan jsonb)
returns jsonb language sql immutable as $$
  select case when jsonb_typeof(p_plan) = 'object' then jsonb_build_object('duzen', coalesce(p_plan->'duzen', '{}'::jsonb), 'urunler',
    (select coalesce(jsonb_agg(x.u - 'degisken' order by x.n), '[]'::jsonb)
       from jsonb_array_elements(case when jsonb_typeof(p_plan->'urunler') = 'array' then p_plan->'urunler' else '[]'::jsonb end) with ordinality x(u, n)
      where jsonb_typeof(x.u) = 'object')) end
$$;

create or replace function public.ozerp_alan(p_col text, p_data jsonb)
returns text language plpgsql immutable set search_path = public as $$
begin
  if p_col = any (array['odemeler','giderler','cekSenet','muhasebeFisleri','muhDonemler','kurFarklari','alisFaturalari',
                        'personelOzel','configOzel','maliyethesaplari']) then
    return 'para';
  elsif p_col = any (array['faturalar','tahsilatlar','satisIadeleri','teklifler']) then
    return 'satis';
  elsif p_col in ('personel', 'config') then
    -- maaş, telefon, para ayarları ayrı belgede durur; kaydın kendisinde varsa (Silinenler'deki kopya, geçmiş satırı) para sayılır
    return case when coalesce(p_data, '{}'::jsonb) ?| public.ozerp_ozel(p_col) then 'para' else 'genel' end;
  elsif p_col = 'tanimKayitlari' then
    return case when coalesce(p_data->>'tur', '') = any (array['hesap','kredi','teminat','vergiOdeme','supheliAlacak','sabitKiymet',
                  'virman','muhHesap','bordro','maasKesintisi','maasAvansi','mesaiKaydi','aylikMesai','virgo']) then 'para'
                when coalesce(p_data->>'tur', '') = any (array['fiyat','gorusme']) then 'satis'
                else 'genel' end;
  elsif p_col = 'silinenler' then
    return public.ozerp_alan(p_data->>'koleksiyon', p_data->'kayit');
  elsif p_col = 'arsiv' then
    return case when p_data->>'koleksiyon' = 'tanimKayitlari' then 'yonetici' else public.ozerp_alan(p_data->>'koleksiyon', '{}'::jsonb) end;
  elsif p_col = 'islemGecmisi' then
    return case when p_data->>'alan' in ('genel', 'satis', 'para') then p_data->>'alan' else 'yonetici' end;
  end if;
  return 'genel';
end $$;

-- 2) Rolün yetkisi ----------------------------------------------------------------------------------------------
-- Varsayılan sayfalar ve izinler programdakiyle aynıdır (ROL_SEKMELER, ROL_IZIN_VARSAYILAN);
-- Kullanıcılar › Rol yetkileri'nde değiştirilmişse ayarlardaki değer geçerlidir.
create or replace function public.ozerp_varsayilan_sayfalar(p_rol text)
returns text[] language sql immutable as $$
  select case p_rol
    when 'Planlama' then array['ozet','musteriler','fiyatlar','maliyethesap','kapasiteplan','kapasitedoluluk','teklifler','gorusmeler','siparisler','satisiade','satinalmatalep','satinalmasiparis','stok','urunteknik','stokhareket','lotlar','uretimplani','isemirleri','cam','operator','cnc','uretim','kayitlar','duruslar','vardiyadevir','musterimali','gidenfason','kalitekontrol','ncr','sevkiyat','irsaliyeler','bakim','projeler','raporlar','dokumanlar','cikti']
    when 'Operatör' then array['operator','cnc','uretim','kayitlar','isemirleri','duruslar','vardiyadevir','kalitekontrol','bakim','dokumanlar']
    when 'Kalite' then array['ozet','kalitekontrol','ncr','olcualetleri','lotlar','stok','urunteknik','stokhareket','isemirleri','kayitlar','duruslar','sevkiyat','irsaliyeler','musterimali','satisiade','raporlar','dokumanlar','operator','cnc','cikti']
    when 'Muhasebe' then array['ozet','musteriler','fiyatlar','teklifler','gorusmeler','siparisler','sevkiyat','faturalar','carihesap','cariekstre','kasabanka','giderler','ceksenet','finansrapor','alisfatura','satinalmasiparis','satisiade','stok','raporlar','puantaj','dokumanlar','musterimali','irsaliyeler','cikti','muhfis','hesapplani','defterler','mizan','malitablolar','kdvbeyan','kurfarki','amortisman','donemsonu','edefter','bordro','vergiodeme']
    else array[]::text[]
  end
$$;

create or replace function public.ozerp_varsayilan_izin(p_rol text)
returns jsonb language sql immutable as $$
  select '{"ekle":true,"duzenle":true,"sil":false,"onay":false,"maliyet":false}'::jsonb || case p_rol
    when 'Planlama' then '{"ekle":true,"duzenle":true,"sil":true,"onay":false,"maliyet":true}'::jsonb
    when 'Operatör' then '{"ekle":true,"duzenle":true,"sil":false,"onay":false,"maliyet":false}'::jsonb
    when 'Kalite' then '{"ekle":true,"duzenle":true,"sil":false,"onay":false,"maliyet":false}'::jsonb
    when 'Muhasebe' then '{"ekle":true,"duzenle":true,"sil":false,"onay":false,"maliyet":true}'::jsonb
    else '{}'::jsonb
  end
$$;

-- JavaScript'teki !!değer
create or replace function public.ozerp_dogru(p jsonb)
returns boolean language sql immutable as $$
  select case jsonb_typeof(p)
    when 'boolean' then p::text = 'true'
    when 'number' then p::text::numeric <> 0
    when 'string' then p #>> '{}' <> ''
    when 'object' then true
    when 'array' then true
    else false
  end
$$;

-- { alanlar[], izin{} }
create or replace function public.ozerp_rol_yetkisi(p_rol text, p_cfg jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  v_sayfalar text[]; v_izin jsonb; v_para boolean; v_alanlar text[] := array['genel'];
  -- bu sayfalardan biri olan rol para alanını okur ("maliyet" işaretli rol de)
  c_para_sayfa constant text[] := array['kasabanka','ceksenet','giderler','bordro','muhfis','hesapplani','defterler','mizan','malitablolar','beyan','kdvbeyan','vergiodeme','kurfarki','amortisman','donemsonu','edefter',
    'carihesap','cariekstre','alisfatura','puantaj','maliyethesap','kapasiteplan','finansrapor','virgo','tanimlar','kardurumu'];
  -- yalnız bu (üretim) sayfaları olan rol satış alanını okumaz
  c_uretim_sayfa constant text[] := array['operator','uretim','kayitlar','isemirleri','duruslar','vardiyadevir','kalitekontrol','bakim','dokumanlar','ncr','olcualetleri','lotlar','stok','urunteknik','stokhareket',
    'uretimplani','kapasitedoluluk','musterimali','isg','projeler','gidenfason','satinalmatalep','cam','cnc'];
begin
  if p_rol = 'Yönetici' then
    return '{"alanlar":["genel","satis","para","yonetici"],"izin":{"ekle":true,"duzenle":true,"sil":true,"onay":true,"maliyet":true}}'::jsonb;
  end if;
  if jsonb_typeof(p_cfg->'rolSekmeler'->p_rol) = 'array' then
    select coalesce(array_agg(x), array[]::text[]) into v_sayfalar from jsonb_array_elements_text(p_cfg->'rolSekmeler'->p_rol) x;
  else
    v_sayfalar := public.ozerp_varsayilan_sayfalar(p_rol);
  end if;
  v_izin := public.ozerp_varsayilan_izin(p_rol)
    || case when jsonb_typeof(p_cfg->'rolIzinleri'->p_rol) = 'object' then p_cfg->'rolIzinleri'->p_rol else '{}'::jsonb end;
  select jsonb_object_agg(e.key, public.ozerp_dogru(e.value)) into v_izin from jsonb_each(v_izin) e;
  v_para := coalesce((v_izin->>'maliyet')::boolean, false) or v_sayfalar && c_para_sayfa;
  if v_para or exists (select 1 from unnest(v_sayfalar) s where s <> all (c_uretim_sayfa)) then v_alanlar := v_alanlar || 'satis'::text; end if;
  if v_para then v_alanlar := v_alanlar || 'para'::text; end if;
  return jsonb_build_object('alanlar', to_jsonb(v_alanlar), 'izin', v_izin);
end $$;

-- 3) Hesabın yetkisi: bağlı kişilerin yetkilerinin toplamı ------------------------------------------------------
-- { eposta, yonetici, kisiler[{ id, ad, rol }], alanlar[], izin{} } · hesap kimseye bağlı değilse null
create or replace function public.ozerp_hesap_yetkisi(p_eposta text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_cfg jsonb; v_kisiler jsonb; v_alanlar jsonb; v_izin jsonb;
begin
  if coalesce(p_eposta, '') = '' then return null; end if;
  select d.data into v_cfg from public.docs d where d.col = 'config' and d.id = 'genel';
  with k as (
    select d.id, coalesce(d.data->>'ad', '') as ad, coalesce(nullif(d.data->>'rol', ''), 'Yönetici') as rol
      from public.docs d where d.col = 'kullanicilar' and jsonb_typeof(d.data->'epostalar') = 'array' and (d.data->'epostalar') ? p_eposta
  ), y as (select k.*, public.ozerp_rol_yetkisi(k.rol, coalesce(v_cfg, '{}'::jsonb)) as yetki from k)
  select (select jsonb_agg(jsonb_build_object('id', y.id, 'ad', y.ad, 'rol', y.rol) order by y.id) from y),
         (select jsonb_agg(distinct a.x) from y, jsonb_array_elements_text(y.yetki->'alanlar') a(x)),
         (select jsonb_object_agg(i.key, i.var) from (select e.key, bool_or(e.value::text = 'true') as var from y, jsonb_each(y.yetki->'izin') e group by e.key) i)
    into v_kisiler, v_alanlar, v_izin;
  if v_kisiler is null then return null; end if;
  return jsonb_build_object('eposta', p_eposta, 'yonetici', v_kisiler @> '[{"rol":"Yönetici"}]'::jsonb, 'kisiler', v_kisiler, 'alanlar', v_alanlar, 'izin', v_izin);
end $$;

create or replace function public.ozerp_ben()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.ozerp_hesap_yetkisi(lower(btrim(coalesce(auth.jwt() ->> 'email', ''))))
$$;

create or replace function public.ozerp_alanlar()
returns text[] language sql stable set search_path = public as $$
  select coalesce(array(select jsonb_array_elements_text(public.ozerp_ben()->'alanlar')), array[]::text[])
$$;

-- p_islem: ekle | duzenle | sil. Satır güvenliği kuralları bunu çağırır.
create or replace function public.ozerp_yazabilir(p_col text, p_id text, p_data jsonb, p_islem text, p_ben jsonb)
returns boolean language plpgsql stable set search_path = public as $$
declare v_izin jsonb;
begin
  if p_ben is null then return false; end if;
  if (p_ben->>'yonetici')::boolean then return true; end if;
  if not (p_ben->'alanlar') ? public.ozerp_alan(p_col, p_data) then return false; end if;
  v_izin := p_ben->'izin';
  if p_col = 'islemGecmisi' then return false; end if;                    -- yalnız ozerp_gecmis_ekle ile
  if p_col = 'kullanicilar' then                                          -- yalnız kendi kaydı (alanlar tetikleyicide)
    return p_islem = 'duzenle' and (p_ben->'kisiler') @> jsonb_build_array(jsonb_build_object('id', p_id));
  end if;
  if p_col = 'config' and p_islem <> 'duzenle' then return false; end if;
  -- kayıt eklemenin yan etkisi olan sistem belgeleri (programda DENETIM_HARIC): her rol yazar
  if p_col = any (array['stokHareketleri','puantaj','makineKontrolleri','arsiv','silinenler']) then return true; end if;
  if p_islem = 'sil' then return coalesce((v_izin->>'sil')::boolean, false); end if;
  return coalesce((v_izin->>'ekle')::boolean, false) or coalesce((v_izin->>'duzenle')::boolean, false);
end $$;

-- 4) Kayıt sırasında --------------------------------------------------------------------------------------------
-- Programın sürümü (istek başlığı "x-client-info: ozerp/502"). Başlık hiç yoksa null: engellenmez.
create or replace function public.ozerp_surum()
returns int language plpgsql stable as $$
declare v text;
begin
  v := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-client-info';
  return case when v is null then null when v ~ '^ozerp/[0-9]{1,6}' then substring(v from '^ozerp/([0-9]+)')::int else 0 end;
exception when others then return null;
end $$;

create or replace function public.ozerp_yonetici_kaldi(p_haric text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.docs d where d.col = 'kullanicilar' and d.id <> p_haric
    and coalesce(nullif(d.data->>'rol', ''), 'Yönetici') = 'Yönetici' and jsonb_typeof(d.data->'epostalar') = 'array' and d.data->'epostalar' <> '[]'::jsonb)
$$;

create or replace function public.ozerp_yaz_tetik()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_guvenli boolean := coalesce(auth.jwt() ->> 'role', '') <> 'authenticated';  -- SQL editörü, service_role (gece yedeği)
  v_ben jsonb; v_yon boolean := true; v_ozel jsonb; k text;
begin
  if not v_guvenli then
    if coalesce(public.ozerp_surum(), 502) < 502 then
      raise exception 'OzERP: bu sayfada eski sürüm açık, sayfayı yenileyin' using errcode = '42501';
    end if;
    v_ben := public.ozerp_ben();
    v_yon := coalesce((v_ben->>'yonetici')::boolean, false);
  end if;

  -- özel alanlar: para alanını okuyan yazdıysa ayrı belgeye taşınır, okumayan yazdıysa yok sayılır
  if new.data ?| public.ozerp_ozel(new.col) then
    if v_guvenli or coalesce((v_ben->'alanlar') ? 'para', false) then
      select jsonb_object_agg(e.key, e.value) into v_ozel from jsonb_each(new.data) e where e.key = any (public.ozerp_ozel(new.col));
      insert into public.docs (col, id, data) values (new.col || 'Ozel', new.id, v_ozel)
        on conflict (col, id) do update set data = public.docs.data || excluded.data;
    end if;
    new.data := new.data - public.ozerp_ozel(new.col);
  end if;
  if new.col = 'config' then
    select public.ozerp_uretim_plani(d.data->'kapasitePlan') into v_ozel from public.docs d where d.col = 'configOzel' and d.id = new.id;
    new.data := (new.data - 'kapasiteUretim') || case when v_ozel is null then '{}'::jsonb else jsonb_build_object('kapasiteUretim', v_ozel) end;
  end if;

  if new.col = 'kullanicilar' then
    if new.data ? 'epostalar' then
      new.data := new.data || jsonb_build_object('epostalar', case when jsonb_typeof(new.data->'epostalar') = 'array' then
        (select coalesce(jsonb_agg(distinct lower(btrim(x))), '[]'::jsonb) from jsonb_array_elements_text(new.data->'epostalar') x where btrim(x) <> '') else '[]'::jsonb end);
    end if;
    if not v_yon then
      if tg_op <> 'UPDATE' or not coalesce((v_ben->'kisiler') @> jsonb_build_array(jsonb_build_object('id', new.id)), false) then
        raise exception 'OzERP: kullanıcıları yalnız yönetici değiştirebilir' using errcode = '42501';
      end if;
      foreach k in array array['rol', 'epostalar', 'aktif'] loop
        if (new.data->k) is distinct from (old.data->k) then
          raise exception 'OzERP: kullanıcıları ve rolleri yalnız yönetici değiştirebilir' using errcode = '42501';
        end if;
      end loop;
    end if;
    -- giriş hesabı bağlı en az bir yönetici kalmalı (yoksa kimse yönetemez)
    if tg_op = 'UPDATE' and not v_guvenli and not public.ozerp_yonetici_kaldi(new.id)
       and not (coalesce(nullif(new.data->>'rol', ''), 'Yönetici') = 'Yönetici' and coalesce(new.data->'epostalar', '[]'::jsonb) <> '[]'::jsonb) then
      raise exception 'OzERP: giriş hesabı bağlı en az bir yönetici kalmalı' using errcode = '42501';
    end if;
  end if;

  if new.col = 'config' and tg_op = 'UPDATE' and not v_yon then
    foreach k in array array['rolIzinleri','rolSekmeler','ozelRoller','kapaliModuller','donemKilitTarihi','sasOnayLimiti','iskontoOnayLimiti','riskOnayKurali'] loop
      if (new.data->k) is distinct from (old.data->k) then
        raise exception 'OzERP: "%" ayarını yalnız yönetici değiştirebilir', k using errcode = '42501';
      end if;
    end loop;
  end if;
  return new;
end $$;

-- Para ayarları belgesi kendi başına yazılırsa (yedekten yükleme) planın üretim kısmı da yenilenir
create or replace function public.ozerp_ozel_tetik()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.col = 'configOzel' and pg_trigger_depth() = 1 then
    update public.docs set data = data where col = 'config' and id = new.id and data->'kapasiteUretim' is distinct from public.ozerp_uretim_plani(new.data->'kapasitePlan');
  end if;
  return null;
end $$;

create or replace function public.ozerp_sil_tetik()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_guvenli boolean := coalesce(auth.jwt() ->> 'role', '') <> 'authenticated';
begin
  if not v_guvenli and coalesce(public.ozerp_surum(), 502) < 502 then
    raise exception 'OzERP: bu sayfada eski sürüm açık, sayfayı yenileyin' using errcode = '42501';
  end if;
  if old.col = 'personel' then
    -- maaşı gören silerse özel bilgiler de silinir (Silinenler'deki kopyası onları içerir, geri yüklenince döner);
    -- görmeyen silerse personelOzel durur: kopyada yok, kayıt geri yüklenince yine bağlanır
    if v_guvenli or coalesce((public.ozerp_ben()->'alanlar') ? 'para', false) then
      delete from public.docs where col = 'personelOzel' and id = old.id;
    end if;
  elsif old.col = 'kullanicilar' and not v_guvenli and not public.ozerp_yonetici_kaldi(old.id) then
    raise exception 'OzERP: giriş hesabı bağlı en az bir yönetici kalmalı' using errcode = '42501';
  end if;
  return old;
end $$;

-- 5) Programın çağırdığı işlemler -------------------------------------------------------------------------------
-- Kısmi güncelleme: satır güvenliğine tabidir; yetki ya da belge yoksa hata verir
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as imza from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname = 'doc_merge' loop
    execute 'drop function ' || f.imza;
  end loop;
end $$;
create function public.doc_merge(p_col text, p_id text, p_patch jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  update public.docs set data = data || coalesce(p_patch, '{}'::jsonb) where col = p_col and id = p_id;
  if not found then
    raise exception 'OzERP: kayıt bulunamadı ya da bu işlem için yetkiniz yok' using errcode = '42501';
  end if;
end $$;

-- Programın yazma izi (_s, _sg): sunucunun yazdığı belgede de değişir ki aynı anda açık bir cihaz üstüne yazmasın (index.html kosulluYaz)
create or replace function public.ozerp_izle(p jsonb)
returns jsonb language sql volatile as $$
  select (p - '_s' - '_sg') || jsonb_build_object('_s', substr(md5(random()::text || clock_timestamp()::text), 1, 14), '_sg',
    coalesce((select jsonb_agg(t.x order by t.n) from (
      select e.x, e.n from jsonb_array_elements(coalesce(p->'_sg', '[]'::jsonb) || case when p ? '_s' then jsonb_build_array(p->'_s') else '[]'::jsonb end) with ordinality e(x, n)
       order by e.n desc limit 8) t), '[]'::jsonb))
$$;

-- İşlem geçmişine bir satır ekler; satır, kaydın alanındaki aylık belgeye (ör. 2026-12-para-p1) gider.
-- p_kisi: "Kim kullanıyor?"da seçilen kişi; hesaba bağlı değilse hesabın ilk kişisi yazılır. p_ornek: alanı belirleyen örnek (ör. { tur: 'bordro' }).
-- p_yerine: kişinin son 10 dakikadaki kendi satırı verilirse yeni satır onun yerine yazılır (ayar değişiklikleri tek satırda birleşir).
create or replace function public.ozerp_gecmis_ekle(p_satir jsonb, p_kisi text, p_ornek jsonb default null, p_yerine text default null)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_ben jsonb := public.ozerp_ben();
  v_ad text; v_alan text; v_ay text; v_parca int; v_sayi int; v_did text; v_eid text; v_satir jsonb; v_simdi text;
begin
  if v_ben is null then raise exception 'OzERP: bu hesap hiçbir kullanıcıya bağlı değil' using errcode = '42501'; end if;
  if jsonb_typeof(p_satir) is distinct from 'object' then raise exception 'OzERP: geçersiz geçmiş satırı'; end if;
  select x->>'ad' into v_ad from jsonb_array_elements(v_ben->'kisiler') x order by (x->>'id' = coalesce(p_kisi, '')) desc, x->>'id' limit 1;
  v_alan := public.ozerp_alan(p_satir->>'koleksiyon', coalesce(p_ornek, '{}'::jsonb));
  if p_satir->>'koleksiyon' = 'islemGecmisi' then v_alan := 'yonetici'; end if;
  v_simdi := to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_ay := to_char(clock_timestamp() at time zone 'Europe/Istanbul', 'YYYY-MM');
  v_eid := 'k' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);
  v_satir := (p_satir - 'id' - '_kova')
    || jsonb_build_object('kullanici', coalesce(nullif(v_ad, ''), '-'), 'olusturan', coalesce(v_ad, ''), 'olusturma', v_simdi);
  if length(coalesce(v_satir->>'ayrinti', '')) > 400 then v_satir := jsonb_set(v_satir, '{ayrinti}', to_jsonb(left(v_satir->>'ayrinti', 400))); end if;
  if coalesce(p_yerine, '') <> '' then
    select d.id into v_did from public.docs d
     where d.col = 'islemGecmisi' and d.data->>'alan' = v_alan and (d.data->'kayitlar') ? p_yerine
       and d.data->'kayitlar'->p_yerine->>'kullanici' = v_satir->>'kullanici'
       and d.data->'kayitlar'->p_yerine->>'koleksiyon' is not distinct from v_satir->>'koleksiyon'
       and d.data->'kayitlar'->p_yerine->>'olusturma' >= to_char((clock_timestamp() - interval '10 minutes') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
     limit 1;
    if v_did is not null then
      update public.docs set data = public.ozerp_izle(jsonb_set(data, array['kayitlar', p_yerine], v_satir)) where col = 'islemGecmisi' and id = v_did;
      return p_yerine;
    end if;
  end if;
  select coalesce(max((d.data->>'parca')::int), 1) into v_parca from public.docs d
   where d.col = 'islemGecmisi' and d.data->>'ay' = v_ay and d.data->>'alan' = v_alan;
  v_did := v_ay || '-' || v_alan || '-p' || v_parca;
  select (select count(*) from jsonb_object_keys(coalesce(d.data->'kayitlar', '{}'::jsonb))) into v_sayi
    from public.docs d where d.col = 'islemGecmisi' and d.id = v_did;
  if coalesce(v_sayi, 0) >= 450 then v_parca := v_parca + 1; v_did := v_ay || '-' || v_alan || '-p' || v_parca; end if;
  insert into public.docs (col, id, data)
  values ('islemGecmisi', v_did, public.ozerp_izle(jsonb_build_object('ay', v_ay, 'alan', v_alan, 'parca', v_parca,
          'olusturma', v_ay || '-01T00:00:00.' || lpad(v_parca::text, 3, '0') || 'Z', 'kayitlar', jsonb_build_object(v_eid, v_satir))))
  on conflict (col, id) do update
    set data = public.ozerp_izle(public.docs.data || jsonb_build_object('kayitlar', coalesce(public.docs.data->'kayitlar', '{}'::jsonb) || jsonb_build_object(v_eid, v_satir)));
  return v_eid;
end $$;

-- Yöneticinin Kullanıcılar ekranı için: Supabase'deki hesaplar ve son giriş zamanları (bağlanmamış hesap burada görünür)
create or replace function public.ozerp_hesaplar()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce((public.ozerp_ben()->>'yonetici')::boolean, false) then raise exception 'OzERP: hesapları yalnız yönetici görür' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('eposta', lower(btrim(u.email)), 'son', u.last_sign_in_at) order by u.last_sign_in_at desc nulls last), '[]'::jsonb)
            from auth.users u where coalesce(btrim(u.email), '') <> '' and u.deleted_at is null);
end $$;

-- 6) Şimdiki veriyi yeni düzene taşı ----------------------------------------------------------------------------
-- 6a) Maaş, telefon, doğum tarihi ve para ayarları ayrı belgelere
insert into public.docs (col, id, data)
select d.col || 'Ozel', d.id, (select jsonb_object_agg(e.key, e.value) from jsonb_each(d.data) e where e.key = any (public.ozerp_ozel(d.col)))
  from public.docs d where d.col in ('personel', 'config') and d.data ?| public.ozerp_ozel(d.col)
on conflict (col, id) do update set data = public.docs.data || excluded.data;
update public.docs set data = data - public.ozerp_ozel(col) where col in ('personel', 'config') and data ?| public.ozerp_ozel(col);
update public.docs c set data = c.data || jsonb_build_object('kapasiteUretim', public.ozerp_uretim_plani(o.data->'kapasitePlan'))
  from public.docs o where c.col = 'config' and o.col = 'configOzel' and o.id = c.id and jsonb_typeof(o.data->'kapasitePlan') = 'object';

-- 6b) Bağlı hesaplar küçük harfle, boşluksuz
update public.docs set data = data || jsonb_build_object('epostalar',
    (select coalesce(jsonb_agg(distinct lower(btrim(x))), '[]'::jsonb) from jsonb_array_elements_text(data->'epostalar') x where btrim(x) <> ''))
 where col = 'kullanicilar' and jsonb_typeof(data->'epostalar') = 'array';

-- 6c) Eski işlem geçmişi (alanı olmayan aylık belgeler) satır satır alanına göre yeni belgelere bölünür
do $$
declare
  r record; v_tur text; v_alan text; v_bas int; v_i int; v_grup jsonb; v_did text;
begin
  create temp table _gecmis (ay text, alan text, eid text, satir jsonb) on commit drop;
  for r in
    select d.id as did, d.data->>'ay' as ay, e.key as eid, e.value as satir
      from public.docs d, jsonb_each(coalesce(d.data->'kayitlar', '{}'::jsonb)) e
     where d.col = 'islemGecmisi' and coalesce(d.data->>'alan', '') not in ('genel', 'satis', 'para', 'yonetici')
  loop
    if r.satir->>'koleksiyon' = 'personel' then
      v_alan := case when coalesce(r.satir->>'ayrinti', '') ~ ('(' || array_to_string(public.ozerp_ozel('personel'), '|') || ')') then 'para' else 'genel' end;
    elsif r.satir->>'koleksiyon' = 'config' then
      v_alan := public.ozerp_alan('config', case when jsonb_typeof(r.satir->'alanlar') = 'object' then r.satir->'alanlar' else '{}'::jsonb end);
    elsif r.satir->>'koleksiyon' = 'tanimKayitlari' then
      select d.data->>'tur' into v_tur from public.docs d where d.col = 'tanimKayitlari' and d.id = r.satir->>'kayitId';
      if v_tur is null then
        select d.data->'kayit'->>'tur' into v_tur from public.docs d
         where d.col = 'silinenler' and d.data->>'koleksiyon' = 'tanimKayitlari' and d.data->>'kayitId' = r.satir->>'kayitId' limit 1;
      end if;
      if v_tur is null then v_tur := substring(coalesce(r.satir->>'ayrinti', '') from '(?:^|· )tur: ([A-Za-z]+)'); end if;
      v_alan := case when v_tur is null then 'para' else public.ozerp_alan('tanimKayitlari', jsonb_build_object('tur', v_tur)) end;
    else
      v_alan := public.ozerp_alan(r.satir->>'koleksiyon', '{}'::jsonb);
    end if;
    insert into _gecmis values (coalesce(r.ay, '0000-00'), v_alan, r.eid, r.satir);
  end loop;
  delete from public.docs where col = 'islemGecmisi' and coalesce(data->>'alan', '') not in ('genel', 'satis', 'para', 'yonetici');
  for r in select distinct ay, alan from _gecmis loop
    select coalesce(max((d.data->>'parca')::int), 0) into v_bas from public.docs d
     where d.col = 'islemGecmisi' and d.data->>'ay' = r.ay and d.data->>'alan' = r.alan;
    v_i := 0;
    loop
      select jsonb_object_agg(g.eid, g.satir) into v_grup from (
        select eid, satir from _gecmis where ay = r.ay and alan = r.alan
         order by satir->>'olusturma', eid offset v_i * 450 limit 450) g;
      exit when v_grup is null;
      v_did := r.ay || '-' || r.alan || '-p' || (v_bas + v_i + 1);
      insert into public.docs (col, id, data) values ('islemGecmisi', v_did, jsonb_build_object('ay', r.ay, 'alan', r.alan, 'parca', v_bas + v_i + 1,
        'olusturma', r.ay || '-01T00:00:00.' || lpad((v_bas + v_i + 1)::text, 3, '0') || 'Z', 'kayitlar', v_grup))
      on conflict (col, id) do update set data = public.docs.data || jsonb_build_object('kayitlar', coalesce(public.docs.data->'kayitlar', '{}'::jsonb) || v_grup);
      v_i := v_i + 1;
    end loop;
  end loop;
end $$;

-- 7) Satır güvenliği ve tetikleyiciler ---------------------------------------------------------------------------
alter table public.docs enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'docs' loop
    execute format('drop policy %I on public.docs', p.policyname);
  end loop;
end $$;
create policy ozerp_oku on public.docs for select to authenticated
  using ((select public.ozerp_alanlar()) @> array[public.ozerp_alan(col, data)]);
create policy ozerp_ekle on public.docs for insert to authenticated
  with check (public.ozerp_yazabilir(col, id, data, 'ekle', (select public.ozerp_ben())));
create policy ozerp_guncelle on public.docs for update to authenticated
  using (public.ozerp_yazabilir(col, id, data, 'duzenle', (select public.ozerp_ben())))
  with check (public.ozerp_yazabilir(col, id, data, 'duzenle', (select public.ozerp_ben())));
create policy ozerp_sil on public.docs for delete to authenticated
  using (public.ozerp_yazabilir(col, id, data, 'sil', (select public.ozerp_ben())));

drop trigger if exists ozerp_yaz on public.docs;
create trigger ozerp_yaz before insert or update on public.docs for each row execute function public.ozerp_yaz_tetik();
drop trigger if exists ozerp_sil on public.docs;
create trigger ozerp_sil before delete on public.docs for each row execute function public.ozerp_sil_tetik();
drop trigger if exists ozerp_ozel_yaz on public.docs;
create trigger ozerp_ozel_yaz after insert or update on public.docs for each row execute function public.ozerp_ozel_tetik();

-- 8) Kim neyi çağırabilir ----------------------------------------------------------------------------------------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as imza, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 'ozerp\_%' or p.proname = 'doc_merge') loop
    execute 'revoke all on function ' || f.imza || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f.imza || ' to service_role';
    if f.proname <> all (array['ozerp_hesap_yetkisi', 'ozerp_yonetici_kaldi', 'ozerp_yaz_tetik', 'ozerp_sil_tetik', 'ozerp_ozel_tetik']) then
      execute 'grant execute on function ' || f.imza || ' to authenticated';
    end if;
  end loop;
end $$;

commit;

-- Sonuç: her hesap neyi görür. Boş satır yoksa kurulum tamam; herkes sayfayı bir kez yenilesin.
select lower(u.email) as hesap,
       coalesce((select string_agg((k->>'ad') || ' (' || (k->>'rol') || ')', ', ') from jsonb_array_elements(y.yetki->'kisiler') k), '— bağlı değil, kayıt göremez —') as kisiler,
       (select string_agg(a, ', ') from jsonb_array_elements_text(y.yetki->'alanlar') a) as gordugu_alanlar,
       case when (y.yetki->>'yonetici')::boolean then 'her şey' else (select string_agg(i.key, ', ') from jsonb_each_text(y.yetki->'izin') i where i.value = 'true') end as izinler
  from auth.users u cross join lateral (select public.ozerp_hesap_yetkisi(lower(btrim(u.email))) as yetki) y
 where coalesce(btrim(u.email), '') <> '' and u.deleted_at is null
 order by 1;
