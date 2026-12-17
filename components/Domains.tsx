"use client";

import { useCallback, useEffect, useState } from "react";
import { api, toast } from "./ui";

type DomainRow = {
  root: string;
  hits: number;
  subdomains: number;
  clients: number;
  clientList?: { id: string; name: string }[];
  route: "proxy" | "direct" | "auto";
};

type GlobalRouteItem = {
  domain: string;
  route: "proxy" | "direct";
  updated_at: string | null;
};

export default function Domains({ onOpenClient }: { onOpenClient?: (id: string) => void }) {
  const [subTab, setSubTab] = useState<"routes" | "events">("routes");
  const [rows, setRows] = useState<DomainRow[] | null>(null);
  const [routes, setRoutes] = useState<GlobalRouteItem[] | null>(null);
  const [matchedRoutes, setMatchedRoutes] = useState(0);
  const [routeFilter, setRouteFilter] = useState<"all" | "proxy" | "direct">("all");
  const [stats, setStats] = useState<{ totalRoutes: number; proxyRoutes: number; directRoutes: number; sampledEvents: number } | null>(null);
  const [days, setDays] = useState(7);
  const [q, setQ] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [newRoute, setNewRoute] = useState<"proxy" | "direct">("proxy");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const qs =
        subTab === "routes"
          ? `mode=routes&route=${routeFilter}&q=${encodeURIComponent(q)}`
          : `mode=events&days=${days}&q=${encodeURIComponent(q)}`;
      const data = await api(`/api/admin/domains?${qs}`);
      setStats(data.stats || null);
      if (subTab === "routes") {
        setRoutes(data.routes || []);
        setMatchedRoutes(data.matchedRoutes || 0);
      } else {
        setRows(data.domains || []);
      }
    } catch (e: any) {
      toast(e.message);
      setRows([]);
      setRoutes([]);
    }
  }, [subTab, days, q, routeFilter]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  async function setRoute(domain: string, route: "proxy" | "direct" | "auto") {
    setBusy(domain);
    try {
      await api("/api/admin/domains", "POST", { domain, route });
      if (subTab === "events") {
        setRows((prev) => (prev || []).map((r) => (r.root === domain ? { ...r, route } : r)));
      } else {
        if (route === "auto") {
          setRoutes((prev) => (prev || []).filter((r) => r.domain !== domain));
        } else {
          setRoutes((prev) => (prev || []).map((r) => (r.domain === domain ? { ...r, route } : r)));
        }
      }
      toast(route === "auto" ? `${domain} удалён из global_routes` : `${domain} -> ${route}`);
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy("");
    }
  }

  async function addManual(e: React.FormEvent) {
    e.preventDefault();
    const d = newDomain.trim().toLowerCase();
    if (!d) return;
    setBusy(d);
    try {
      await api("/api/admin/domains", "POST", { domain: d, route: newRoute });
      setNewDomain("");
      toast(`Добавлено для Ningbox: ${d} -> ${newRoute}`);
      await load();
    } catch (err: any) {
      toast(err.message);
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <div className="telemetry-strip">
        <div className="telemetry-cell">
          <div className="t-label"><span>Всего в global_routes</span><span className="mono">только Ningbox</span></div>
          <div className="t-val">{stats?.totalRoutes ?? "..."}</div>
          <div className="t-meta"><span>Happ использует правила подписки</span></div>
        </div>
        <div className="telemetry-cell">
          <div className="t-label"><span>Через VPN (proxy)</span><span className="mono">Ningbox</span></div>
          <div className="t-val t-ok">{stats?.proxyRoutes ?? "..."}</div>
          <div className="t-meta"><span>Принудительно в туннель</span></div>
        </div>
        <div className="telemetry-cell">
          <div className="t-label"><span>Напрямую (direct)</span><span className="mono">Ningbox</span></div>
          <div className="t-val">{stats?.directRoutes ?? "..."}</div>
          <div className="t-meta"><span>В обход VPN</span></div>
        </div>
        <div className="telemetry-cell">
          <div className="t-label"><span>Режим просмотра</span><span className="mono">global / логи</span></div>
          <div className="t-val" style={{ fontSize: 18 }}>
            <div className="seg">
              <button className={subTab === "routes" ? "active" : ""} onClick={() => setSubTab("routes")}>
                Правила ({stats?.totalRoutes ?? "..."})
              </button>
              <button className={subTab === "events" ? "active" : ""} onClick={() => setSubTab("events")}>
                Логи посещений
              </button>
            </div>
          </div>
          <div className="t-meta"><span>Правила действуют только в Ningbox</span></div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div className="row">
            <span className="panel-title">
              {subTab === "routes" ? "Правила global_routes (только Ningbox)" : "Посещённые домены (eTLD+1)"}
            </span>
            {subTab === "routes" ? (
              <div className="seg">
                {(
                  [
                    ["all", "Все"],
                    ["proxy", "Proxy"],
                    ["direct", "Direct"],
                  ] as const
                ).map(([v, lbl]) => (
                  <button key={v} className={routeFilter === v ? "active" : ""} onClick={() => setRouteFilter(v)}>
                    {lbl}
                  </button>
                ))}
              </div>
            ) : (
              <div className="seg">
                {[1, 7, 30].map((d) => (
                  <button key={d} className={days === d ? "active" : ""} onClick={() => setDays(d)}>
                    {d}д
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="row">
            <input
              className="input"
              placeholder="Поиск домена..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ width: 200 }}
            />
            <form className="row" onSubmit={addManual}>
              <input
                className="input"
                placeholder="Добавить домен..."
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value)}
                style={{ width: 190 }}
              />
              <select className="input" value={newRoute} onChange={(e) => setNewRoute(e.target.value as any)}>
                <option value="proxy">proxy</option>
                <option value="direct">direct</option>
              </select>
              <button className="btn primary sm" type="submit" disabled={!newDomain.trim() || !!busy}>
                Задать
              </button>
            </form>
          </div>
        </div>

        <div className="table-wrap">
          {subTab === "routes" ? (
            <table>
              <thead>
                <tr>
                  <th>Домен (только Ningbox)</th>
                  <th>Обновлено</th>
                  <th>Маршрут</th>
                </tr>
              </thead>
              <tbody>
                {routes === null ? (
                  <tr><td colSpan={3} className="empty">Загрузка...</td></tr>
                ) : routes.length === 0 ? (
                  <tr><td colSpan={3} className="empty">Ничего не найдено</td></tr>
                ) : (
                  routes.map((r) => (
                    <tr key={r.domain}>
                      <td className="mono" style={{ fontWeight: 500 }}>{r.domain}</td>
                      <td className="mono muted">
                        {r.updated_at
                          ? new Date(r.updated_at).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit" })
                          : "-"}
                      </td>
                      <td>
                        <div className="row">
                          <div className="seg">
                            <button
                              className={r.route === "proxy" ? "active" : ""}
                              disabled={busy === r.domain}
                              onClick={() => setRoute(r.domain, "proxy")}
                            >
                              Proxy
                            </button>
                            <button
                              className={r.route === "direct" ? "active" : ""}
                              disabled={busy === r.domain}
                              onClick={() => setRoute(r.domain, "direct")}
                            >
                              Direct
                            </button>
                          </div>
                          <button
                            className="btn danger sm"
                            disabled={busy === r.domain}
                            onClick={() => setRoute(r.domain, "auto")}
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Корневой домен</th>
                  <th>Поддоменов</th>
                  <th>Обращений</th>
                  <th>Клиенты</th>
                  <th>Маршрут (только Ningbox)</th>
                </tr>
              </thead>
              <tbody>
                {rows === null ? (
                  <tr><td colSpan={5} className="empty">Загрузка...</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={5} className="empty">Нет событий в domain_events за выбранный период</td></tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.root}>
                      <td className="mono" style={{ fontWeight: 500 }}>{r.root}</td>
                      <td className="mono muted">{r.subdomains}</td>
                      <td className="mono">{r.hits.toLocaleString("ru-RU")}</td>
                      <td>
                        <div className="row">
                          {(r.clientList || []).slice(0, 4).map((cl) => (
                            <button
                              key={cl.id}
                              type="button"
                              className="tag"
                              style={{ cursor: "pointer" }}
                              onClick={() => onOpenClient?.(cl.id)}
                            >
                              {cl.name}
                            </button>
                          ))}
                          {(r.clientList?.length || 0) > 4 && (
                            <span className="muted mono">+{(r.clientList?.length || 0) - 4}</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="seg">
                          {(["proxy", "direct", "auto"] as const).map((rt) => (
                            <button
                              key={rt}
                              className={r.route === rt ? "active" : ""}
                              disabled={busy === r.root}
                              onClick={() => setRoute(r.root, rt)}
                            >
                              {rt === "proxy" ? "Proxy" : rt === "direct" ? "Direct" : "Auto"}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
        {subTab === "routes" && matchedRoutes > 150 && (
          <div className="panel-body hint" style={{ borderTop: "1px solid var(--border)" }}>
            Показаны последние 150 из {matchedRoutes} правил. Используй поиск сверху, чтобы быстро найти нужный домен.
          </div>
        )}
      </div>
    </>
  );
}
