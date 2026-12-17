"use client";

import { useEffect, useState } from "react";
import { Client, GB, daysLeft, fmtBytes, fmtDate, isUnlimited, nameOf, usage, via } from "@/lib/clients";
import { LimitBar, LineChart, api } from "./ui";

type MetricsData = {
  hasServerMetrics: boolean;
  serverLatest: any;
  serverSeries: { label: string; mbps: number; load: number; online: number }[];
  dailySeries: { label: string; bytes: number }[];
  topConsumers: { client_id: string; bytes7d: number; bytesToday: number }[];
};

export default function Overview({
  clients,
  open,
  goTab,
}: {
  clients: Client[];
  open: (c: Client) => void;
  goTab: (t: "clients" | "domains" | "server" | "receipts") => void;
}) {
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [range, setRange] = useState<"24h" | "7d">("7d");

  useEffect(() => {
    api<MetricsData>("/api/admin/metrics")
      .then((m) => {
        setMetrics(m);
        if (m.hasServerMetrics) setRange("24h");
      })
      .catch(() => {});
  }, []);

  const active = clients.filter((c) => c.is_active);
  const online = clients.filter((c) => c.online);
  const expiring = clients.filter((c) => c.is_active && daysLeft(c) >= 0 && daysLeft(c) <= 5);
  const expired = clients.filter((c) => daysLeft(c) < 0);
  const nearLimit = clients.filter((c) => !isUnlimited(c) && usage(c) >= 0.8);
  const totalUsed = clients.reduce((s, c) => s + c.used, 0);

  const clientById = new Map(clients.map((c) => [c.id, c]));
  const topUsers = (metrics?.topConsumers || [])
    .map((t) => ({ ...t, client: clientById.get(t.client_id) }))
    .filter((x) => !!x.client)
    .slice(0, 6);

  const chartPoints =
    range === "24h" && metrics?.hasServerMetrics
      ? metrics.serverSeries.map((p) => ({ label: p.label, value: p.mbps }))
      : (metrics?.dailySeries || []).map((p) => ({ label: p.label, value: p.bytes / GB }));

  const formatChart =
    range === "24h" && metrics?.hasServerMetrics
      ? (v: number) => `${v.toFixed(1)} Мбит/с`
      : (v: number) => `${v.toFixed(1)} ГБ`;

  return (
    <>
      <div className="telemetry-strip">
        <div className="telemetry-cell">
          <div className="t-label">
            <span>Активные / Онлайн</span>
            <span className="mono">сейчас</span>
          </div>
          <div className="t-val">
            {active.length} <span style={{ color: "var(--muted)", fontSize: 15 }}>/ {online.length}</span>
          </div>
          <div className="t-meta">
            <span>Всего в базе: {clients.length}</span>
          </div>
        </div>

        <div className="telemetry-cell">
          <div className="t-label">
            <span>Подписки</span>
            <span className="mono">&lt;= 5 дн</span>
          </div>
          <div className="t-val">
            <span className={expiring.length ? "t-warn" : ""}>{expiring.length}</span>
            <span style={{ color: "var(--muted)", fontSize: 15 }}> / {expired.length} проср.</span>
          </div>
          <div className="t-meta">
            <span>Лимит &gt;= 80%: {nearLimit.length}</span>
          </div>
        </div>

        <div className="telemetry-cell">
          <div className="t-label">
            <span>Суммарный трафик</span>
            <span className="mono">период</span>
          </div>
          <div className="t-val">{fmtBytes(totalUsed)}</div>
          <div className="t-meta">
            <span>
              За 7д:{" "}
              <span className="mono">
                {fmtBytes((metrics?.dailySeries || []).reduce((s, d) => s + d.bytes, 0))}
              </span>
            </span>
          </div>
        </div>

        <div className="telemetry-cell">
          <div className="t-label">
            <span>Hostkey VPS</span>
            <span className="mono">1 vCPU</span>
          </div>
          <div className="t-val">
            {metrics === null
              ? "..."
              : metrics.serverLatest
                ? `CPU ${Math.min(100, Math.round(Number(metrics.serverLatest.load1) * 100))}%`
                : "нет данных"}
          </div>
          <div className="t-meta">
            {metrics === null
              ? "Загрузка телеметрии..."
              : metrics.serverLatest
                ? `RAM ${metrics.serverLatest.ram_used_mb} / ${metrics.serverLatest.ram_total_mb} МБ`
                : "Ожидает данных воркера"}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-head">
            <div className="panel-title">
              {range === "24h" && metrics?.hasServerMetrics
                ? "Нагрузка канала Hostkey (24ч)"
                : "Суммарный трафик клиентов (7 дней)"}
            </div>
            <div className="seg">
              {metrics?.hasServerMetrics && (
                <button className={range === "24h" ? "active" : ""} onClick={() => setRange("24h")}>
                  24ч
                </button>
              )}
              <button className={range === "7d" ? "active" : ""} onClick={() => setRange("7d")}>
                7д
              </button>
            </div>
          </div>
          <div className="panel-body">
            <LineChart points={chartPoints} formatVal={formatChart} />
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <div className="panel-title">Требуют внимания</div>
            <button className="btn sm" onClick={() => goTab("clients")}>
              Все клиенты
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <tbody>
                {nearLimit.slice(0, 3).map((c) => (
                  <tr key={`lim-${c.id}`} className="clickable" onClick={() => open(c)}>
                    <td>
                      <span className="dot red" style={{ marginRight: 8 }} />
                      {nameOf(c)}: {Math.round(usage(c) * 100)}% лимита
                    </td>
                    <td style={{ textAlign: "right" }} className="mono muted">
                      {fmtBytes(c.used)}
                    </td>
                  </tr>
                ))}
                {expiring.slice(0, 3).map((c) => (
                  <tr key={`exp-${c.id}`} className="clickable" onClick={() => open(c)}>
                    <td>
                      <span className="dot amber" style={{ marginRight: 8 }} />
                      {nameOf(c)}: до {fmtDate(c.expires_at)}
                    </td>
                    <td style={{ textAlign: "right" }} className="mono t-warn">
                      {Math.max(0, Math.ceil(daysLeft(c)))}д
                    </td>
                  </tr>
                ))}
                {expired.slice(0, 2).map((c) => (
                  <tr key={`dead-${c.id}`} className="clickable" onClick={() => open(c)}>
                    <td>
                      <span className="dot red" style={{ marginRight: 8 }} />
                      {nameOf(c)}: просрочена
                    </td>
                    <td style={{ textAlign: "right" }} className="mono t-err">
                      {fmtDate(c.expires_at)}
                    </td>
                  </tr>
                ))}
                {!nearLimit.length && !expiring.length && !expired.length && (
                  <tr>
                    <td colSpan={2} className="muted" style={{ textAlign: "center", padding: 24 }}>
                      Срочных проблем нет
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div className="panel-title">Топ потребителей трафика за 7 дней</div>
          <button className="btn sm" onClick={() => goTab("server")}>
            Нагрузка VPS
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Клиент</th>
                <th>Подключение</th>
                <th>Сегодня</th>
                <th>За 7 дней</th>
                <th>Лимит периода</th>
                <th>Сброс цикла</th>
              </tr>
            </thead>
            <tbody>
              {topUsers.length ? (
                topUsers.map(({ client: c, bytes7d, bytesToday }) => (
                  <tr key={c!.id} className="clickable" onClick={() => open(c!)}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{nameOf(c!)}</div>
                      <div className="mono muted" style={{ fontSize: 11 }}>
                        {c!.username || c!.email}
                      </div>
                    </td>
                    <td>
                      {c!.online ? (
                        <span className="tag green">
                          <span className="dot on" /> {via(c!) || "online"}
                        </span>
                      ) : (
                        <span className="muted">{via(c!) || "офлайн"}</span>
                      )}
                    </td>
                    <td className="mono">{fmtBytes(bytesToday)}</td>
                    <td className="mono">{fmtBytes(bytes7d)}</td>
                    <td>
                      <div className="mono" style={{ fontSize: 11 }}>
                        {isUnlimited(c!) ? `${fmtBytes(c!.used)} / ∞` : `${fmtBytes(c!.used)} / ${fmtBytes(c!.traffic_limit_bytes!)}`}
                      </div>
                      {!isUnlimited(c!) && <LimitBar c={c!} thin />}
                    </td>
                    <td className="mono soft">{c!.traffic_reset_at ? fmtDate(c!.traffic_reset_at) : "не задан"}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    Нет записей в traffic_daily за последние 7 дней
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
