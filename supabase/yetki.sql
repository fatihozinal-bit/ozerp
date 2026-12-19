-- OzERP · sunucu tarafı yetki (r463)
--
-- Supabase › SQL Editor'de bir kez çalıştırılır. Tekrar çalıştırmak zararsızdır.
-- Ön koşul: programda Sistem › Kullanıcılar ekranında en az bir yöneticinin e-postası girilmiş olmalı
-- (Supabase'e giriş yaptığı adres). Girilmemişse betik hiçbir şeyi değiştirmeden durur.
--
-- Ne değişir:
--  1. Kimlik: Supabase'e giriş yapılan e-posta, Kullanıcılar'daki aynı e-postalı kullanıcıya bağlanır. Rol oradan okunur.
--     E-postası Kullanıcılar'da olmayan biri giriş yapsa da hiçbir kaydı göremez, yazamaz.
--  2. Okuma: her belge bir alandadır (ozerp_alan). Rol yalnız okuyabildiği alanların belgelerini alır (ozerp_ben):
--       genel  üretim, stok, iş emri, sipariş, kalite, bakım, cari kartlar, personel, kullanıcılar, ayarlar…  herkes
--       satis  teklifler, fiyat listesi, müşteri görüşmeleri, satış faturaları,  üretim dışı en az bir sayfası olan rol
--              tahsilatlar, satış iadeleri
--       para   kasa / banka, gider, ödeme, çek, muhasebe, bordro, maaşlar,      "maliyet" işaretli ya da
--              personelin telefon / doğum tarihi, ortaklar hesabı, kredi,       para sayfası (kasa, muhasebe, İK…) olan rol
--              sabit kıymet, ürün maliyet hesapları
--       yonetici  sınıflandırılamayan eski işlem geçmişi                       yalnız Yönetici
--     Yani bir rol, ekranda zaten göremediği para bilgisini sunucudan da alamaz.
--  3. Yazma: Kullanıcılar › Rol yetkileri'ndeki ekle / düzenle / sil burada da geçerli. Kullanıcıları, rolleri,
--     rol yetkilerini ve onay limitlerini yalnız Yönetici değiştirir. Herkes kendi kaydında yalnız kişisel alanlarını (favoriler) değiştirir.
--  4. Maaş, telefon ve doğum tarihi personel kaydından ayrı belgeye (personelOzel, alan: para) taşınır.
--  5. Uygulama içi parola izleri (parolaHash) silinir: giriş artık yalnız Supabase hesabıyla.
--  6. İşlem geçmişi sunucuda yazılır (ozerp_gecmis_ekle): "kim" bilgisi oturumdan gelir, değiştirilemez;
--     maaş / para kayıtlarının geçmişi ayrı belgelerde durur, yalnız o alanı okuyan görür.
--
-- Geri almak için: supabase/yetki-geri-al.sql

begin;

-- 0) Ön koşullar ---------------------------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.docs') is null then
    raise exception 'OzERP: public.docs tablosu yok. Bu betik OzERP veritabanında çalıştırılmalı.';
  end if;
  if not exists (
    select 1 from pg_index i
     where i.indrelid = 'public.docs'::regclass and i.indisunique
       and (select array_agg(a.attname::text order by a.attname) from pg_attribute a
             where a.attrelid = i.indrelid and a.attnum = any (i.indkey)) = array['col', 'id']
  ) then
    raise exception 'OzERP: docs tablosunda (col, id) tekil anahtarı yok; kurulum yapılmadı.';
  end if;
  if not exists (
    select 1 from public.docs
     where col = 'kullanicilar'
       and coalesce(nullif(data->>'rol', ''), 'Yönetici') = 'Yönetici'
       and coalesce(btrim(data->>'eposta'), '') <> ''
  ) then
    raise exception using message =
      'OzERP: Kurulum yapılmadı. Önce programda Sistem › Kullanıcılar ekranında yöneticinin e-postasını '
      || '(Supabase''e giriş yaptığı adres) girin, sonra bu betiği yeniden çalıştırın.';
  end if;
end $$;

