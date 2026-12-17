"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Client,
  GB,
  UNLIMITED,
  ago,
  daysLeft,
  fmtBytes,
  fmtDate,
  fmtPhone,
  happLink,
  isUnlimited,
  nameOf,
  usage,
  via,
  waRemindUrl,
} from "@/lib/clients";
import { Icon, LimitBar, LineChart, Qr, api, copy, toast, useEsc } from "./ui";

export default function ClientDrawer({
  c,
  onClose,
  reload,
}: {
  c: Client;
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const [tab, setTab] = useState<"manage" | "logs">("manage");
  useEsc(onClose);
  const pct = usage(c);
  const waUrl = waRemindUrl(c);

  return (
    <div className="backdrop" onClick={onClose}>
      <aside className="drawer" aria-label="Карточка клиента" onClick={(e) => e.stopPropagation()}>
        <header>
          <span className="avatar">{nameOf(c)[0]?.toUpperCase()}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Name c={c} reload={reload} />
            <div className="mono muted" style={{ fontSize: 13, marginTop: 3 }}>
              {fmtPhone(c.phone) || c.email} · создан {fmtDate(c.created_at)}
            </div>
            <div className="row" style={{ marginTop: 6 }}>
              <span className={`tag${c.online ? " green" : !c.is_active ? " red" : ""}`}>
                <span className={`dot${c.online ? " on" : ""}`} />
                {ago(c.last_seen_at)}
                {via(c) ? ` · ${via(c)}` : ""}
              </span>
              {!c.is_active && <span className="tag red">выключен</span>}
              {waUrl && (
                <a className="btn sm" href={waUrl} target="_blank" rel="noreferrer">
                  Написать в WA
                </a>
              )}
            </div>
          </div>
          <button className="icon-btn" aria-label="Закрыть" onClick={onClose}>
            <Icon name="x" size={14} />
          </button>
        </header>

        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "manage"} onClick={() => setTab("manage")}>
            Управление
          </button>
          <button role="tab" aria-selected={tab === "logs"} onClick={() => setTab("logs")}>
            Логи доменов · 2 дня
          </button>
        </div>

        <div className="body">
          {tab === "logs" ? (
            <>
              <LogSwitch c={c} reload={reload} />
              <Logs id={c.id} />
            </>
          ) : (
            <>
              {c.sub_url ? (
                <LinkBlock c={c} reload={reload} />
              ) : (
                <div className="note err">У клиента нет sub_token, ссылку Happ не собрать.</div>
              )}

              <ClientChart id={c.id} />
              <Traffic c={c} pct={pct} reload={reload} />
              <Expiry c={c} reload={reload} />
              <Account c={c} reload={reload} />
              <Danger c={c} reload={reload} onClose={onClose} />
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

function useAction(reload: () => Promise<void>) {
  const [busy, setBusy] = useState("");
  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      await reload();
      if (ok) toast(ok);
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy("");
    }
  };
  return { busy, run };
}

function LinkBlock({ c, reload }: { c: Client; reload: () => Promise<void> }) {
  const { busy, run } = useAction(reload);
  const link = happLink(c)!;
  return (
    <section className="section" style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
      <Qr text={link} />
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 7 }}>
        <div className="between">
          <span style={{ fontSize: 14, fontWeight: 500 }}>
            {c.sub_crypt ? "Криптоссылка Happ" : "Ссылка для Happ"}
          </span>
          <span className="tag">{c.sub_crypt ? "crypt3" : "plain"}</span>
        </div>
        <code className="code" style={{ maxHeight: 62, overflow: "hidden" }}>
          {link}
        </code>
        <div className="row">
          <button className="btn primary sm" onClick={() => copy(link, "Ссылка Happ скопирована")}>
            Копировать
          </button>
          {c.sub_crypt ? (
            <button className="btn sm" onClick={() => copy(c.sub_url!, "Обычная ссылка скопирована")}>
              Обычная
            </button>
          ) : (
            <button
              className="btn sm"
              disabled={!!busy}
              onClick={() => run("crypt", () => api(`/api/admin/clients/${c.id}/crypt`, "POST"), "Криптоссылка готова")}
            >
              Зашифровать
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function ClientChart({ id }: { id: string }) {
  const [chart, setChart] = useState<{ mode: string; points: { label: string; bytes: number }[] } | null>(null);
  useEffect(() => {
    api(`/api/admin/clients/${id}/hourly`).then(setChart).catch(() => {});
  }, [id]);

  if (!chart) return null;
  const maxBytes = Math.max(...chart.points.map((p) => p.bytes), 0);
  const useMB = maxBytes < GB;
  return (
    <section className="section">
      <div className="between">
        <span style={{ fontSize: 14, fontWeight: 500 }}>
          {chart.mode === "hourly" ? "Нагрузка клиента за 24ч" : "Трафик клиента за 14 дней"}
        </span>
        <span className="mono muted" style={{ fontSize: 12 }}>
          {chart.mode === "hourly" ? "traffic_hourly" : "traffic_daily"}
        </span>
      </div>
      <LineChart
        height={160}
        points={chart.points.map((p) => ({
          label: p.label,
          value: useMB ? p.bytes / (1024 ** 2) : p.bytes / GB,
        }))}
        formatVal={(v) => (useMB ? `${Math.round(v)} МБ` : `${v.toFixed(1)} ГБ`)}
      />
    </section>
  );
}

function Name({ c, reload }: { c: Client; reload: () => Promise<void> }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(c.label || "");
  const { run } = useAction(reload);
  if (!edit) {
    return (
      <h2
        style={{ fontSize: 20, fontWeight: 600, cursor: "text" }}
        title="Нажми, чтобы переименовать"
        onClick={() => {
          setV(c.label || nameOf(c));
          setEdit(true);
        }}
      >
        {nameOf(c)}
      </h2>
    );
  }
  const save = () => {
    setEdit(false);
    if (v.trim() !== (c.label || "")) {
      run("name", () => api(`/api/admin/clients/${c.id}`, "PATCH", { label: v.trim() || null }), "Имя сохранено");
    }
  };
  return (
    <input
      className="input sm"
      autoFocus
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") save();
        if (e.key === "Escape") {
          e.stopPropagation();
          setEdit(false);
        }
      }}
      style={{ fontSize: 14, fontWeight: 600, width: "100%" }}
    />
  );
}

function Traffic({ c, pct, reload }: { c: Client; pct: number; reload: () => Promise<void> }) {
  const unl = isUnlimited(c);
  const [gb, setGb] = useState(unl ? "" : String(+((c.traffic_limit_bytes || 0) / GB).toFixed(1)));
  const { busy, run } = useAction(reload);
  useEffect(() => setGb(unl ? "" : String(+((c.traffic_limit_bytes || 0) / GB).toFixed(1))), [c.traffic_limit_bytes, unl]);
  const setLimit = (bytes: number) =>
    run("lim", () => api(`/api/admin/clients/${c.id}`, "PATCH", { traffic_limit_bytes: bytes }), "Лимит сохранён");

  return (
    <section className="section">
      <div className="between">
        <span style={{ fontSize: 14, fontWeight: 500 }}>Трафик и цикл сброса</span>
        <span className={`mono ${pct >= 1 ? "t-err" : pct >= 0.8 ? "t-warn" : "soft"}`} style={{ fontSize: 13 }}>
          {unl ? `${fmtBytes(c.used)} · без лимита` : `${fmtBytes(c.used)} / ${fmtBytes(c.traffic_limit_bytes!)} (${Math.round(pct * 100)}%)`}
        </span>
      </div>
      <LimitBar c={c} />
      <div className="between muted mono" style={{ fontSize: 13 }}>
        <span>↓ {fmtBytes(c.down)} · ↑ {fmtBytes(c.up)}</span>
        <span>сброс: {c.traffic_reset_at ? fmtDate(c.traffic_reset_at) : "не задан"}</span>
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const n = parseFloat(gb.replace(",", "."));
          if (n > 0) setLimit(Math.round(n * GB));
        }}
      >
        <input
          className="input sm"
          style={{ width: 82 }}
          inputMode="decimal"
          placeholder="Лимит ГБ"
          value={gb}
          onChange={(e) => setGb(e.target.value)}
        />
        <button className="btn sm" type="submit" disabled={!!busy || !gb}>
          Сохранить
        </button>
        <button className="btn sm" type="button" disabled={!!busy || unl} onClick={() => setLimit(UNLIMITED)}>
          ∞
        </button>
        {!unl && (
          <button
            className="btn sm"
            type="button"
            disabled={!!busy}
            onClick={() => run("top", () => api(`/api/admin/clients/${c.id}/topup`, "POST", { gb: 10 }), "+10 ГБ, доступ включён")}
          >
            +10 ГБ
          </button>
        )}
        <button
          className="btn sm"
          type="button"
          disabled={!!busy}
          onClick={() =>
            run("rst", () => api(`/api/admin/clients/${c.id}/subscription`, "POST", { reset_only: true }), "Трафик сброшен в 0")
          }
        >
          Сбросить в 0
        </button>
      </form>
    </section>
  );
}

