import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdmin } from "@/lib/session";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const { id } = await params;
  const sb = supabaseAdmin();
  const since24h = new Date(Date.now() - 24 * 3600_000).toISOString();

  // Try hourly metrics first
  const { data: hourly, error: hErr } = await sb
    .from("traffic_hourly")
    .select("hour, up_bytes, down_bytes, proto")
    .eq("client_id", id)
    .gte("hour", since24h)
    .order("hour", { ascending: true });

  if (!hErr && hourly && hourly.length > 0) {
    const byHour = new Map<string, number>();
    for (const row of hourly) {
      const k = new Date(row.hour).toISOString().slice(0, 13);
      byHour.set(k, (byHour.get(k) || 0) + Number(row.up_bytes || 0) + Number(row.down_bytes || 0));
    }
    const points = [];
    for (let i = 23; i >= 0; i--) {
      const d = new Date(Date.now() - i * 3600_000);
      const k = d.toISOString().slice(0, 13);
      points.push({
        label: `${String(d.getHours()).padStart(2, "0")}:00`,
        bytes: byHour.get(k) || 0,
      });
    }
    return NextResponse.json({ mode: "hourly", points });
  }

  // Fallback to traffic_daily (last 14 days) so charts work before xray-worker update
  const since14d = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
  const { data: daily } = await sb
    .from("traffic_daily")
    .select("day, up, down")
    .eq("client_id", id)
    .gte("day", since14d)
    .order("day", { ascending: true });

  const byDay = new Map<string, number>();
  for (const row of daily || []) {
    byDay.set(row.day, Number(row.up || 0) + Number(row.down || 0));
  }
  const points = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    points.push({
      label: iso.slice(5).split("-").reverse().join("."),
      bytes: byDay.get(iso) || 0,
    });
  }
  return NextResponse.json({ mode: "daily", points });
}
