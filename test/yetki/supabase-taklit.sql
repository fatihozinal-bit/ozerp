-- Test için Supabase taklidi: roller, auth.jwt() ve canlıdaki gibi docs tablosu (kurulum öncesi hâli).
-- Gerçek Supabase'de bunlar zaten vardır; bu dosya yalnız test/yetki/ testlerinde boş bir PostgreSQL'e yüklenir.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator login noinherit; end if;
end $$;
grant anon, authenticated, service_role to authenticator;
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim', true), ''), nullif(current_setting('request.jwt.claims', true), ''))::jsonb
$$;
create or replace function auth.role() returns text language sql stable as $$ select coalesce(auth.jwt() ->> 'role', '') $$;
grant usage on schema public to anon, authenticated, service_role;
-- giriş hesapları (Supabase › Authentication › Users); yalnız veritabanı sahibi okur
create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text, last_sign_in_at timestamptz, deleted_at timestamptz);
revoke all on auth.users from anon, authenticated, service_role;
-- Supabase'in varsayılanı: public'te açılan her işlevi üç rol de çağırabilir
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

drop table if exists public.docs cascade;
create table public.docs (col text not null, id text not null, data jsonb not null default '{}'::jsonb, primary key (col, id));
grant all on table public.docs to anon, authenticated, service_role;
alter table public.docs enable row level security;
-- kurulumdan önceki kural: giriş yapmış herkes her şeyi okur / yazar
create policy "giris yapan okur" on public.docs for select to authenticated using (true);
create policy "giris yapan yazar" on public.docs for insert to authenticated with check (true);
create policy "giris yapan gunceller" on public.docs for update to authenticated using (true) with check (true);
create policy "giris yapan siler" on public.docs for delete to authenticated using (true);
create or replace function public.doc_merge(p_col text, p_id text, p_patch jsonb) returns void language sql security definer as $$
  update public.docs set data = data || p_patch where col = p_col and id = p_id
$$;
grant execute on function public.doc_merge(text, text, jsonb) to authenticated;
