-- OzERP · sunucu yetkisini geri alır: veritabanı yetki.sql'den önceki kurallarına döner.
-- Supabase › SQL Editor › New query'ye yapıştırıp Run. Kayıt kaybolmaz, parolalar değişmez; herkes sayfayı bir kez yenilesin.
-- Tekrar çalıştırmak zararsızdır. Sonra istenirse yetki.sql yeniden kurulabilir (hesap bağlantıları durur).

begin;

do $$
begin
  if to_regclass('ozerp_yedek.eski') is null then
    raise exception 'OzERP: sunucu yetkisi kurulu değil (ya da zaten geri alınmış); hiçbir şey değişmedi.';
  end if;
  -- Betik sürerken kayıt yapan bekler (birkaç saniye), kaydı sonra yazılır; önce süren kayıtların bitmesi beklenir
  begin
    set local lock_timeout = '20s';
    execute 'lock table public.docs in access exclusive mode';
  exception when lock_not_available then
    raise exception 'OzERP: şu anda uzun süren bir kayıt var, hiçbir şey değişmedi. Bir dakika sonra yeniden çalıştırın.';
  end;
end $$;

drop trigger if exists ozerp_yaz on public.docs;
drop trigger if exists ozerp_sil on public.docs;
drop trigger if exists ozerp_ozel_yaz on public.docs;

-- Ayrılmış bilgiler (maaş, telefon, para ayarları) yerine döner
update public.docs p set data = p.data || u.data from public.docs u where p.col in ('personel', 'config') and u.col = p.col || 'Ozel' and u.id = p.id;
delete from public.docs where col in ('personelOzel', 'configOzel');
update public.docs set data = data - 'kapasiteUretim' where col = 'config' and data ? 'kapasiteUretim';
-- İşlem geçmişi satırları olduğu gibi kalır; alan işareti kalkar (yeniden kurulursa satırlar baştan ayrılır)
update public.docs set data = data - 'alan' where col = 'islemGecmisi' and data ? 'alan';

do $$
declare p record; f record; r record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'docs' loop
    execute format('drop policy %I on public.docs', p.policyname);
  end loop;
  for f in select x.oid::regprocedure as imza from pg_proc x join pg_namespace n on n.oid = x.pronamespace
            where n.nspname = 'public' and (x.proname like 'ozerp\_%' or x.proname = 'doc_merge') loop
    execute 'drop function ' || f.imza;
  end loop;
  -- Kurulumda saklanan eski kurallar ve doc_merge, izinleriyle birlikte birebir geri kurulur
  for r in select tanim from ozerp_yedek.eski order by sira loop execute r.tanim; end loop;
end $$;
drop schema ozerp_yedek cascade;

commit;

select 'Sunucu yetkisi geri alındı. Herkes sayfayı bir kez yenilesin.' as sonuc;
