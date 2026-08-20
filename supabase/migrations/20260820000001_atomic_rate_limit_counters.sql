-- Isolate-safe atomic rate limit counters.
-- Replaces COUNT(*) over perf_metrics which raced across Edge isolates.

create table if not exists public.rate_limit_counters (
  key_hash text not null,
  window_start timestamptz not null,
  hit_count integer not null default 1,
  primary key (key_hash, window_start)
);

alter table public.rate_limit_counters enable row level security;
alter table public.rate_limit_counters force row level security;

revoke all on table public.rate_limit_counters from anon, authenticated;

create or replace function public.ratelimit_check(
  p_key_hash text,
  p_window_start timestamptz,
  p_max_requests int
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz;
  v_count int;
begin
  if p_key_hash is null or length(p_key_hash) < 8 then
    return false;
  end if;
  if p_max_requests is null or p_max_requests < 1 then
    return false;
  end if;

  v_window := date_trunc('minute', coalesce(p_window_start, now()));

  insert into public.rate_limit_counters (key_hash, window_start, hit_count)
  values (p_key_hash, v_window, 1)
  on conflict (key_hash, window_start)
  do update set hit_count = public.rate_limit_counters.hit_count + 1
  returning hit_count into v_count;

  return v_count <= p_max_requests;
end;
$$;

revoke all on function public.ratelimit_check(text, timestamptz, int) from public, anon, authenticated;
grant execute on function public.ratelimit_check(text, timestamptz, int) to service_role;
