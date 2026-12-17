import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdmin } from "@/lib/session";

const ALLOWED = new Set(["mode", "is_active", "traffic_limit_bytes", "label", "log_domains", "traffic_reset_at", "billing_cycle_days"]);

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const body = await req.json();
  const patch = Object.fromEntries(Object.entries(body || {}).filter(([k]) => ALLOWED.has(k)));
  if (!Object.keys(patch).length) return NextResponse.json({ error: "Нечего менять" }, { status: 400 });
  const { error } = await supabaseAdmin().from("clients").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const { error } = await supabaseAdmin().from("clients").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
