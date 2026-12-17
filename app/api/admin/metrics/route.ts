import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdmin } from "@/lib/session";

function mskHourLabel(d: Date): string {
  return d.toLocaleTimeString("ru-RU", { timeZone: "Europe/Moscow", hour: "2-digit", minute: "2-digit" });
}

export async function GET(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const sb = supabaseAdmin();
  const since24h = new Date(Date.now() - 24 * 3600_000).toISOString();
  // Fetch 9 days so we have a previous-day baseline for day-over-day delta on day 1 of the 7-day window.
  const since9d = new Date(Date.now() - 9 * 86_400_000).toISOString().slice(0, 10);

  // 1. Server telemetry (server_metrics)
  let serverLatest: any = null;
  const serverSeries: { label: string; mbps: number; load: number; online: number }[] = [];
  const { data: sm, error: smErr } = await sb
    .from("server_metrics")
    .select("ts, load1, load5, ram_used_mb, ram_total_mb, disk_pct, online_clients, rx_bps, tx_bps, services_json")
    .gte("ts", since24h)
    .order("ts", { ascending: true })
    .limit(1500);

  if (!smErr && sm && sm.length > 0) {
    serverLatest = sm[sm.length - 1];
    const buckets = new Map<string, { mbpsSum: number; loadSum: number; onlineMax: number; n: number }>();
    for (const r of sm) {
      const k = new Date(r.ts).toISOString().slice(0, 13);
      const mbps = (Number(r.rx_bps || 0) + Number(r.tx_bps || 0)) / 1_000_000;
      const cur = buckets.get(k) || { mbpsSum: 0, loadSum: 0, onlineMax: 0, n: 0 };
      cur.mbpsSum += mbps;
      cur.loadSum += Number(r.load1 || 0);
      cur.onlineMax = Math.max(cur.onlineMax, Number(r.online_clients || 0));
      cur.n += 1;
      buckets.set(k, cur);
    }
    for (let i = 23; i >= 0; i--) {
      const d = new Date(Date.now() - i * 3600_000);
      d.setUTCMinutes(0, 0, 0);
      const k = d.toISOString().slice(0, 13);
      const b = buckets.get(k);
      serverSeries.push({
        label: mskHourLabel(d),
        mbps: b ? Math.round((b.mbpsSum / b.n) * 10) / 10 : 0,
        load: b ? Math.round((b.loadSum / b.n) * 100) / 100 : 0,
        online: b ? b.onlineMax : 0,
      });
    }
  }

  // 2. traffic_daily stores cumulative end-of-day counters per client -> compute day-over-day deltas!
  const { data: daily } = await sb
    .from("traffic_daily")
    .select("client_id, day, up, down")
    .gte("day", since9d)
    .order("day", { ascending: true });

  const byClient = new Map<string, { day: string; total: number }[]>();
  for (const r of daily || []) {
    const total = Number(r.up || 0) + Number(r.down || 0);
    const arr = byClient.get(r.client_id) || [];
    arr.push({ day: r.day, total });
    byClient.set(r.client_id, arr);
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const cutoff7d = new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);
  const dayTotals = new Map<string, number>();
  const client7d = new Map<string, number>();
  const clientToday = new Map<string, number>();

  for (const [cid, rows] of byClient.entries()) {
    for (let i = 0; i < rows.length; i++) {
      const cur = rows[i];
      if (i === 0) continue; // baseline row before window
      const prev = rows[i - 1];
      // If counter reset (cur < prev), use cur as the new delta; otherwise cur - prev
      const delta = cur.total >= prev.total ? cur.total - prev.total : cur.total;
      if (cur.day >= cutoff7d) {
        dayTotals.set(cur.day, (dayTotals.get(cur.day) || 0) + delta);
        client7d.set(cid, (client7d.get(cid) || 0) + delta);
      }
      if (cur.day === todayIso) {
        clientToday.set(cid, delta);
      }
    }
  }

  const dailySeries = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    dailySeries.push({
      label: iso.slice(5).split("-").reverse().join("."),
      bytes: dayTotals.get(iso) || 0,
    });
  }

  const topConsumers = [...client7d.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([client_id, bytes7d]) => ({
      client_id,
      bytes7d,
      bytesToday: clientToday.get(client_id) || 0,
    }));

  return NextResponse.json({
    hasServerMetrics: !!serverLatest,
    serverLatest,
    serverSeries,
    dailySeries,
    topConsumers,
  });
}
