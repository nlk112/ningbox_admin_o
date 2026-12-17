import { ONLINE_MS, SUB_BASE } from "@/lib/clients";

export const COLS_BASE =
  "id, email, label, username, phone, mode, is_active, expires_at, traffic_limit_bytes, total_uplink_bytes, total_downlink_bytes, last_seen_at, created_at, sub_token, log_domains, last_proto, ningbox_seen_at, sub_fetched_at, sub_user_agent, sub_crypt";

export const COLS = `${COLS_BASE}, traffic_reset_at, billing_cycle_days`;

export function shape(c: any) {
  const down = Number(c.total_downlink_bytes) || 0;
  const up = Number(c.total_uplink_bytes) || 0;
  const { sub_token, total_uplink_bytes, total_downlink_bytes, ...rest } = c;
  return {
    ...rest,
    traffic_limit_bytes: c.traffic_limit_bytes == null ? null : Number(c.traffic_limit_bytes),
    traffic_reset_at: c.traffic_reset_at ?? null,
    billing_cycle_days: Number(c.billing_cycle_days) || 30,
    down,
    up,
    used: down + up,
    online: !!c.last_seen_at && Date.now() - new Date(c.last_seen_at).getTime() < ONLINE_MS,
    sub_url: sub_token ? SUB_BASE + sub_token : null,
  };
}
