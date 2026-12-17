import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdmin } from "@/lib/session";

type Unit = "hours" | "days" | "months";

function addDuration(base: Date, amount: number, unit: Unit): Date {
  const d = new Date(base);
  if (unit === "hours") d.setHours(d.getHours() + amount);
  else if (unit === "days") d.setDate(d.getDate() + amount);
  else if (unit === "months") d.setMonth(d.getMonth() + amount);
  return d;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const { id } = await params;
  const body = await req.json();
  const sb = supabaseAdmin();
  const resetTraffic = body.reset_traffic === true;

  const now = new Date();
  const nextReset = new Date(now.getTime() + 30 * 86_400_000).toISOString();

  const applyUpdate = async (payload: Record<string, any>) => {
    let { error } = await sb.from("clients").update(payload).eq("id", id);
    if (error && (error.message.includes("traffic_reset_at") || error.message.includes("disabled_by_limit"))) {
      const { traffic_reset_at: _a, disabled_by_limit: _b, ...safe } = payload;
      const fb = await sb.from("clients").update(safe).eq("id", id);
      error = fb.error;
    }
    return error;
  };

  if (body.reset_only === true) {
    const err = await applyUpdate({
      total_uplink_bytes: 0,
      total_downlink_bytes: 0,
      traffic_reset_at: nextReset,
      disabled_by_limit: false,
      is_active: true,
    });
    if (err) return NextResponse.json({ error: err.message }, { status: 500 });
    return NextResponse.json({ ok: true, traffic_reset_at: nextReset });
  }

  if (body.unlimited === true) {
    const err = await applyUpdate({
      expires_at: null,
      is_active: true,
      ...(resetTraffic
        ? { total_uplink_bytes: 0, total_downlink_bytes: 0, traffic_reset_at: nextReset, disabled_by_limit: false }
        : {}),
    });
    if (err) return NextResponse.json({ error: err.message }, { status: 500 });
    return NextResponse.json({ ok: true, expires_at: null });
  }

  const amount = Number(body.amount);
  const unit = body.unit as Unit;
  if (!amount || amount <= 0 || !["hours", "days", "months"].includes(unit)) {
    return NextResponse.json({ error: "amount и unit (hours/days/months) обязательны" }, { status: 400 });
  }

  const { data: current, error: fetchErr } = await sb.from("clients").select("expires_at").eq("id", id).single();
  if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });

  const currentExpiry = current?.expires_at ? new Date(current.expires_at) : null;
  const base = currentExpiry && currentExpiry > now ? currentExpiry : now;
  const newExpiry = addDuration(base, amount, unit);

  const err = await applyUpdate({
    expires_at: newExpiry.toISOString(),
    is_active: true,
    ...(resetTraffic
      ? { total_uplink_bytes: 0, total_downlink_bytes: 0, traffic_reset_at: nextReset, disabled_by_limit: false }
      : {}),
  });
  if (err) return NextResponse.json({ error: err.message }, { status: 500 });

  return NextResponse.json({ ok: true, expires_at: newExpiry.toISOString() });
}
