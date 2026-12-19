-- OzERP · sunucu tarafı yetkiyi geri alır (yetki.sql'den önceki hâl: giriş yapmış herkes her şeyi okur ve yazar).
-- Supabase › SQL Editor'de çalıştırılır. Tekrar çalıştırmak zararsızdır.
--
-- Ne olur:
--  - Rol ve alan kuralları, tetikleyiciler ve ozerp_* işlemleri kaldırılır. Program kendiliğinden eski girişe döner
--    (Supabase girişinden sonra listeden kullanıcı seçilir, uygulama parolası sorulur).
--  - Maaş, telefon ve doğum tarihi personelOzel belgelerinden yeniden personel kaydına yazılır.
--  - Silinmiş parola izleri geri gelmez: ilk girişte herkes kendi parolasını yeniden belirler
--    (yönetici parolası olmadığı için program buna izin verir; ilk iş yöneticinin parolasını belirleyin).
--  - Bölünmüş işlem geçmişi belgeleri olduğu gibi kalır; program hepsini okur.

begin;

drop trigger if exists ozerp_yaz on public.docs;
drop trigger if exists ozerp_sil on public.docs;

update public.docs p set data = p.data || u.data
  from public.docs u
 where p.col = 'personel' and u.col = 'personelOzel' and u.id = p.id;
delete from public.docs where col = 'personelOzel';

do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'docs' loop
    execute format('drop policy %I on public.docs', p.policyname);
  end loop;
end $$;
alter table public.docs enable row level security;
create policy "giris yapan okur" on public.docs for select to authenticated using (true);
create policy "giris yapan yazar" on public.docs for insert to authenticated with check (true);
create policy "giris yapan gunceller" on public.docs for update to authenticated using (true) with check (true);
create policy "giris yapan siler" on public.docs for delete to authenticated using (true);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as imza from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('doc_merge', 'ozerp_ben', 'ozerp_alanlar', 'ozerp_alan', 'ozerp_yazabilir',
              'ozerp_gecmis_ekle', 'ozerp_yaz_tetik', 'ozerp_sil_tetik', 'ozerp_varsayilan_sayfalar', 'ozerp_varsayilan_izin', 'ozerp_dogru', 'ozerp_personel_ozel') loop
    execute 'drop function ' || f.imza;
  end loop;
end $$;
create function public.doc_merge(p_col text, p_id text, p_patch jsonb)
returns void language sql security invoker set search_path = public as $$
  update public.docs set data = data || coalesce(p_patch, '{}'::jsonb) where col = p_col and id = p_id
$$;
revoke all on function public.doc_merge(text, text, jsonb) from public, anon;
grant execute on function public.doc_merge(text, text, jsonb) to authenticated, service_role;

commit;
