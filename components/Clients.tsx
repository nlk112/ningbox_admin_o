"use client";

import { useMemo, useState } from "react";
import { Client, ago, daysLeft, fmtBytes, fmtDate, fmtPhone, isUnlimited, nameOf, usage, via, waRemindUrl } from "@/lib/clients";
import { LimitBar, api, toast } from "./ui";

type Filter = "all" | "online" | "expiring" | "limit" | "expired" | "disabled";

export default function Clients({
  clients,
  open,
  reload,
}: {
  clients: Client[];
  open: (c: Client) => void;
  reload: () => Promise<void>;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState("");

  const counts = useMemo(
    () => ({
      all: clients.length,
      online: clients.filter((c) => c.online).length,
      expiring: clients.filter((c) => c.is_active && daysLeft(c) >= 0 && daysLeft(c) <= 5).length,
      limit: clients.filter((c) => !isUnlimited(c) && usage(c) >= 0.8).length,
      expired: clients.filter((c) => daysLeft(c) < 0).length,
      disabled: clients.filter((c) => !c.is_active).length,
    }),
    [clients]
  );

  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return clients.filter((c) => {
      if (ql) {
        const hay = `${nameOf(c)} ${c.username || ""} ${c.phone || ""} ${c.email}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      if (filter === "online") return c.online;
      if (filter === "expiring") return c.is_active && daysLeft(c) >= 0 && daysLeft(c) <= 5;
      if (filter === "limit") return !isUnlimited(c) && usage(c) >= 0.8;
      if (filter === "expired") return daysLeft(c) < 0;
      if (filter === "disabled") return !c.is_active;
      return true;
    });
  }, [clients, filter, q]);

  async function quickExtend(e: React.MouseEvent, c: Client) {
    e.stopPropagation();
    setBusyId(c.id);
    try {
      await api(`/api/admin/clients/${c.id}/subscription`, "POST", {
        amount: 1,
        unit: "months",
        reset_traffic: true,
      });
      await reload();
      toast(`${nameOf(c)}: +1 мес и сброс трафика`);
    } catch (err: any) {
      toast(err.message);
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <div className="filter-tabs">
          {(
            [
              ["all", "Все"],
              ["online", "Онлайн"],
              ["expiring", "Истекают <= 5д"],
              ["limit", "Трафик >= 80%"],
              ["expired", "Просрочены"],
              ["disabled", "Выключены"],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <button key={id} className={`ftab${filter === id ? " active" : ""}`} onClick={() => setFilter(id)}>
              {label} <span className="cnt">{counts[id]}</span>
            </button>
          ))}
        </div>
        <input
          className="input"
          placeholder="Поиск по имени, телефону..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ width: 220 }}
        />
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Клиент</th>
              <th>Статус</th>
              <th>Подписка до</th>
              <th>Трафик периода</th>
              <th>Сброс цикла</th>
              <th>Домены</th>
              <th style={{ textAlign: "right" }}>Действия</th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => {
              const d = daysLeft(c);
              const expClass = d < 0 ? "t-err" : d <= 5 ? "t-warn" : "soft";
              const waUrl = waRemindUrl(c);
              return (
                <tr key={c.id} className="clickable" onClick={() => open(c)}>
                  <td>
                    <div style={{ fontWeight: 500 }}>{nameOf(c)}</div>
                    <div className="mono muted" style={{ fontSize: 11 }}>
                      {fmtPhone(c.phone) || c.username || c.email}
                    </div>
                  </td>
                  <td>
                    {!c.is_active ? (
                      <span className="tag red">выкл</span>
                    ) : c.online ? (
                      <span className="tag green">
                        <span className="dot on" /> {via(c) || "online"}
                      </span>
                    ) : (
                      <span className="muted" style={{ fontSize: 11 }}>
                        {ago(c.last_seen_at)}
                      </span>
                    )}
                  </td>
                  <td className={`mono ${expClass}`}>
                    {fmtDate(c.expires_at, true)}
                  </td>
                  <td>
                    <div className="mono" style={{ fontSize: 11 }}>
                      {isUnlimited(c)
                        ? `${fmtBytes(c.used)} / ∞`
                        : `${fmtBytes(c.used)} / ${fmtBytes(c.traffic_limit_bytes!)}`}
                    </div>
                    {!isUnlimited(c) && <LimitBar c={c} thin />}
                  </td>
                  <td className="mono soft">
                    {c.traffic_reset_at ? fmtDate(c.traffic_reset_at) : "не задан"}
                  </td>
                  <td>
                    <span className={`tag${c.log_domains ? " blue" : ""}`}>
                      {c.log_domains ? "log on" : "off"}
                    </span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()} style={{ textAlign: "right" }}>
                    <div className="row" style={{ justifyContent: "flex-end" }}>
                      <button
                        className="btn sm"
                        disabled={busyId === c.id}
                        onClick={(e) => quickExtend(e, c)}
                        title="Продлить на 1 месяц и сбросить трафик"
                      >
                        +1м
                      </button>
                      {waUrl && (
                        <a
                          className="btn sm"
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="Напомнить в WhatsApp"
                        >
                          WA
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!list.length && (
              <tr>
                <td colSpan={7} className="empty">
                  По фильтру никого не найдено
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