-- 1) Belge hangi alanda -------------------------------------------------------------------------------------
-- Programdaki eşi: test/yetki/alan.js (test/yetki/sql.js ikisini karşılaştırır)
-- Personel kaydının yalnız para alanını okuyanların gördüğü bilgileri (maasAylik / brutMaliyet: r131 öncesi € maaş)
create or replace function public.ozerp_personel_ozel()
returns text[] language sql immutable as $$
  select array['netMaasTL','isverenMaliyetTL','maasAylik','brutMaliyet','telefon','dogumTarihi']
$$;

create or replace function public.ozerp_alan(p_col text, p_data jsonb)
returns text language plpgsql immutable set search_path = public as $$
begin
  p_data := coalesce(p_data, '{}'::jsonb);
  if p_col = any (array['odemeler','giderler','cekSenet','muhasebeFisleri','muhDonemler','kurFarklari','alisFaturalari',
                        'personelOzel','maliyethesaplari']) then
    return 'para';
  elsif p_col = any (array['faturalar','tahsilatlar','satisIadeleri','teklifler']) then
    return 'satis';
  elsif p_col = 'personel' then
    -- maaş, telefon, doğum tarihi personelOzel'de durur; personel kaydında varsa (silinen kopyası gibi) para sayılır
    return case when p_data ?| public.ozerp_personel_ozel() then 'para' else 'genel' end;
  elsif p_col = 'tanimKayitlari' then
    -- ortaklar hesabı (virgo) da para: Takvim, Vergi & SGK ve Beyan rehberi ortakların ödediği vergiyi bu kayıtlardan bulur
    return case when coalesce(p_data->>'tur', '') = any (array['hesap','kredi','teminat','vergiOdeme','supheliAlacak','sabitKiymet',
                  'virman','muhHesap','bordro','maasKesintisi','maasAvansi','mesaiKaydi','aylikMesai','virgo']) then 'para'
                when coalesce(p_data->>'tur', '') = any (array['fiyat','gorusme']) then 'satis'
                else 'genel' end;
  elsif p_col = 'silinenler' then
    return public.ozerp_alan(p_data->>'koleksiyon', p_data->'kayit');
  elsif p_col = 'arsiv' then
    -- program tanım kayıtlarını arşivlemez; arşivlenmiş olursa türü karışıktır (ortaklar hesabı da olabilir): yalnız Yönetici
    return case when p_data->>'koleksiyon' = 'tanimKayitlari' then 'yonetici' else public.ozerp_alan(p_data->>'koleksiyon', '{}'::jsonb) end;
  elsif p_col = 'islemGecmisi' then
    return case when p_data->>'alan' in ('genel', 'satis', 'para') then p_data->>'alan' else 'yonetici' end;
  end if;
  return 'genel';
end $$;

