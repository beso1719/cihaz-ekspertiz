-- Cihaz Ekspertiz · Supabase şeması
-- SQL Editor'da bir kez çalıştır. Tekrar çalıştırmak güvenli (idempotent).
-- Sonra secrets.sql (git'e girmez) ile Telegram token, chat id ve yönetici şifresini yaz.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net;

-- ---------- gizli şema ----------
create schema if not exists ek_private;
revoke all on schema ek_private from public, anon, authenticated;

create table if not exists ek_private.settings(
  key text primary key,
  value text not null
);
create table if not exists ek_private.pin_fail(
  at timestamptz not null default now()
);

-- ---------- tablolar ----------
create table if not exists public.ek_reports(
  id bigint generated always as identity primary key,
  share_id uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  code text,
  kind text,
  platform text,
  model text,
  score int,
  summary jsonb,
  data jsonb not null,
  device_id text,
  scan jsonb
);
create index if not exists ek_reports_created_idx on public.ek_reports(created_at desc);
create index if not exists ek_reports_code_idx on public.ek_reports(code);
create index if not exists ek_reports_device_idx on public.ek_reports(device_id, created_at desc);

create table if not exists public.ek_scans(
  code text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  os text,
  model text,
  data jsonb not null,
  report_id bigint references public.ek_reports(id) on delete set null
);

-- RLS açık + politika yok + yetki yok → istemci tabloları doğrudan göremez
alter table public.ek_reports enable row level security;
alter table public.ek_scans enable row level security;
revoke all on public.ek_reports from anon, authenticated;
revoke all on public.ek_scans from anon, authenticated;

-- ---------- yardımcılar ----------
create or replace function ek_private.h(t text) returns text
language sql immutable set search_path = '' as $$
  select replace(replace(replace(coalesce(t,''),'&','&amp;'),'<','&lt;'),'>','&gt;')
$$;

-- yanlış şifre denemesi kaydı commit olsun diye exception yerine boolean döner
create or replace function ek_private.check_pin(p_pin text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare h text;
begin
  if (select count(*) from ek_private.pin_fail where at > now() - interval '15 minutes') >= 30 then
    return false;
  end if;
  select value into h from ek_private.settings where key = 'admin_pin_hash';
  if h is null or p_pin is null or extensions.crypt(p_pin, h) <> h then
    insert into ek_private.pin_fail default values;
    delete from ek_private.pin_fail where at < now() - interval '1 day';
    return false;
  end if;
  return true;
end $$;

create or replace function ek_private.tg(msg text) returns void
language plpgsql security definer set search_path = '' as $$
declare tok text; chat text;
begin
  select value into tok from ek_private.settings where key = 'tg_token';
  select value into chat from ek_private.settings where key = 'tg_chat';
  if tok is null or chat is null then return; end if;
  perform net.http_post(
    url := 'https://api.telegram.org/bot' || tok || '/sendMessage',
    body := jsonb_build_object('chat_id', chat, 'text', msg, 'parse_mode', 'HTML', 'disable_web_page_preview', true),
    headers := '{"Content-Type":"application/json"}'::jsonb
  );
exception when others then
  null; -- bildirim hatası kaydı engellemesin
end $$;

create or replace function ek_private.site() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select value from ek_private.settings where key = 'site'), 'https://beso1719.github.io/cihaz-ekspertiz/')
$$;

