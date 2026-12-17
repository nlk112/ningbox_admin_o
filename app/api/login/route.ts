import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { TOTP, Secret } from "otpauth";
import { createSessionToken, COOKIE_NAME, SESSION_TTL_SECONDS } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 10 * 60_000;
const memAttempts = new Map<string, number[]>();

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

async function isRateLimited(ip: string): Promise<boolean> {
  const sinceIso = new Date(Date.now() - WINDOW_MS).toISOString();
  try {
    const sb = supabaseAdmin();
    const { count, error } = await sb
      .from("admin_login_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip", ip)
      .gte("attempted_at", sinceIso);
    if (!error && typeof count === "number") return count >= MAX_ATTEMPTS;
  } catch {
    // Fallback to in-memory map if migration not yet applied
  }
  const now = Date.now();
  const list = (memAttempts.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  memAttempts.set(ip, list);
  return list.length >= MAX_ATTEMPTS;
}

async function recordFailure(ip: string) {
  try {
    const sb = supabaseAdmin();
    await sb.from("admin_login_attempts").insert({ ip });
  } catch {
    // Ignore if table not created yet
  }
  const now = Date.now();
  const list = (memAttempts.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  memAttempts.set(ip, list);
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (await isRateLimited(ip)) {
    return NextResponse.json(
      { error: "Слишком много попыток входа. Подожди 10 минут." },
      { status: 429 }
    );
  }

  const { username, password, code } = await req.json().catch(() => ({}));
  const userOk = typeof username === "string" && username === process.env.ADMIN_USERNAME;
  const passwordOk = await bcrypt.compare(
    typeof password === "string" ? password : "",
    process.env.ADMIN_PASSWORD_HASH || ""
  );

  let totpOk = false;
  if (process.env.ADMIN_TOTP_SECRET) {
    const totp = new TOTP({
      issuer: "Ningbox Admin",
      label: process.env.ADMIN_USERNAME || "admin",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(process.env.ADMIN_TOTP_SECRET),
    });
    totpOk = totp.validate({ token: String(code || "").trim(), window: 1 }) !== null;
  }

  if (!userOk || !passwordOk || !totpOk) {
    await recordFailure(ip);
    return NextResponse.json({ error: "Неверные данные входа" }, { status: 401 });
  }

  const token = await createSessionToken(username);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return res;
}