-- 2) Rolün varsayılan sayfaları ve izinleri (programdaki ROL_SEKMELER / ROL_IZIN_VARSAYILAN ile aynı;
--    Kullanıcılar › Rol yetkileri'nde değiştirilmişse ayarlardaki (config/genel) değer geçerli)
create or replace function public.ozerp_varsayilan_sayfalar(p_rol text)
returns text[] language sql immutable as $$
  select case p_rol
    when 'Planlama' then array['ozet','musteriler','fiyatlar','maliyethesap','kapasiteplan','kapasitedoluluk','teklifler','gorusmeler','siparisler','satisiade','satinalmatalep','satinalmasiparis','stok','urunteknik','stokhareket','lotlar','uretimplani','isemirleri','operator','uretim','kayitlar','duruslar','vardiyadevir','musterimali','gidenfason','kalitekontrol','ncr','sevkiyat','irsaliyeler','bakim','projeler','raporlar','dokumanlar','cikti']
    when 'Operatör' then array['operator','uretim','kayitlar','isemirleri','duruslar','vardiyadevir','kalitekontrol','bakim','dokumanlar']
    when 'Kalite' then array['ozet','kalitekontrol','ncr','olcualetleri','lotlar','stok','urunteknik','stokhareket','isemirleri','kayitlar','duruslar','sevkiyat','irsaliyeler','musterimali','satisiade','raporlar','dokumanlar','operator','cikti']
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

-- 3) Oturumdaki kullanıcı: { id, ad, rol, alanlar[], izin{}, sayfalar[] } ya da null --------------------------
create or replace function public.ozerp_ben()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_eposta text := lower(btrim(coalesce(auth.jwt() ->> 'email', '')));
  v_id text; v_kul jsonb; v_rol text; v_cfg jsonb; v_sayfalar text[]; v_izin jsonb; v_para boolean; v_alanlar text[];
  -- bu sayfalardan biri olan rol para alanını okur ("maliyet" işaretli rol de)
  c_para_sayfa constant text[] := array['kasabanka','ceksenet','giderler','bordro','muhfis','hesapplani','defterler','mizan','malitablolar',
    'beyan','kdvbeyan','vergiodeme','kurfarki','amortisman','donemsonu','edefter','carihesap','cariekstre','alisfatura','puantaj',
    'maliyethesap','kapasiteplan','finansrapor','virgo','tanimlar'];
  -- yalnız bu (üretim) sayfaları olan rol satış faturalarını okumaz
  c_uretim_sayfa constant text[] := array['operator','uretim','kayitlar','isemirleri','duruslar','vardiyadevir','kalitekontrol','bakim',
    'dokumanlar','ncr','olcualetleri','lotlar','stok','urunteknik','stokhareket','uretimplani','kapasitedoluluk','musterimali','isg',
    'projeler','gidenfason','satinalmatalep'];
begin
  if v_eposta = '' then return null; end if;
  select d.id, d.data into v_id, v_kul from public.docs d
   where d.col = 'kullanicilar' and lower(btrim(d.data->>'eposta')) = v_eposta
   order by d.id limit 1;
  if v_id is null then return null; end if;
  v_rol := coalesce(nullif(v_kul->>'rol', ''), 'Yönetici');
  if v_rol = 'Yönetici' then
    return jsonb_build_object('id', v_id, 'ad', coalesce(v_kul->>'ad', ''), 'rol', v_rol,
      'alanlar', jsonb_build_array('genel', 'satis', 'para', 'yonetici'),
      'izin', '{"ekle":true,"duzenle":true,"sil":true,"onay":true,"maliyet":true}'::jsonb, 'sayfalar', '[]'::jsonb);
  end if;
  select coalesce(d.data, '{}'::jsonb) into v_cfg from public.docs d where d.col = 'config' and d.id = 'genel';
  v_cfg := coalesce(v_cfg, '{}'::jsonb);
  if jsonb_typeof(v_cfg->'rolSekmeler'->v_rol) = 'array' then
    select coalesce(array_agg(x), array[]::text[]) into v_sayfalar from jsonb_array_elements_text(v_cfg->'rolSekmeler'->v_rol) x;
  else
    v_sayfalar := public.ozerp_varsayilan_sayfalar(v_rol);
  end if;
  v_izin := public.ozerp_varsayilan_izin(v_rol)
    || case when jsonb_typeof(v_cfg->'rolIzinleri'->v_rol) = 'object' then v_cfg->'rolIzinleri'->v_rol else '{}'::jsonb end;
  select jsonb_object_agg(e.key, public.ozerp_dogru(e.value)) into v_izin from jsonb_each(v_izin) e;
  v_para := coalesce((v_izin->>'maliyet')::boolean, false) or v_sayfalar && c_para_sayfa;
  v_alanlar := array['genel'];
  if v_para or exists (select 1 from unnest(v_sayfalar) s where s <> all (c_uretim_sayfa)) then v_alanlar := v_alanlar || 'satis'::text; end if;
  if v_para then v_alanlar := v_alanlar || 'para'::text; end if;
  return jsonb_build_object('id', v_id, 'ad', coalesce(v_kul->>'ad', ''), 'rol', v_rol, 'alanlar', to_jsonb(v_alanlar),
    'izin', v_izin, 'sayfalar', to_jsonb(v_sayfalar));
end $$;

create or replace function public.ozerp_alanlar()
returns text[] language sql stable as $$
  select coalesce(array(select jsonb_array_elements_text(public.ozerp_ben()->'alanlar')), array[]::text[])
