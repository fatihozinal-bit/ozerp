-- OzERP · CNC canlı izleme tablolarını kaldırır (cnc.sql'den önceki hâl).
-- DİKKAT: makinelerden toplanmış bütün geçmiş (cnc_olay) silinir, geri gelmez. OzERP'nin kayıtlarına (docs) dokunmaz;
-- Duruş Kayıtları'na yazılmış nedenler ve üretim kayıtları yerinde kalır.
-- Supabase › SQL Editor'de çalıştırılır. Tekrar çalıştırmak zararsızdır.

begin;
drop function if exists public.cnc_yaz(text, jsonb);
drop function if exists public.cnc_ayar(text, text);
drop table if exists public.cnc_kopru, public.cnc_canli, public.cnc_olay; -- canlı yayından da kendiliğinden çıkar
drop schema if exists cnc_ozel cascade;
notify pgrst, 'reload schema';
commit;
