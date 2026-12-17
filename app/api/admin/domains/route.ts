import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdmin } from "@/lib/session";

const TWO_PART_TLDS = new Set([
  "co.uk", "org.uk", "ac.uk", "com.au", "com.br", "com.tr", "com.ua", "co.jp", "co.kr",
]);

function toRootDomain(host: string): string {
  const clean = host.trim().toLowerCase().replace(/\.$/, "");
  if (!clean || /^\d+\.\d+\.\d+\.\d+$/.test(clean) || clean.includes(":")) return clean;
  const parts = clean.split(".").filter(Boolean);
  if (parts.length <= 2) return clean;
  const last2 = parts.slice(-2).join(".");
  if (TWO_PART_TLDS.has(last2) && parts.length >= 3) {
    return parts.slice(-3).join(".");
  }
  return last2;
}

export async function GET(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const mode = req.nextUrl.searchParams.get("mode") || "events"; // "events" | "routes"
  const days = Math.min(30, Math.max(1, Number(req.nextUrl.searchParams.get("days") || 7)));
  const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const routeFilter = req.nextUrl.searchParams.get("route") || "all"; // "all" | "proxy" | "direct"

  const sb = supabaseAdmin();

  // Exact counts (zero row transfer, head=true) — avoids PostgREST 1000-row cap!
  const [proxyCnt, directCnt] = await Promise.all([
    sb.from("global_routes").select("domain", { count: "exact", head: true }).eq("route", "proxy"),
    sb.from("global_routes").select("domain", { count: "exact", head: true }).eq("route", "direct"),
  ]);

  const proxyRoutes = proxyCnt.count || 0;
  const directRoutes = directCnt.count || 0;
  const baseStats = {
    totalRoutes: proxyRoutes + directRoutes,
    proxyRoutes,
    directRoutes,
  };

  if (mode === "routes") {
    let query = sb
      .from("global_routes")
      .select("domain, route, updated_at", { count: "exact" })
      .order("updated_at", { ascending: false })
      .limit(150);

    if (routeFilter === "proxy" || routeFilter === "direct") {
      query = query.eq("route", routeFilter);
    }
    if (q) {
      query = query.ilike("domain", `%${q}%`);
    }

    const { data, count, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({
      routes: data || [],
      matchedRoutes: count || 0,
      stats: { ...baseStats, sampledEvents: 0 },
    });
  }

  // mode === "events": recent domain_events aggregated by eTLD+1
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const [evRes, clRes] = await Promise.all([
    sb
      .from("domain_events")
      .select("domain, client_id")
      .gte("occurred_at", since)
      .order("occurred_at", { ascending: false })
      .limit(3000),
    sb.from("clients").select("id, label, email"),
  ]);

  if (evRes.error) return NextResponse.json({ error: evRes.error.message }, { status: 500 });

  const clientName = new Map<string, string>();
  for (const c of clRes.data || []) {
    clientName.set(c.id, c.label || String(c.email || "").replace(/@ningbox\.local$/, ""));
  }

  type Agg = { root: string; hits: number; subs: Set<string>; clients: Set<string> };
  const agg = new Map<string, Agg>();
  for (const row of evRes.data || []) {
    const raw = String(row.domain || "").toLowerCase();
    if (!raw) continue;
    const root = toRootDomain(raw);
    if (q && !root.includes(q) && !raw.includes(q)) continue;
    let item = agg.get(root);
    if (!item) {
      item = { root, hits: 0, subs: new Set(), clients: new Set() };
      agg.set(root, item);
    }
    item.hits += 1;
    item.subs.add(raw);
    if (row.client_id) item.clients.add(row.client_id);
  }

  const topAgg = [...agg.values()].sort((a, b) => b.hits - a.hits).slice(0, 150);
  const rootList = topAgg.map((x) => x.root);
  const routeMap = new Map<string, string>();
  if (rootList.length) {
    const { data: gr } = await sb.from("global_routes").select("domain, route").in("domain", rootList);
    for (const r of gr || []) {
      routeMap.set(String(r.domain).toLowerCase(), String(r.route));
    }
  }

  const domains = topAgg.map((x) => ({
    root: x.root,
    hits: x.hits,
    subdomains: x.subs.size,
    clients: x.clients.size,
    clientList: [...x.clients].map((id) => ({ id, name: clientName.get(id) || id.slice(0, 8) })),
    route: routeMap.get(x.root) || "auto",
  }));

  return NextResponse.json({
    domains,
    stats: { ...baseStats, sampledEvents: (evRes.data || []).length },
  });
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const { domain, route } = await req.json();
  const clean = String(domain || "").trim().toLowerCase().replace(/\.$/, "");
  if (!clean || !clean.includes(".")) {
    return NextResponse.json({ error: "Некорректный домен" }, { status: 400 });
  }
  if (!["proxy", "direct", "auto"].includes(route)) {
    return NextResponse.json({ error: "route должен быть proxy, direct или auto" }, { status: 400 });
  }

  const sb = supabaseAdmin();
  if (route === "auto") {
    const { error } = await sb.from("global_routes").delete().eq("domain", clean);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, domain: clean, route: "auto" });
  }

  const { error } = await sb
    .from("global_routes")
    .upsert({ domain: clean, route, updated_at: new Date().toISOString() }, { onConflict: "domain" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, domain: clean, route });
}