$$;

-- p_islem: ekle | duzenle | sil. Satır güvenliği kuralları bunu çağırır.
create or replace function public.ozerp_yazabilir(p_col text, p_id text, p_data jsonb, p_islem text, p_ben jsonb)
returns boolean language plpgsql stable set search_path = public as $$
declare v_izin jsonb;
begin
  if p_ben is null then return false; end if;
  if p_ben->>'rol' = 'Yönetici' then return true; end if;
  if not (p_ben->'alanlar') ? public.ozerp_alan(p_col, p_data) then return false; end if;
  v_izin := p_ben->'izin';
  if p_col = 'islemGecmisi' then return false; end if;                    -- yalnız ozerp_gecmis_ekle ile
  if p_col = 'kullanicilar' then return p_islem = 'duzenle' and p_id = p_ben->>'id'; end if; -- yalnız kendi kaydı (alanlar tetikleyicide)
  if p_col = 'config' then return p_islem = 'duzenle' and ((v_izin->>'ekle')::boolean or (v_izin->>'duzenle')::boolean); end if;
  -- sistem belgeleri (programda DENETIM_HARIC): kayıt eklemenin yan etkisi, her rol yazar
  if p_col = any (array['stokHareketleri','puantaj','makineKontrolleri','arsiv','silinenler']) then return true; end if;
  if p_islem = 'sil' then return coalesce((v_izin->>'sil')::boolean, false); end if;
  return coalesce((v_izin->>'ekle')::boolean, false) or coalesce((v_izin->>'duzenle')::boolean, false);
end $$;

-- 4) Kayıt sırasında: maaşı ayır, kullanıcı ve yetki ayarlarını koru ------------------------------------------
create or replace function public.ozerp_yaz_tetik()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_guvenli boolean := coalesce(auth.jwt() ->> 'role', '') <> 'authenticated';  -- SQL editörü, service_role (gece yedeği)
  v_ben jsonb; v_yon boolean; v_ozel jsonb; k text;
begin
  if not v_guvenli then v_ben := public.ozerp_ben(); end if;
  v_yon := v_guvenli or coalesce(v_ben->>'rol', '') = 'Yönetici';

  -- maaş / telefon / doğum tarihi: para alanını okuyan yazdıysa personelOzel'e taşınır, okumayan yazdıysa yok sayılır
  if new.col = 'personel' and new.data ?| public.ozerp_personel_ozel() then
    if v_guvenli or coalesce((v_ben->'alanlar') ? 'para', false) then
      select jsonb_object_agg(e.key, e.value) into v_ozel from jsonb_each(new.data) e where e.key = any (public.ozerp_personel_ozel());
      insert into public.docs (col, id, data) values ('personelOzel', new.id, v_ozel)
        on conflict (col, id) do update set data = public.docs.data || excluded.data;
    end if;
    new.data := new.data - public.ozerp_personel_ozel();
  end if;

  if new.col = 'kullanicilar' then
    new.data := new.data - 'parolaHash' - 'parolaTuz' - 'pin';
    if new.data ? 'eposta' then
      new.data := jsonb_set(new.data, '{eposta}', to_jsonb(lower(btrim(coalesce(new.data->>'eposta', '')))));
    end if;
    if not v_yon then
      if tg_op <> 'UPDATE' or new.id <> coalesce(v_ben->>'id', '')
         or (new.data->'rol') is distinct from (old.data->'rol')
         or (new.data->'eposta') is distinct from (old.data->'eposta')
         or (new.data->'aktif') is distinct from (old.data->'aktif') then
        raise exception 'OzERP: kullanıcıları ve rolleri yalnız yönetici değiştirebilir' using errcode = '42501';
      end if;
    end if;
    if coalesce(new.data->>'eposta', '') <> '' and exists (
      select 1 from public.docs d where d.col = 'kullanicilar' and d.id <> new.id and lower(btrim(d.data->>'eposta')) = new.data->>'eposta'
    ) then
      raise exception 'OzERP: % e-postası başka bir kullanıcıda kayıtlı', new.data->>'eposta' using errcode = '23505';
    end if;
    -- en az bir yönetici e-postasıyla kalmalı (yoksa kimse giremez)
    if tg_op = 'UPDATE' and not v_guvenli
       and coalesce(nullif(old.data->>'rol', ''), 'Yönetici') = 'Yönetici' and coalesce(old.data->>'eposta', '') <> ''
       and not (coalesce(nullif(new.data->>'rol', ''), 'Yönetici') = 'Yönetici' and coalesce(new.data->>'eposta', '') <> '')
       and not exists (select 1 from public.docs d where d.col = 'kullanicilar' and d.id <> new.id
                        and coalesce(nullif(d.data->>'rol', ''), 'Yönetici') = 'Yönetici' and coalesce(btrim(d.data->>'eposta'), '') <> '') then
      raise exception 'OzERP: e-postası girili en az bir yönetici kalmalı' using errcode = '42501';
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

