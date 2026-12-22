-- OzERP · CNC canlı izleme tabloları (r465)
--
-- Supabase › SQL Editor › New query'ye yapıştırıp bir kez çalıştırın (Run). Tekrar çalıştırmak zararsızdır; toplanmış veri silinmez.
-- OzERP'nin kayıtlarına (docs tablosu) dokunmaz; yalnız yeni tablolar ekler. Geri almak için: supabase/cnc-geri-al.sql
--
-- Yol: CNC → köprü (atölyedeki bilgisayar) → public.cnc_yaz(anahtar, paket) → aşağıdaki tablolar → OzERP › CNC Canlı İzleme
--   cnc_kopru  köprünün son sinyali
--   cnc_canli  her makinenin şu anki durumu (makine başına tek satır)
--   cnc_olay   bitmiş durum aralıkları: günün çizelgesi, duruşlar ve sayılan adet buradan
--
-- Kim ne yapabilir:
--   OzERP'ye giriş yapan kullanıcı   yalnız okur
--   giriş yapmamış biri              hiçbir şey göremez
--   köprü                            yalnız cnc_yaz ve cnc_ayar'ı, kendi anahtarıyla çağırır; başka hiçbir tabloyu okuyamaz, yazamaz
--
-- Köprü anahtarı kurulumda bir kez üretilir, yalnız SQL Editor'den (yeniden çalıştırılırsa eski anahtar geçersiz olur):
--   select cnc_ozel.anahtar_uret('atolye');

begin;

do $$
begin
  if to_regclass('public.docs') is null then
    raise exception 'OzERP: public.docs tablosu yok. Bu betik OzERP veritabanında çalıştırılmalı.';
  end if;
end $$;

-- 1) Tablolar -------------------------------------------------------------------------------------------------
create table if not exists public.cnc_kopru (
  id    text primary key,
  son   timestamptz not null,
  surum text not null default '',
  hata  text not null default ''          -- köprünün kendi bildirdiği sorun (ör. "CNC-3 ağda yok")
);

create table if not exists public.cnc_canli (
  makine_id  text primary key,            -- OzERP'deki makinenin kimliği (docs, col = 'makineler')
  kopru      text not null,
  durum      text not null check (durum in ('calisiyor', 'bekliyor', 'ayar', 'alarm', 'kapali')),
  durum_bas  timestamptz not null,        -- bu durumun gerçek başlangıcı (gece yarısında bölünmez)
  program    text,
  sayac      integer,                     -- kontrolün parça sayacı (ham)
  hedef      integer,                     -- kontrolde yazılı hedef adet
  adet       integer not null default 0,  -- bu durumda, bugün (gece yarısından beri) sayılan parça
  cevrim_sn  numeric(10, 1),              -- son parçanın çevrim süresi
  alarm      text,
  guncelleme timestamptz not null default now()
);

create table if not exists public.cnc_olay (
  sira      bigint generated always as identity primary key, -- ekran yalnız son okuduğundan sonrakileri ister
  id        text not null unique,         -- köprünün verdiği kimlik: aynı aralık iki kez gönderilse de tek satır olur
  makine_id text not null,
  durum     text not null check (durum in ('calisiyor', 'bekliyor', 'ayar', 'alarm', 'kapali')),
  bas       timestamptz not null,
  bit       timestamptz not null,
  program   text,
  alarm     text,
  adet      integer not null default 0,
  check (bit > bas)
);
create index if not exists cnc_olay_bas on public.cnc_olay (bas);

-- 2) Yetki: giriş yapan okur, kimse doğrudan yazamaz ----------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['cnc_kopru', 'cnc_canli', 'cnc_olay'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists "giris yapan okur" on public.%I', t);
    execute format('create policy "giris yapan okur" on public.%I for select to authenticated using (true)', t);
  end loop;
end $$;

-- 3) Köprü anahtarı: yalnız SHA-256 özeti saklanır, anahtarın kendisi hiçbir yerde durmaz --------------------
create schema if not exists cnc_ozel;
revoke all on schema cnc_ozel from public, anon, authenticated;
create table if not exists cnc_ozel.anahtar (
  kopru     text primary key,
  ozet      text not null unique,
  olusturma timestamptz not null default now()
);

