-- Ningbox Admin v2 migration (safe to run multiple times, zero downtime)
-- Run in Supabase SQL Editor. Does NOT require restarting xray / hysteria.

-- 1. Monthly traffic auto-reset fields on clients
alter table public.clients
  add column if not exists traffic_reset_at timestamptz,
  add column if not exists billing_cycle_days integer not null default 30,
  add column if not exists disabled_by_limit boolean not null default false;

-- Backfill traffic_reset_at for existing active clients with an expiry date
update public.clients
set traffic_reset_at = coalesce(expires_at, now() + interval '30 days')
where traffic_reset_at is null and is_active = true;

-- 2. Hourly per-client traffic stats (auto-pruned after 7 days by xray-worker)
create table if not exists public.traffic_hourly (
  client_id uuid not null references public.clients(id) on delete cascade,
  hour timestamptz not null,
  up_bytes bigint not null default 0,
  down_bytes bigint not null default 0,
  proto text not null default 'unknown',
  primary key (client_id, hour, proto)
);
create index if not exists idx_traffic_hourly_hour on public.traffic_hourly (hour desc);
alter table public.traffic_hourly enable row level security;

-- 3. Server VPS telemetry metrics (written every 1 min by xray-worker, pruned after 7 days)
create table if not exists public.server_metrics (
  ts timestamptz primary key default now(),
  load1 real not null default 0,
  load5 real not null default 0,
  ram_used_mb integer not null default 0,
  ram_total_mb integer not null default 0,
  disk_pct smallint not null default 0,
  online_clients integer not null default 0,
  rx_bps bigint not null default 0,
  tx_bps bigint not null default 0,
  services_json jsonb not null default '{}'::jsonb
);
create index if not exists idx_server_metrics_ts on public.server_metrics (ts desc);
alter table public.server_metrics enable row level security;

-- 4. Admin login rate-limit table (protects /api/login against brute-force)
create table if not exists public.admin_login_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists idx_admin_login_attempts_ip_at on public.admin_login_attempts (ip, attempted_at desc);
alter table public.admin_login_attempts enable row level security;

-- 5. Helpful index on domain_events for fast 7-day / 30-day aggregation
create index if not exists idx_domain_events_occurred_at on public.domain_events (occurred_at desc);