function Expiry({ c, reload }: { c: Client; reload: () => Promise<void> }) {
  const { busy, run } = useAction(reload);
  const [resetTraffic, setResetTraffic] = useState(true);
  const d = daysLeft(c);
  const ext = (body: object, ok: string) =>
    run("exp", () => api(`/api/admin/clients/${c.id}/subscription`, "POST", { ...body, reset_traffic: resetTraffic }), ok);

  return (
    <section className="section">
      <div className="between">
        <span style={{ fontSize: 14, fontWeight: 500 }}>Срок доступа</span>
        <span className={`mono ${d < 0 ? "t-err" : d <= 5 ? "t-warn" : "soft"}`} style={{ fontSize: 13 }}>
          {d === Infinity ? "бессрочно" : d < 0 ? `истёк ${fmtDate(c.expires_at, true)}` : `до ${fmtDate(c.expires_at, true)}`}
        </span>
      </div>
      <div className="row">
        <button className="btn sm" disabled={!!busy} onClick={() => ext({ amount: 7, unit: "days" }, "+7 дней")}>
          +7д
        </button>
        <button className="btn primary sm" disabled={!!busy} onClick={() => ext({ amount: 1, unit: "months" }, "+1 месяц")}>
          +1 мес
        </button>
        <button className="btn sm" disabled={!!busy} onClick={() => ext({ amount: 3, unit: "months" }, "+3 месяца")}>
          +3 мес
        </button>
        <button className="btn sm" disabled={!!busy || d === Infinity} onClick={() => ext({ unlimited: true }, "Теперь бессрочно")}>
          Бессрочно
        </button>
      </div>
      <label className="row hint" style={{ cursor: "pointer", marginTop: 2 }}>
        <input type="checkbox" checked={resetTraffic} onChange={(e) => setResetTraffic(e.target.checked)} />
        <span>При продлении обнулять трафик и сдвигать цикл сброса на +30д</span>
      </label>
    </section>
  );
}