-- ---------- Telegram tetikleyicileri ----------
create or replace function ek_private.on_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare msg text; bozuk text; supheli text;
begin
  select string_agg(ek_private.h(x), ', ') into bozuk from jsonb_array_elements_text(coalesce(new.summary->'bozuk', '[]'::jsonb)) x;
  select string_agg(ek_private.h(x), ', ') into supheli from jsonb_array_elements_text(coalesce(new.summary->'supheli', '[]'::jsonb)) x;
  msg := (case when new.kind = 'pc' then '💻' else '📱' end)
    || ' <b>Yeni ekspertiz</b> · ' || coalesce(new.score::text, '—') || '/100' || E'\n'
    || '<b>' || ek_private.h(coalesce(nullif(new.model, ''), 'Model girilmemiş')) || '</b> · ' || ek_private.h(new.platform)
    || coalesce(' ' || ek_private.h(new.data->'device'->>'os_surum'), '') || E'\n'
    || case when coalesce((new.summary->>'kritik')::boolean, false) then '⛔ KRİTİK SORUN' || E'\n' else '' end
    || case when bozuk is not null then '🔴 Bozuk: ' || bozuk || E'\n' else '' end
    || case when supheli is not null then '🟠 Şüpheli: ' || supheli || E'\n' else '' end
    || case when bozuk is null and supheli is null then '🟢 Sorun bulunmadı' || E'\n' else '' end
    || case when coalesce(new.data->>'price', '') <> '' then '💰 ' || ek_private.h(left(new.data->>'price', 30)) || ' ₺' || E'\n' else '' end
    || case when coalesce(new.data->>'listing_url', '') ~* '^https?://' then '🔗 ' || ek_private.h(left(new.data->>'listing_url', 200)) || E'\n' else '' end
    || case when new.scan is not null then '🧾 PC betiği eklendi' || E'\n' else '' end
    || 'Fiş ' || coalesce(new.code, '?') || ' · <a href="' || ek_private.site() || 'yonetim/#r' || new.id || '">panelde aç</a>';
  perform ek_private.tg(left(msg, 4000));
  return new;
end $$;

drop trigger if exists ek_reports_notify on public.ek_reports;
create trigger ek_reports_notify after insert on public.ek_reports
  for each row execute function ek_private.on_report();

create or replace function ek_private.on_scan() returns trigger
language plpgsql security definer set search_path = '' as $$
declare msg text; lines text;
begin
  select string_agg('• ' || ek_private.h(x), E'\n') into lines from jsonb_array_elements_text(coalesce(new.data->'ozet', '[]'::jsonb)) x;
  msg := '🖥 <b>PC betiği çalıştı</b> · kod ' || new.code || E'\n'
    || ek_private.h(coalesce(nullif(new.model, ''), new.os, 'PC')) || E'\n'
    || coalesce(lines, '');
  perform ek_private.tg(left(msg, 4000));
  return new;
end $$;

drop trigger if exists ek_scans_notify on public.ek_scans;
create trigger ek_scans_notify after insert on public.ek_scans
  for each row execute function ek_private.on_scan();

-- ---------- açık RPC'ler ----------
create or replace function public.ek_submit_report(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_dev text := left(coalesce(p->>'device_id', ''), 64);
  v_code text := upper(left(coalesce(p->>'code', ''), 8));
  r public.ek_reports;
  sc public.ek_scans;
begin
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p->'results') <> 'array' then
    raise exception 'Geçersiz rapor';
  end if;
  if pg_column_size(p) > 400000 then raise exception 'Rapor çok büyük'; end if;
  if v_code !~ '^[A-Z0-9]{6}$' then raise exception 'Geçersiz fiş no'; end if;
  -- kuyruktan ikinci kez gelirse aynısını döndür
  select * into r from public.ek_reports where code = v_code and device_id = v_dev limit 1;
  if found then return jsonb_build_object('id', r.id, 'share_id', r.share_id, 'duplicate', true); end if;
  if (select count(*) from public.ek_reports where device_id = v_dev and created_at > now() - interval '10 minutes') >= 6 then
    raise exception 'Çok sık gönderim, biraz sonra tekrar dene';
  end if;
  if (select count(*) from public.ek_reports where created_at > now() - interval '10 minutes') >= 150 then
    raise exception 'Sunucu yoğun, biraz sonra tekrar dene';
  end if;
  select * into sc from public.ek_scans where code = v_code;
  insert into public.ek_reports(code, kind, platform, model, score, summary, data, device_id, scan)
  values (
    v_code,
    left(p->>'kind', 10),
    left(p->>'platform', 30),
    left(p->>'model', 120),
    case when (p->>'score') ~ '^\d{1,3}$' then (p->>'score')::int end,
    p->'summary',
    (p - 'device_id' - 'scan'),
    v_dev,
    sc.data
  )
  returning * into r;
  if sc.code is not null then
    update public.ek_scans set report_id = r.id where code = v_code;
  end if;
  return jsonb_build_object('id', r.id, 'share_id', r.share_id);
