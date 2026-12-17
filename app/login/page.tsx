"use client";

import { useState } from "react";
import { Mark } from "@/components/ui";
import { KgaLogo } from "@/components/KgaLogo";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, code: code.replace(/\s/g, "") }),
      });
      if (!res.ok) {
        setError((await res.json().catch(() => ({}))).error || "Ошибка входа");
        return;
      }
      location.href = "/admin";
    } catch {
      setError("Нет связи с сервером");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login">
      <form onSubmit={submit} aria-label="Вход">
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, paddingBottom: 18, marginBottom: 6, borderBottom: "1px solid var(--border)" }}>
          <KgaLogo size={76} mode="loop" direction="cross" pauseAtLogo />
          <div style={{ textAlign: "center" }}>
            <h1 style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-0.01em" }}>
              Ningbox <small style={{ color: "var(--muted)", fontWeight: 500, fontSize: 15 }}>admin</small>
            </h1>
          </div>
        </div>
        <label className="lbl" htmlFor="u">Логин</label>
        <input id="u" className="input" style={{ padding: "11px 14px", fontSize: 15 }} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus />
        <label className="lbl" htmlFor="p">Пароль</label>
        <input id="p" className="input" style={{ padding: "11px 14px", fontSize: 15 }} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        <label className="lbl" htmlFor="c">Код из приложения 2FA</label>
        <input id="c" className="input mono" inputMode="numeric" autoComplete="one-time-code" placeholder="000 000" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} style={{ padding: "12px 14px", fontSize: 22, letterSpacing: ".28em", textAlign: "center" }} />
        <button className="btn primary" type="submit" disabled={loading} style={{ marginTop: 18, padding: "13px 16px", fontSize: 15 }}>{loading ? "Вход..." : "Войти"}</button>
        {error && <div className="note err" style={{ marginTop: 8, textAlign: "center" }}>{error}</div>}
      </form>
      <Mark h={14} style={{ opacity: 0.3 }} />
    </div>
  );
}
