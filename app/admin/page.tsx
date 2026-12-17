"use client";

import { useCallback, useEffect, useState } from "react";
import { Client, fmtPhone, nameOf } from "@/lib/clients";
import { Icon, Mark, Toaster, api, toast } from "@/components/ui";
import { KgaLogo } from "@/components/KgaLogo";
import Overview from "@/components/Overview";
import Clients from "@/components/Clients";
import ClientDrawer from "@/components/ClientDrawer";
import NewClient from "@/components/NewClient";
import Notifications from "@/components/Notifications";
import Releases from "@/components/Releases";
import Domains from "@/components/Domains";
import ServerLoad from "@/components/ServerLoad";
import ReceiptsSoon from "@/components/ReceiptsSoon";

const TABS = [
  { id: "overview", title: "Обзор", icon: "grid", group: "main", key: "1" },
  { id: "clients", title: "Клиенты", icon: "user", group: "main", key: "2" },
  { id: "receipts", title: "Чеки WA", icon: "receipt", group: "main", key: "3", soon: true },
  { id: "domains", title: "Домены", icon: "globe", group: "net", key: "4" },
  { id: "server", title: "Нагрузка VPS", icon: "activity", group: "net", key: "5" },
  { id: "notifications", title: "Уведомления", icon: "bell", group: "sys", key: "6" },
  { id: "releases", title: "Релизы", icon: "box", group: "sys", key: "7" },
] as const;