create or replace function public.ozerp_sil_tetik()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.col = 'personel' then
    -- maaşı gören silerse özel bilgiler de silinir (Silinenler'deki kopyası onları içerir, geri yüklenince döner);
    -- görmeyen silerse personelOzel durur: kopyada yok, kayıt geri yüklenince yine bağlanır
    if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' or coalesce((public.ozerp_ben()->'alanlar') ? 'para', false) then
      delete from public.docs where col = 'personelOzel' and id = old.id;
    end if;
  elsif old.col = 'kullanicilar' and coalesce(auth.jwt() ->> 'role', '') = 'authenticated'
     and coalesce(nullif(old.data->>'rol', ''), 'Yönetici') = 'Yönetici' and coalesce(old.data->>'eposta', '') <> ''
     and not exists (select 1 from public.docs d where d.col = 'kullanicilar' and d.id <> old.id
                      and coalesce(nullif(d.data->>'rol', ''), 'Yönetici') = 'Yönetici' and coalesce(btrim(d.data->>'eposta'), '') <> '') then
    raise exception 'OzERP: e-postası girili en az bir yönetici kalmalı' using errcode = '42501';
  end if;
  return old;
end $$;

-- 5) Programın çağırdığı işlemler --------------------------------------------------------------------------
-- Kısmi güncelleme: satır güvenliğine tabidir; yetki yoksa ya da belge yoksa hata verir (eskiden sessizce geçebilirdi)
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

-- İşlem geçmişine bir satır ekler. Satır, kaydın alanına göre aylık belgeye (ör. 2026-12-para-p1) yazılır;
-- "kullanici" oturumdan gelir. p_ornek: alanı belirlemek için kaydın kendisi (ör. { tur: 'bordro' }).
-- p_yerine: kişinin son 10 dakikadaki kendi satırı verilirse yeni satır onun yerine yazılır (ayar değişiklikleri tek satırda birleşir).
drop function if exists public.ozerp_gecmis_ekle(jsonb, jsonb);
create or replace function public.ozerp_gecmis_ekle(p_satir jsonb, p_ornek jsonb default null, p_yerine text default null)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_ben jsonb := public.ozerp_ben();
  v_alan text; v_ay text; v_parca int; v_sayi int; v_did text; v_eid text; v_satir jsonb; v_simdi text;
