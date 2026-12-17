import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdmin } from "@/lib/session";

export async function GET(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const sb = supabaseAdmin();
  const since24h = new Date(Date.now() - 24 * 3600_000).toISOString();
  const since7d = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);

  // 1. Try server_metrics (graceful if table doesn't exist yet)
  let serverLatest: any = null;
  let serverSeries: { label: string; mbps: number; load: number; online: number }[] = [];
  const { data: sm, error: smErr } = await sb
    .from("server_metrics")
    .select("ts, load1, load5, ram_used_mb, ram_total_mb, disk_pct, online_clients, rx_bps, tx_bps, services_json")
    .gte("ts", since24h)
    .order("ts", { ascending: true })
    .limit(1500);

  if (!smErr && sm && sm.length > 0) {
    serverLatest = sm[sm.length - 1];
    // Bucket by hour for clean 24h chart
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
      const k = d.toISOString().slice(0, 13);
      const b = buckets.get(k);
      serverSeries.push({
        label: `${String(d.getHours()).padStart(2, "0")}:00`,
        mbps: b ? Math.round((b.mbpsSum / b.n) * 10) / 10 : 0,
        load: b ? Math.round((b.loadSum / b.n) * 100) / 100 : 0,
        online: b ? b.onlineMax : 0,
      });
    }
  }

  // 2. Daily traffic across all clients (works immediately with existing traffic_daily!)
  const { data: daily } = await sb
    .from("traffic_daily")
    .select("client_id, day, up, down")
    .gte("day", since7d);

  const dayTotals = new Map<string, number>();
  const client7d = new Map<string, number>();
  const todayIso = new Date().toISOString().slice(0, 10);
  const clientToday = new Map<string, number>();

  for (const r of daily || []) {
    const bytes = Number(r.up || 0) + Number(r.down || 0);
    dayTotals.set(r.day, (dayTotals.get(r.day) || 0) + bytes);
    client7d.set(r.client_id, (client7d.get(r.client_id) || 0) + bytes);
    if (r.day === todayIso) {
      clientToday.set(r.client_id, (clientToday.get(r.client_id) || 0) + bytes);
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