type Tab = (typeof TABS)[number]["id"];

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [clients, setClients] = useState<Client[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQ, setCmdQ] = useState("");
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setClients((await api("/api/admin/clients")).clients);
      setUpdated(new Date());
    } catch (e: any) {
      toast(e.message);
      setClients((c) => c || []);
    } finally {
      setLoading(false);
    }
  }, []);

  const go = useCallback((t: Tab) => {
    setTab(t);
    history.replaceState(null, "", "#" + t);
    scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const fromHash = () => {
      const h = location.hash.slice(1) as Tab;
      if (TABS.some((t) => t.id === h)) setTab(h);
    };
    fromHash();
    addEventListener("hashchange", fromHash);
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 30_000);
    const t2 = setInterval(() => tick((n) => n + 1), 15_000);
    return () => {
      clearInterval(t);
      clearInterval(t2);
      removeEventListener("hashchange", fromHash);
    };
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdQ("");
        setCmdOpen((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        setCmdOpen(false);
        return;
      }
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      const found = TABS.find((t) => t.key === e.key);
      if (found) go(found.id);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [go]);

  const logout = async () => {
    await fetch("/api/logout", { method: "POST" });
    location.href = "/login";
  };
  const open = (c: Client) => setOpenId(c.id);
  const current = clients?.find((c) => c.id === openId);
  const since = updated ? Math.round((Date.now() - updated.getTime()) / 60_000) : null;
  const title = TABS.find((t) => t.id === tab)!.title;
  const onlineCount = (clients || []).filter((c) => c.online).length;

  const cmdMatches = cmdOpen
    ? [
        ...TABS.map((t) => ({
          id: `tab-${t.id}`,
          label: t.title,
          hint: "раздел",
          run: () => go(t.id),
        })),
        ...(clients || []).map((c) => ({
          id: `cli-${c.id}`,
          label: nameOf(c),
          hint: fmtPhone(c.phone) || c.username || c.email,
          run: () => setOpenId(c.id),
        })),
      ].filter((x) => `${x.label} ${x.hint}`.toLowerCase().includes(cmdQ.trim().toLowerCase()))
    : [];

  const renderGroup = (group: string, label: string) => (
    <>
      <div className="nav-group">{label}</div>
      {TABS.filter((t) => t.group === group).map((t) => (
        <button
          key={t.id}
          className="nav"
          aria-current={tab === t.id ? "page" : undefined}
          onClick={() => go(t.id)}
        >
          <span className="nav-left">
            <Icon name={t.icon} size={14} />
            {t.title}
          </span>
          {"soon" in t && t.soon ? (
            <span className="badge-soon">СКОРО</span>
          ) : t.id === "clients" && clients ? (
            <span className="count">{clients.length}</span>
          ) : (
            <span className="nav-kbd">{t.key}</span>
          )}
        </button>
      ))}
    </>
  );

  return (
    <div className="shell">
      <nav className="side" aria-label="Разделы">
        <div className="brand">
          <div className="brand-left">
            <span className="logo" style={{ width: 32, height: 32, borderRadius: 7 }}>
              <KgaLogo size={22} mode={loading ? "loop" : "hover"} direction="cross" />
            </span>
            <span>Ningbox</span>
          </div>
          <span className="brand-env">prod</span>
        </div>

        {renderGroup("main", "Управление")}
        {renderGroup("net", "Аналитика и сеть")}
        {renderGroup("sys", "Система")}

        <div className="side-foot">
          <div className="side-status">
            <span>
              <span className="dot green" style={{ marginRight: 6 }} />
              hostkey FI
            </span>
            <span className="mono muted">{onlineCount} online</span>
          </div>
          <div className="side-foot-row">
            <Mark h={14} style={{ opacity: 0.4 }} />
            <button onClick={logout}>Выйти</button>
          </div>
        </div>
      </nav>

      <main className="main">
        <header className="head">
          <div className="head-left">
            <h1>{title}</h1>
            <p>
              {since === null ? "загрузка..." : since < 1 ? "обновлено только что" : `обновлено ${since} мин назад`}
            </p>
          </div>

          <div className="head-actions">
            <button className="search-trigger" onClick={() => { setCmdQ(""); setCmdOpen(true); }}>
              <span>Поиск клиента или раздела...</span>
              <span className="kbd">Ctrl K</span>
            </button>
            <button className="btn" onClick={load} disabled={loading} aria-label="Обновить">
              <Mark h={11} eq on={loading} />
              <span>Обновить</span>
            </button>
            <button className="btn primary" onClick={() => setCreating(true)}>
              + Клиент
            </button>
          </div>
        </header>

        <div className="content">
          {clients === null && (tab === "overview" || tab === "clients" || tab === "server") ? (
            <div className="empty" style={{ padding: 60 }}>
              <Mark h={22} eq on />
            </div>
          ) : tab === "overview" ? (
            <Overview clients={clients || []} open={open} goTab={(t) => go(t)} />
          ) : tab === "clients" ? (
            <Clients clients={clients || []} open={open} reload={load} />
          ) : tab === "receipts" ? (
            <ReceiptsSoon />
          ) : tab === "domains" ? (
            <Domains onOpenClient={(id) => setOpenId(id)} />
          ) : tab === "server" ? (
            <ServerLoad clients={clients || []} open={open} />
          ) : tab === "notifications" ? (
            <Notifications />
          ) : (
            <Releases />
          )}
          <button className="mobile-logout" onClick={logout}>
            Выйти
          </button>
        </div>
      </main>

      <nav className="tabbar" aria-label="Разделы">
        {TABS.slice(0, 5).map((t) => (
          <button key={t.id} aria-current={tab === t.id ? "page" : undefined} onClick={() => go(t.id)}>
            <Icon name={t.icon} size={18} />
            {t.title}
          </button>
        ))}
      </nav>

      {current && <ClientDrawer key={current.id} c={current} onClose={() => setOpenId(null)} reload={load} />}
      {creating && <NewClient onClose={() => setCreating(false)} onCreated={load} />}

      {cmdOpen && (
        <div className="backdrop center" onClick={() => setCmdOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <input
              className="cmd-input"
              autoFocus
              placeholder="Перейти к разделу или клиенту..."
              value={cmdQ}
              onChange={(e) => setCmdQ(e.target.value)}
            />
            <div className="cmd-list">
              {cmdMatches.slice(0, 14).map((m) => (
                <button
                  key={m.id}
                  className="cmd-item"
                  onClick={() => {
                    setCmdOpen(false);
                    m.run();
                  }}
                >
                  <span>{m.label}</span>
                  <span className="mono muted" style={{ fontSize: 11 }}>
                    {m.hint}
                  </span>
                </button>
              ))}
              {!cmdMatches.length && <div className="empty">Ничего не найдено</div>}
            </div>
          </div>
        </div>
      )}

      <Toaster />
    </div>
  );
}
