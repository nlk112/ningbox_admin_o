import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomUUID, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { UNLIMITED, phoneDigits } from "@/lib/clients";
import { COLS, COLS_BASE, shape } from "@/lib/shape";
import { cryptClient } from "@/lib/crypt";
import { requireAdmin } from "@/lib/session";

export async function GET(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const sb = supabaseAdmin();
  let { data, error } = await sb.from("clients").select(COLS).order("created_at", { ascending: false });
  if (error && error.message.includes("traffic_reset_at")) {
    const fallback = await sb.from("clients").select(COLS_BASE).order("created_at", { ascending: false });
    data = fallback.data as any;
    error = fallback.error;
  }
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ clients: (data || []).map(shape) });
}

const password = () => randomBytes(6).toString("base64url");

export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const { phone, label, limit_gb, months } = await req.json();
  const digits = phoneDigits(phone);
  if (digits.length < 10) return NextResponse.json({ error: "Проверь номер телефона" }, { status: 400 });

  const sb = supabaseAdmin();
  const { data: sample } = await sb.from("clients").select("phone").not("phone", "is", null).limit(1);
  const plus = sample?.[0]?.phone?.startsWith("+");

  const { data: dup } = await sb
    .from("clients")
    .select("id")
    .or(`phone.eq.${digits},phone.eq.+${digits},username.eq.${digits}`)
    .limit(1);
  if (dup?.length) return NextResponse.json({ error: "Клиент с таким номером уже есть" }, { status: 400 });

  const now = new Date();
  const expires = months ? new Date(new Date(now).setMonth(now.getMonth() + Number(months))).toISOString() : null;
  const resetAt = new Date(now.getTime() + 30 * 86_400_000).toISOString();
  const pass = password();

  const rowBase = {
    email: `${digits}@ningbox.local`,
    username: digits,
    phone: plus ? "+" + digits : digits,
    label: (label || "").trim() || null,
    password_hash: await bcrypt.hash(pass, 10),
    xray_uuid: randomUUID(),
    is_active: true,
    mode: "race",
    traffic_limit_bytes: limit_gb ? Math.round(Number(limit_gb) * 1024 ** 3) : UNLIMITED,
    expires_at: expires,
  };

  let { data, error } = await sb
    .from("clients")
    .insert({ ...rowBase, traffic_reset_at: resetAt, billing_cycle_days: 30 })
    .select(COLS)
    .single();

  if (error && error.message.includes("traffic_reset_at")) {
    const fb = await sb.from("clients").insert(rowBase).select(COLS_BASE).single();
    data = fb.data as any;
    error = fb.error;
  }
  if (error || !data) return NextResponse.json({ error: error?.message || "Ошибка создания" }, { status: 400 });

  if (!data.sub_token) {
    data.sub_token = randomBytes(16).toString("hex");
    await sb.from("clients").update({ sub_token: data.sub_token }).eq("id", data.id);
  }
  try {
    data.sub_crypt = await cryptClient(data.id, data.sub_token);
  } catch (e) {
    console.error("crypt", e);
  }
  return NextResponse.json({ client: shape(data), password: pass });
}