begin
  if v_ben is null then raise exception 'OzERP: bu e-posta için kullanıcı tanımlı değil' using errcode = '42501'; end if;
  if jsonb_typeof(p_satir) is distinct from 'object' then raise exception 'OzERP: geçersiz geçmiş satırı'; end if;
  v_alan := public.ozerp_alan(p_satir->>'koleksiyon', coalesce(p_ornek, '{}'::jsonb));
  if p_satir->>'koleksiyon' = 'islemGecmisi' then v_alan := 'yonetici'; end if;
  v_simdi := to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_ay := to_char(clock_timestamp() at time zone 'Europe/Istanbul', 'YYYY-MM');
  v_eid := 'k' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);
  v_satir := (p_satir - 'id' - '_kova')
    || jsonb_build_object('kullanici', coalesce(nullif(v_ben->>'ad', ''), '-'), 'olusturan', coalesce(v_ben->>'ad', ''), 'olusturma', v_simdi);
  if length(coalesce(v_satir->>'ayrinti', '')) > 400 then v_satir := jsonb_set(v_satir, '{ayrinti}', to_jsonb(left(v_satir->>'ayrinti', 400))); end if;
  if coalesce(p_yerine, '') <> '' then
    select d.id into v_did from public.docs d
     where d.col = 'islemGecmisi' and d.data->>'alan' = v_alan and (d.data->'kayitlar') ? p_yerine
       and d.data->'kayitlar'->p_yerine->>'kullanici' = v_satir->>'kullanici'
       and d.data->'kayitlar'->p_yerine->>'koleksiyon' is not distinct from v_satir->>'koleksiyon'
       and d.data->'kayitlar'->p_yerine->>'olusturma' >= to_char((clock_timestamp() - interval '10 minutes') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
     limit 1;
    if v_did is not null then
      update public.docs set data = jsonb_set(data, array['kayitlar', p_yerine], v_satir) where col = 'islemGecmisi' and id = v_did;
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
  values ('islemGecmisi', v_did, jsonb_build_object('ay', v_ay, 'alan', v_alan, 'parca', v_parca,
          'olusturma', v_ay || '-01T00:00:00.' || lpad(v_parca::text, 3, '0') || 'Z', 'kayitlar', jsonb_build_object(v_eid, v_satir)))
  on conflict (col, id) do update
    set data = public.docs.data || jsonb_build_object('kayitlar', coalesce(public.docs.data->'kayitlar', '{}'::jsonb) || jsonb_build_object(v_eid, v_satir));
  return v_eid;
end $$;

-- 6) Mevcut veriyi yeni düzene taşı ---------------------------------------------------------------------------
-- 6a) Maaş, telefon, doğum tarihi personelOzel'e
insert into public.docs (col, id, data)
select 'personelOzel', d.id, (select jsonb_object_agg(e.key, e.value) from jsonb_each(d.data) e where e.key = any (public.ozerp_personel_ozel()))
  from public.docs d where d.col = 'personel' and d.data ?| public.ozerp_personel_ozel()
on conflict (col, id) do update set data = public.docs.data || excluded.data;
update public.docs set data = data - public.ozerp_personel_ozel()
 where col = 'personel' and data ?| public.ozerp_personel_ozel();

-- 6b) Kullanıcılar: parola izleri silinir, e-posta küçük harfe
update public.docs
   set data = (data - 'parolaHash' - 'parolaTuz' - 'pin')
              || case when data ? 'eposta' then jsonb_build_object('eposta', lower(btrim(coalesce(data->>'eposta', '')))) else '{}'::jsonb end
 where col = 'kullanicilar';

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
      v_alan := case when coalesce(r.satir->>'ayrinti', '') ~ ('(' || array_to_string(public.ozerp_personel_ozel(), '|') || ')') then 'para' else 'genel' end;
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

-- 7) Satır güvenliği ve tetikleyiciler ------------------------------------------------------------------------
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

-- 8) Kim neyi çağırabilir -------------------------------------------------------------------------------------
revoke all on function public.ozerp_ben() from public, anon;
revoke all on function public.ozerp_gecmis_ekle(jsonb, jsonb, text) from public, anon;
revoke all on function public.doc_merge(text, text, jsonb) from public, anon;
grant execute on function public.ozerp_ben() to authenticated, service_role;
grant execute on function public.ozerp_alanlar() to authenticated, service_role;
grant execute on function public.ozerp_alan(text, jsonb) to authenticated, service_role;
grant execute on function public.ozerp_personel_ozel() to authenticated, service_role;
grant execute on function public.ozerp_yazabilir(text, text, jsonb, text, jsonb) to authenticated, service_role;
grant execute on function public.ozerp_gecmis_ekle(jsonb, jsonb, text) to authenticated, service_role;
grant execute on function public.doc_merge(text, text, jsonb) to authenticated, service_role;

commit;

-- Kurulumdan sonra kontrol (isteğe bağlı): kendi hesabınızla programı açın; Kullanıcılar ekranında "Sunucu yetkisi: açık" yazar.