function Account({ c, reload }: { c: Client; reload: () => Promise<void> }) {
  const { busy, run } = useAction(reload);
  const [pass, setPass] = useState("");
  return (
    <section className="section">
      <div className="between">
        <div>
          <div style={{ fontSize: 14, fontWeight: 500 }}>Доступ Ningbox</div>
          <div className="mono muted" style={{ fontSize: 13 }}>
            логин: {c.username || c.email}
          </div>
        </div>
        <button
          className="btn sm"
          disabled={!!busy}
          onClick={() =>
            run(
              "pw",
              async () => setPass((await api(`/api/admin/clients/${c.id}/password`, "POST", {})).password),
              "Новый пароль готов"
            )
          }
        >
          Сменить пароль
        </button>
      </div>
      {pass && (
        <div className="note between">
          <span>
            Новый пароль: <span className="secret">{pass}</span>
          </span>
          <button className="btn sm" onClick={() => copy(pass, "Пароль скопирован")}>
            Копировать
          </button>
        </div>
      )}
      <div className="between" style={{ borderTop: "1px solid var(--border)", paddingTop: 8 }}>
        <span className="hint">Режим маршрутизации</span>
        <div className="seg">
          {[
            ["race", "Умный (Race)"],
            ["full_tunnel", "Весь трафик"],
          ].map(([m, label]) => (
            <button
              key={m}
              className={c.mode === m ? "active" : ""}
              disabled={!!busy}
              onClick={() => run("mode", () => api(`/api/admin/clients/${c.id}`, "PATCH", { mode: m }), `Режим: ${label}`)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function Danger({ c, reload, onClose }: { c: Client; reload: () => Promise<void>; onClose: () => void }) {
  const { busy, run } = useAction(reload);
  const [confirmDel, setConfirmDel] = useState(false);
  return (
    <section className="section">
      <div className="between">
        <button
          className={`btn sm${c.is_active ? "" : " primary"}`}
          disabled={!!busy}
          onClick={() =>
            run(
              "act",
              () => api(`/api/admin/clients/${c.id}`, "PATCH", { is_active: !c.is_active }),
              c.is_active ? "Доступ выключен" : "Доступ включён"
            )
          }
        >
          {c.is_active ? "Выключить доступ" : "Включить доступ"}
        </button>
        {!confirmDel ? (
          <button className="btn danger sm" onClick={() => setConfirmDel(true)}>
            Удалить клиента
          </button>
        ) : (
          <div className="row">
            <button
              className="btn danger sm"
              disabled={!!busy}
              onClick={() =>
                run("del", async () => {
                  await api(`/api/admin/clients/${c.id}`, "DELETE");
                  onClose();
                }, "Клиент удалён")
              }
            >
              Точно удалить
            </button>
            <button className="btn sm" onClick={() => setConfirmDel(false)}>
              Отмена
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function LogSwitch({ c, reload }: { c: Client; reload: () => Promise<void> }) {
  const { busy, run } = useAction(reload);
  return (
    <section className="section">
      <div className="between">
        <div>
          <div style={{ fontSize: 12, fontWeight: 500 }}>Логировать домены (log_domains)</div>
          <div className="hint">Писать обращения клиента в domain_events</div>
        </div>
        <button
          className={`toggle${c.log_domains ? " on" : ""}`}
          disabled={!!busy}
          onClick={() =>
            run(
              "log",
              () => api(`/api/admin/clients/${c.id}`, "PATCH", { log_domains: !c.log_domains }),
              !c.log_domains ? "Логирование включено" : "Логирование выключено"
            )
          }
        />
      </div>
    </section>
  );
}

function Logs({ id }: { id: string }) {
  const [q, setQ] = useState("");
  const [events, setEvents] = useState<{ id: number; domain: string; occurred_at: string }[] | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api(`/api/admin/clients/${id}/logs?q=${encodeURIComponent(q)}`);
      setEvents(data.events || []);
    } catch {
      setEvents([]);
    }
  }, [id, q]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <section className="section">
      <input
        className="input sm"
        placeholder="Фильтр по домену..."
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {events === null ? (
        <div className="empty">Загрузка...</div>
      ) : events.length === 0 ? (
        <div className="empty">Нет записей за последние 2 дня</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 420, overflowY: "auto" }}>
          {events.map((e) => (
            <div key={e.id} className="between" style={{ padding: "4px 0", borderBottom: "1px solid var(--border)" }}>
              <span className="mono" style={{ fontSize: 11 }}>{e.domain}</span>
              <span className="mono muted" style={{ fontSize: 10 }}>
                {new Date(e.occurred_at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
