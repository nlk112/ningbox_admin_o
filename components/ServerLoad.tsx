"use client";

import { useEffect, useState } from "react";
import { Client, GB, fmtBytes, nameOf } from "@/lib/clients";
import { LineChart, api, toast } from "./ui";

export default function ServerLoad({ clients, open }: { clients: Client[]; open: (c: Client) => void }) {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    api("/api/admin/metrics").then(setData).catch((e) => toast(e.message));
  }, []);

  const latest = data?.serverLatest;
  const services: Record<string, string> = latest?.services_json || {};
  const svcList = Object.entries(services);
  const clientById = new Map(clients.map((c) => [c.id, c]));

  return (
    <>
      <div className="telemetry-strip">
        <div className="telemetry-cell">
          <div className="t-label"><span>Нагрузка CPU (1 vCPU)</span><span className="mono">1м / 5м</span></div>
          <div className="t-val">
            {latest ? `${Math.min(100, Math.round(Number(latest.load1) * 100))}%` : "..."}
          </div>
          <div className="t-meta">
            {latest ? `load ${Number(latest.load1).toFixed(2)} / ${Number(latest.load5).toFixed(2)}` : "Загрузка..."}
          </div>
        </div>
        <div className="telemetry-cell">
          <div className="t-label"><span>Память RAM</span><span className="mono">Hostkey FI</span></div>
          <div className="t-val">{latest ? `${latest.ram_used_mb} МБ` : "..."}</div>
          <div className="t-meta">{latest ? `из ${latest.ram_total_mb} МБ` : "Загрузка..."}</div>
        </div>
        <div className="telemetry-cell">
          <div className="t-label"><span>Диск /</span><span className="mono">NVMe</span></div>
          <div className="t-val">{latest ? `${latest.disk_pct}%` : "..."}</div>
          <div className="t-meta"><span>36 ГБ</span></div>
        </div>
        <div className="telemetry-cell">
          <div className="t-label"><span>Канал (RX+TX)</span><span className="mono">сейчас</span></div>
          <div className="t-val">
            {latest ? `${(((Number(latest.rx_bps) + Number(latest.tx_bps)) / 1_000_000)).toFixed(1)} Мбит/с` : "..."}
          </div>
          <div className="t-meta"><span>Онлайн: {clients.filter((c) => c.online).length}</span></div>
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-head">
            <div className="panel-title">
              {data?.hasServerMetrics ? "Почасовая нагрузка Hostkey (24ч, Мбит/с)" : "Общий трафик по дням (7д, ГБ)"}
            </div>
            <span className="mono muted" style={{ fontSize: 11 }}>
              {data?.hasServerMetrics ? "server_metrics" : "traffic_daily"}
            </span>
          </div>
          <div className="panel-body">
            <LineChart
              points={
                data?.hasServerMetrics
                  ? (data.serverSeries || []).map((p: any) => ({ label: p.label, value: p.mbps }))
                  : (data?.dailySeries || []).map((p: any) => ({ label: p.label, value: p.bytes / GB }))
              }
              formatVal={
                data?.hasServerMetrics ? (v) => `${v.toFixed(1)} Мбит/с` : (v) => `${v.toFixed(1)} ГБ`
              }
            />
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <div className="panel-title">Службы systemd (Hostkey)</div>
            <span className="tag">{svcList.length ? `${svcList.length} служб` : "ждёт воркер"}</span>
          </div>
          <div className="panel-body">
            {svcList.length ? (
              <div className="svc-grid">
                {svcList.map(([name, st]) => (
                  <div key={name} className="svc-item">
                    <span>
                      <span className={`dot ${st === "active" ? "green" : "red"}`} style={{ marginRight: 6 }} />
                      {name}
                    </span>
                    <span className="muted">{st}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty" style={{ padding: "28px 12px" }}>
                Статусы служб и график Мбит/с появятся автоматически, как только накатим SQL-миграцию и обновим xray-worker на сервере.
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div className="panel-title">Нагрузка по клиентам (7 дней)</div>
          <span className="mono muted" style={{ fontSize: 11 }}>traffic_daily</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Клиент</th>
                <th>Сегодня</th>
                <th>За 7 дней</th>
                <th>Всего в текущем цикле</th>
              </tr>
            </thead>
            <tbody>
              {(data?.topConsumers || []).map((row: any) => {
                const c = clientById.get(row.client_id);
                if (!c) return null;
                return (
                  <tr key={c.id} className="clickable" onClick={() => open(c)}>
                    <td style={{ fontWeight: 500 }}>{nameOf(c)}</td>
                    <td className="mono">{fmtBytes(row.bytesToday)}</td>
                    <td className="mono">{fmtBytes(row.bytes7d)}</td>
                    <td className="mono soft">{fmtBytes(c.used)}</td>
                  </tr>
                );
              })}
              {!(data?.topConsumers || []).length && (
                <tr><td colSpan={4} className="empty">Пока нет данных за последние 7 дней</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
