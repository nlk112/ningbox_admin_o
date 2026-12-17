"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Client, isUnlimited, usage } from "@/lib/clients";

const NIK = [1, 0, -1, 0, 0, -1, 1, 0, 1];

export function Mark({ h = 16, eq = false, on = false, style }: { h?: number; eq?: boolean; on?: boolean; style?: React.CSSProperties }) {
  const lo = Math.round(h * 0.44);
  return (
    <span className={`mark${eq ? " eq" : ""}${on ? " on" : ""}`} style={{ height: h, ...style }} aria-hidden={eq || undefined} title={eq ? undefined : "nik112"}>
      {NIK.map((v, i) => (v < 0 ? <b key={i} /> : <i key={i} style={{ height: v ? h : lo }} />))}
    </span>
  );
}

const paths: Record<string, React.ReactNode> = {
  grid: <><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>,
  user: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  receipt: <><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" /><path d="M8 7h8" /><path d="M8 11h8" /><path d="M8 15h5" /></>,
  globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></>,
  activity: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  bell: <><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></>,
  box: <><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></>,
};

export function Icon({ name, size = 15 }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function LimitBar({ c, thin }: { c: Client; thin?: boolean }) {
  const p = usage(c);
  const tone = p >= 1 ? " err" : p >= 0.8 ? " warn" : "";
  return (
    <div className={`bar${thin ? " thin" : ""}${tone}`}>
      <div style={{ width: `${isUnlimited(c) ? 0 : Math.max(2, Math.min(100, p * 100))}%` }} />
    </div>
  );
}

export function Qr({ text }: { text: string }) {
  const [svg, setSvg] = useState("");
  const [big, setBig] = useState(false);
  useEffect(() => {
    QRCode.toString(text, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#09090b", light: "#ffffff" } }).then(setSvg);
  }, [text]);
  return (
    <>
      <button
        type="button"
        className="qr qr-btn"
        title="Нажми, чтобы увеличить QR-код"
        aria-label="Увеличить QR-код ссылки Happ"
        onClick={() => setBig(true)}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      {big && (
        <div className="backdrop center" style={{ zIndex: 90 }} onClick={() => setBig(false)}>
          <div className="qr-zoom-box" onClick={(e) => e.stopPropagation()}>
            <div className="between" style={{ marginBottom: 12 }}>
              <span style={{ fontWeight: 600, fontSize: 15 }}>QR-код Happ</span>
              <button type="button" className="btn sm" onClick={() => setBig(false)}>Закрыть</button>
            </div>
            <div className="qr-big" dangerouslySetInnerHTML={{ __html: svg }} />
            <div className="hint" style={{ textAlign: "center", marginTop: 10 }}>Наведи камеру в приложении Happ</div>
          </div>
        </div>
      )}
    </>
  );
}

export function LineChart({
  points,
  formatVal,
  height = 205,
}: {
  points: { label: string; value: number }[];
  formatVal: (v: number) => string;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (!points.length) return <div className="empty">Нет данных за выбранный период</div>;

  const W = 680;
  const H = height;
  const padL = 62;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const max = Math.max(...points.map((p) => p.value), 1) * 1.15;
  const stepX = points.length > 1 ? (W - padL - padR) / (points.length - 1) : 0;

  const coords = points.map((p, i) => [
    padL + i * stepX,
    padT + (H - padT - padB) * (1 - p.value / max),
  ]);
  const lineD = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c[0].toFixed(1)},${c[1].toFixed(1)}`).join(" ");
  const areaD = `${lineD} L${coords[coords.length - 1][0].toFixed(1)},${H - padB} L${coords[0][0].toFixed(1)},${H - padB} Z`;
  const xStep = Math.max(1, Math.floor(points.length / 6));
  const tipOnLeft = hover !== null && hover > points.length * 0.6;

  return (
    <div className="chart-wrap" style={{ height }}>
      <svg
        className="chart-svg"
        viewBox={`0 0 ${W} ${H}`}
        onMouseMove={(e) => {
          const svg = e.currentTarget;
          const ctm = svg.getScreenCTM();
          let rx = 0;
          if (ctm) {
            const pt = svg.createSVGPoint();
            pt.x = e.clientX;
            pt.y = e.clientY;
            rx = pt.matrixTransform(ctm.inverse()).x;
          } else {
            const rect = svg.getBoundingClientRect();
            rx = ((e.clientX - rect.left) / rect.width) * W;
          }
          const idx = Math.max(0, Math.min(points.length - 1, Math.round((rx - padL) / (stepX || 1))));
          setHover(idx);
        }}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="nb-line-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f4f4f5" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#f4f4f5" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((i) => {
          const y = padT + ((H - padT - padB) / 3) * i;
          const val = max * (1 - i / 3);
          return (
            <g key={i}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(255,255,255,0.07)" strokeDasharray="2 3" />
              <text x={padL - 8} y={y + 4} fill="#8a8a96" fontSize="10.5" fontFamily="IBM Plex Mono" textAnchor="end">
                {formatVal(val)}
              </text>
            </g>
          );
        })}
        {points.map((p, i) =>
          i % xStep === 0 ? (
            <text key={i} x={coords[i][0]} y={H - 6} fill="#8a8a96" fontSize="10.5" fontFamily="IBM Plex Mono" textAnchor="middle">
              {p.label}
            </text>
          ) : null
        )}
        <path d={areaD} fill="url(#nb-line-grad)" />
        <path d={lineD} fill="none" stroke="#e4e4e7" strokeWidth="1.8" />
        {hover !== null && (
          <>
            <line x1={coords[hover][0]} y1={padT} x2={coords[hover][0]} y2={H - padB} stroke="rgba(255,255,255,0.28)" />
            <circle cx={coords[hover][0]} cy={coords[hover][1]} r="4" fill="#fafafa" />
          </>
        )}
      </svg>
      {hover !== null && (
        <div
          className="chart-tip"
          style={
            tipOnLeft
              ? { right: `${Math.max(3, 100 - (coords[hover][0] / W) * 100 + 2)}%`, top: 10 }
              : { left: `${Math.min(72, (coords[hover][0] / W) * 100 + 2)}%`, top: 10 }
          }
        >
          <div style={{ color: "var(--soft)", fontSize: 11 }}>{points[hover].label}</div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{formatVal(points[hover].value)}</div>
        </div>
      )}
    </div>
  );
}

let toastFn: (s: string) => void = () => {};
export const toast = (s: string) => toastFn(s);

export function Toaster() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    toastFn = (s) => { setMsg(s); clearTimeout(t); t = setTimeout(() => setMsg(""), 2400); };
  }, []);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}

export async function copy(text: string, what = "Скопировано") {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  toast(what);
}

export async function api<T = any>(url: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 || res.redirected) {
    location.href = "/login";
    throw new Error("Сессия истекла");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Ошибка ${res.status}`);
  return data;
}

export function useEsc(fn: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && fn();
    addEventListener("keydown", h);
    document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", h); document.body.style.overflow = ""; };
  }, [fn]);
}