create or replace function cnc_ozel.anahtar_uret(p_kopru text)
returns text language plpgsql set search_path = '' as $$
declare v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if p_kopru is null or p_kopru !~ '^[a-z0-9-]{2,30}$' then
    raise exception 'OzERP: köprü adı küçük harf, rakam ve tireden oluşmalı (ör. atolye).';
  end if;
  insert into cnc_ozel.anahtar (kopru, ozet) values (p_kopru, encode(sha256(convert_to(v, 'UTF8')), 'hex'))
    on conflict (kopru) do update set ozet = excluded.ozet, olusturma = now();
  return v;
end $$;

create or replace function cnc_ozel.kopru_bul(p_anahtar text)
returns text language plpgsql stable set search_path = '' as $$
declare v text;
begin
  select a.kopru into v from cnc_ozel.anahtar a where a.ozet = encode(sha256(convert_to(p_anahtar, 'UTF8')), 'hex');
  if v is null then raise exception 'OzERP: köprü anahtarı geçersiz.' using errcode = '28000'; end if;
  return v;
end $$;
revoke all on all functions in schema cnc_ozel from public, anon, authenticated;

-- 4) Köprünün yazdığı tek kapı --------------------------------------------------------------------------------
-- Paket: { surum, hata,
--   canli: [{ makine, durum, bas, program, sayac, hedef, adet, cevrim, alarm }],      yalnız değişen makineler
--   olay:  [{ id, makine, durum, bas, bit, program, alarm, adet }] }                  yalnız biten aralıklar
-- Boş paket ({}) "ayaktayım" sinyalidir. Aynı paketi yeniden göndermek zararsızdır.
-- Dönen: { simdi: sunucu saati (köprü saatini buna göre düzeltir), atlanan: OzERP'de olmayan makine kimlikleri }
create or replace function public.cnc_yaz(p_anahtar text, p_paket jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_kopru   text := cnc_ozel.kopru_bul(p_anahtar);
  v_simdi   timestamptz := clock_timestamp();
  v_sinir   timestamptz := v_simdi + interval '2 minutes'; -- saati ileri kalmış köprünün gelecekteki kaydı alınmaz
  v_canli   jsonb := coalesce(nullif(p_paket -> 'canli', 'null'), '[]');
  v_olay    jsonb := coalesce(nullif(p_paket -> 'olay', 'null'), '[]');
  v_makine  text[];
  v_atlanan jsonb;
begin
  if jsonb_typeof(v_canli) <> 'array' or jsonb_typeof(v_olay) <> 'array' then
    raise exception 'OzERP: paket biçimi hatalı (canli ve olay liste olmalı).' using errcode = '22023';
  end if;
  if jsonb_array_length(v_canli) > 200 or jsonb_array_length(v_olay) > 1000 then
    raise exception 'OzERP: paket çok büyük (canli en çok 200, olay en çok 1000 satır).' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(465001); -- paketler sırayla yazılır: ekran "sira" ile okurken satır kaçırmaz
  select coalesce(array_agg(d.id::text), '{}') into v_makine from public.docs d where d.col = 'makineler';

  insert into public.cnc_kopru as k (id, son, surum, hata)
    values (v_kopru, v_simdi, left(coalesce(p_paket ->> 'surum', ''), 40), left(coalesce(p_paket ->> 'hata', ''), 300))
    on conflict (id) do update set son = excluded.son, surum = excluded.surum, hata = excluded.hata
    where k.son < excluded.son - interval '20 seconds' or k.surum <> excluded.surum or k.hata <> excluded.hata;

  insert into public.cnc_canli as c (makine_id, kopru, durum, durum_bas, program, sayac, hedef, adet, cevrim_sn, alarm, guncelleme)
    select distinct on (x.makine) x.makine, v_kopru, x.durum, x.bas, left(x.program, 100), x.sayac, x.hedef, coalesce(x.adet, 0), x.cevrim, left(x.alarm, 300), v_simdi
      from jsonb_to_recordset(v_canli) as x(makine text, durum text, bas timestamptz, program text, sayac integer, hedef integer, adet integer, cevrim numeric(10, 1), alarm text)
     where x.makine = any (v_makine) and x.bas <= v_sinir
     order by x.makine, x.bas desc
    on conflict (makine_id) do update set kopru = excluded.kopru, durum = excluded.durum, durum_bas = excluded.durum_bas, program = excluded.program, sayac = excluded.sayac,
      hedef = excluded.hedef, adet = excluded.adet, cevrim_sn = excluded.cevrim_sn, alarm = excluded.alarm, guncelleme = excluded.guncelleme
    where excluded.durum_bas >= c.durum_bas -- geç gelen eski durum yenisini ezmez; değişmeyen satır yazılmaz (ekranlara boşuna haber gitmesin)
      and (c.kopru, c.durum, c.durum_bas, c.program, c.sayac, c.hedef, c.adet, c.cevrim_sn, c.alarm)
        is distinct from (excluded.kopru, excluded.durum, excluded.durum_bas, excluded.program, excluded.sayac, excluded.hedef, excluded.adet, excluded.cevrim_sn, excluded.alarm);

  insert into public.cnc_olay (id, makine_id, durum, bas, bit, program, alarm, adet)
    select x.id, x.makine, x.durum, x.bas, x.bit, left(x.program, 100), left(x.alarm, 300), coalesce(x.adet, 0)
      from jsonb_to_recordset(v_olay) as x(id text, makine text, durum text, bas timestamptz, bit timestamptz, program text, alarm text, adet integer)
     where x.makine = any (v_makine) and x.bit > x.bas and x.bit <= v_sinir
     order by x.bas
    on conflict (id) do nothing;

  select coalesce(jsonb_agg(distinct s.m), '[]') into v_atlanan
    from (select e.x ->> 'makine' as m from jsonb_array_elements(v_canli || v_olay) as e(x)) s where not (s.m = any (v_makine));
  return jsonb_build_object('simdi', clock_timestamp(), 'atlanan', v_atlanan);
end $$;

-- 5) Köprünün okuduğu ayar: hangi makineye hangi yoldan bağlanacak (OzERP › CNC Canlı İzleme › Bağlantılar'da girilir) ----
create or replace function public.cnc_ayar(p_anahtar text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_kopru text := cnc_ozel.kopru_bul(p_anahtar);
begin
  return jsonb_build_object('kopru', v_kopru, 'simdi', clock_timestamp(), 'makineler', (
    select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'ad', d.data ->> 'ad', 'kontrol', d.data ->> 'kontrolUnitesi', 'yontem', d.data ->> 'cncYontem',
             'ip', d.data ->> 'cncIp', 'port', nullif(d.data ->> 'cncPort', '')) order by d.data ->> 'ad'), '[]')
      from public.docs d
     where d.col = 'makineler' and coalesce(d.data ->> 'cncYontem', '') not in ('', 'yok') and coalesce(d.data ->> 'durum', '') <> 'Pasif'));
end $$;

revoke all on function public.cnc_yaz(text, jsonb), public.cnc_ayar(text) from public, authenticated;
grant execute on function public.cnc_yaz(text, jsonb), public.cnc_ayar(text) to anon;

-- 6) Canlı yayın: değişen satır açık ekranlara anında gider ----------------------------------------------------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
  foreach t in array array['cnc_kopru', 'cnc_canli'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;

select 'CNC tabloları kuruldu. Köprü anahtarını üretmek için: select cnc_ozel.anahtar_uret(''atolye'');' as sonuc;
