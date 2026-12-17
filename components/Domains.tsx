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

export default function Domains({ onOpenClient }: { onOpenClient?: (id: string) => void }) {
  const [rows, setRows] = useState<DomainRow[] | null>(null);
  const [stats, setStats] = useState<{ totalRoutes: number; proxyRoutes: number; directRoutes: number; sampledEvents: number } | null>(null);
  const [days, setDays] = useState(7);
  const [q, setQ] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [newRoute, setNewRoute] = useState<"proxy" | "direct">("proxy");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await api(`/api/admin/domains?days=${days}&q=${encodeURIComponent(q)}`);
      setRows(data.domains || []);
      setStats(data.stats || null);
    } catch (e: any) {
      toast(e.message);
      setRows([]);
    }
  }, [days, q]);

  useEffect(() => {
    const t = setTimeout(load, 180);
    return () => clearTimeout(t);
  }, [load]);

  async function setRoute(domain: string, route: "proxy" | "direct" | "auto") {
    setBusy(domain);
    try {
      await api("/api/admin/domains", "POST", { domain, route });
      setRows((prev) => (prev || []).map((r) => (r.root === domain ? { ...r, route } : r)));
      toast(`${domain} -> ${route}`);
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
      toast(`Добавлено: ${d} -> ${newRoute}`);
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
          <div className="t-label"><span>Всего в global_routes</span><span className="mono">правила</span></div>
          <div className="t-val">{stats?.totalRoutes ?? "..."}</div>
          <div className="t-meta"><span>Общие маршруты всех клиентов</span></div>
        </div>
        <div className="telemetry-cell">
          <div className="t-label"><span>Через VPN (proxy)</span><span className="mono">global</span></div>
          <div className="t-val t-ok">{stats?.proxyRoutes ?? "..."}</div>
          <div className="t-meta"><span>Принудительно в туннель</span></div>
        </div>
        <div className="telemetry-cell">
          <div className="t-label"><span>Напрямую (direct)</span><span className="mono">global</span></div>
          <div className="t-val">{stats?.directRoutes ?? "..."}</div>
          <div className="t-meta"><span>В обход VPN</span></div>
        </div>
        <div className="telemetry-cell">
          <div className="t-label"><span>Событий в выборке</span><span className="mono">{days}д</span></div>
          <div className="t-val">{stats?.sampledEvents ?? "..."}</div>
          <div className="t-meta"><span>Агрегация по eTLD+1</span></div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div className="row">
            <span className="panel-title">Топ доменов (eTLD+1)</span>
            <div className="seg">
              {[1, 7, 30].map((d) => (
                <button key={d} className={days === d ? "active" : ""} onClick={() => setDays(d)}>
                  {d}д
                </button>
              ))}
            </div>
          </div>
          <div className="row">
            <input
              className="input"
              placeholder="Фильтр домена..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ width: 180 }}
            />
            <form className="row" onSubmit={addManual}>
              <input
                className="input"
                placeholder="Добавить в global_routes..."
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
          <table>
            <thead>
              <tr>
                <th>Корневой домен</th>
                <th>Поддоменов</th>
                <th>Обращений</th>
                <th>Клиентов</th>
                <th>Маршрут в global_routes</th>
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
        </div>
      </div>
    </>
  );
}