end $$;

create or replace function public.ek_attach_scan(p_code text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_code text := upper(coalesce(p_code, '')); rid bigint;
begin
  if v_code !~ '^[A-Z0-9]{6}$' then raise exception 'Geçersiz kod'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'Geçersiz veri'; end if;
  if pg_column_size(p_data) > 150000 then raise exception 'Veri çok büyük'; end if;
  if (select count(*) from public.ek_scans where created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'Sunucu yoğun, biraz sonra tekrar dene';
  end if;
  select id into rid from public.ek_reports where code = v_code order by id desc limit 1;
  insert into public.ek_scans(code, os, model, data, report_id)
  values (v_code, left(p_data->>'os', 30),
          left(trim(coalesce(p_data->'makine'->>'uretici', '') || ' ' || coalesce(p_data->'makine'->>'model', '')), 120),
          p_data, rid)
  on conflict (code) do update
    set data = excluded.data, os = excluded.os, model = excluded.model, updated_at = now(),
        report_id = coalesce(public.ek_scans.report_id, excluded.report_id);
  if rid is not null then
    update public.ek_reports set scan = p_data where id = rid;
  end if;
  return jsonb_build_object('ok', true, 'rapora_eklendi', rid is not null);
end $$;

create or replace function public.ek_get_scan(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select data from public.ek_scans where code = upper(p_code)
$$;

create or replace function public.ek_get_report(p_share uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r.data || jsonb_build_object('code', r.code, 'score', r.score, 'created_at', r.created_at, 'scan', r.scan)
  from public.ek_reports r where r.share_id = p_share
$$;

create or replace function public.ek_admin_list(p_pin text, p_limit int default 300) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not ek_private.check_pin(p_pin) then
    return jsonb_build_object('error', 'Şifre yanlış ya da çok fazla deneme yapıldı');
  end if;
  return jsonb_build_object(
    'reports', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select id, created_at, code, kind, platform, model, score, summary,
               data->>'listing_url' as listing_url, data->>'price' as price,
               data->'device'->>'os_surum' as os_surum,
               left(md5(coalesce(device_id, '')), 8) as device,
               scan is not null as has_scan
        from public.ek_reports order by created_at desc limit least(greatest(coalesce(p_limit, 300), 1), 1000)
      ) x), '[]'::jsonb),
    'scans', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.created_at desc) from (
        select code, created_at, os, model, report_id from public.ek_scans order by created_at desc limit 200
      ) s), '[]'::jsonb)
  );
end $$;

create or replace function public.ek_admin_get(p_pin text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare res jsonb;
begin
  if not ek_private.check_pin(p_pin) then
    return jsonb_build_object('error', 'Şifre yanlış ya da çok fazla deneme yapıldı');
  end if;
  select r.data || jsonb_build_object('id', r.id, 'share_id', r.share_id, 'code', r.code, 'score', r.score,
         'created_at', r.created_at, 'scan', r.scan, 'device_id', r.device_id)
    into res from public.ek_reports r where r.id = p_id;
  return coalesce(res, jsonb_build_object('error', 'Rapor bulunamadı'));
end $$;

revoke all on function public.ek_submit_report(jsonb) from public;
revoke all on function public.ek_attach_scan(text, jsonb) from public;
revoke all on function public.ek_get_scan(text) from public;
revoke all on function public.ek_get_report(uuid) from public;
revoke all on function public.ek_admin_list(text, int) from public;
revoke all on function public.ek_admin_get(text, bigint) from public;
grant execute on function public.ek_submit_report(jsonb) to anon, authenticated;
grant execute on function public.ek_attach_scan(text, jsonb) to anon, authenticated;
grant execute on function public.ek_get_scan(text) to anon, authenticated;
grant execute on function public.ek_get_report(uuid) to anon, authenticated;
grant execute on function public.ek_admin_list(text, int) to anon, authenticated;
grant execute on function public.ek_admin_get(text, bigint) to anon, authenticated;
revoke all on all functions in schema ek_private from public, anon, authenticated;
