"use client";
import { useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { C } from "./Lab";
import { q, when } from "./member";

export type Dataset = {
  id: string;
  name: string;
  origin: "pulled" | "lab" | "upload";
  source: string;
  symbols: string[];
  fields: string[];
  frequency: string;
  rows: number | null;
  first_at: string | null;
  last_at: string | null;
  bytes: number | null;
  status: "ready" | "pulling" | "failed" | "unavailable";
  error?: string | null;
  pulled_at: string | null;
  request?: Record<string, any>;
  sample?: { columns: string[]; head: any[][]; tail: any[][]; series: Record<string, [string, number | null][]> };
};

export type Run = {
  id: string;
  strategy_id: string;
  strategy_version: number;
  status: "queued" | "running" | "done" | "failed";
  stage: string | null;
  error: string | null;
  detail?: string | null;
  metrics: Record<string, any> | null;
  period: { start: string; end: string } | null;
  settings: Record<string, any>;
  params: Record<string, any>;
  sources: { name: string; source: string; symbols: string[]; frequency: string; first_at: string; last_at: string; pulled_at: string; dataset_id: string }[];
  equity?: [string, number, number, number | null][];
  trades?: { at: string; symbol: string; delta: number; price: number; cost: number }[];
  positions?: Record<string, number>;
  log?: string | null;
  sandbox?: Record<string, any> | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  ms: number | null;
};

const LOGOS: Record<string, string> = {
  kalshi: "/sources/kalshi.png",
  yahoo: "/sources/yahoo.png",
  coinbase: "/sources/coinbase.png",
  fred: "/sources/fred.png",
  polymarket: "/sources/polymarket.png",
};

export function SourceMark({ source }: { source: string }) {
  return <img className="source-mark" src={LOGOS[source] || "/brand/mark.svg"} alt={source} title={source} width={18} height={18} />;
}

export const pct = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined || !isFinite(v) ? "–" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(digits)}%`;
export const num = (v: number | null | undefined, digits = 2) =>
  v === null || v === undefined || !isFinite(v) ? "–" : v.toFixed(digits);
export const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : "–");
export const compact = (n?: number | null) =>
  n === null || n === undefined ? "–" : new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);

export function StatusMark({ status, error }: { status: string; error?: string | null }) {
  if (status === "ready" || status === "done") return <i className="mark ok" title={status} />;
  if (status === "pulling" || status === "running" || status === "queued") return <i className="mark busy" title={status} />;
  return <i className={`mark ${status === "unavailable" ? "off" : "bad"}`} title={error || status} />;
}

// On narrow screens a side panel stacks above the content; bring it into view when it opens.
export function revealPanel(selector: string) {
  if (typeof window === "undefined" || window.innerWidth > 900) return;
  requestAnimationFrame(() => document.querySelector(selector)?.scrollIntoView({ behavior: "smooth", block: "start" }));
}

export function useRunPoll(run: Run | null, onUpdate: (r: Run) => void) {
  useEffect(() => {
    if (!run || run.status === "done" || run.status === "failed") return;
    const t = setInterval(() => {
      q<Run>(`runs/${run.id}`).then(onUpdate).catch(() => {});
    }, 2500);
    return () => clearInterval(t);
  }, [run?.id, run?.status]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function Elapsed({ from }: { from: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.round((Date.now() - new Date(from).getTime()) / 1000));
  return <>{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`}</>;
}

export function RunRows({ runs, active, onOpen }: { runs: Run[]; active: string | null; onOpen: (r: Run) => void }) {
  return (
    <div className="run-rows">
      {runs.map((r) => (
        <button key={r.id} className={`run-row${active === r.id ? " on" : ""}`} onClick={() => onOpen(r)} aria-pressed={active === r.id}>
          <StatusMark status={r.status} error={r.error} />
          {r.status === "done" ? (
            <>
              <span className={`num ${(r.metrics?.total_return ?? 0) >= 0 ? "gain" : "loss"}`}>{pct(r.metrics?.total_return, 0)}</span>
              <span className="num">{num(r.metrics?.sharpe)}</span>
              <span className="num loss">{pct(r.metrics?.max_drawdown, 0)}</span>
            </>
          ) : (
            <span className="run-state">
              {r.status === "failed" ? r.stage : <Elapsed from={r.started_at || r.created_at} />}
            </span>
          )}
          <span className="num muted">{when(r.created_at)}</span>
        </button>
      ))}
    </div>
  );
}

export function EquityChart({ equity, hourly = false }: { equity: NonNullable<Run["equity"]>; hourly?: boolean }) {
  const data = equity.map(([t, e, dd, b]) => ({ t: hourly ? `${t.slice(5, 10)} ${t.slice(11, 16)}` : t.slice(0, 10), e, b, dd: dd * 100 }));
  // A narrow range (a young live record) needs whole numbers on the axis, or every tick reads the same.
  const values = data.flatMap((d) => [d.e, d.b]).filter((v): v is number => typeof v === "number");
  const narrow = values.length > 0 && Math.max(...values) - Math.min(...values) < 0.05 * Math.max(...values);
  const axis = (v: number) => (narrow ? Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 }) : compact(v));
  return (
    <div className="run-charts">
      <div className="chart medium">
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={C.line} vertical={false} />
            <XAxis dataKey="t" minTickGap={60} tickLine={false} axisLine={{ stroke: C.line }} />
            <YAxis width={narrow ? 64 : 52} tickLine={false} axisLine={false} domain={["auto", "auto"]} tickFormatter={axis} />
            <Tooltip
              formatter={(v: any, k: any) => [
                Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 }),
                k === "e" ? "Strategy" : "Buy and hold",
              ]}
            />
            <Line dataKey="b" stroke={C.gray} strokeWidth={1} strokeDasharray="3 3" dot={false} isAnimationActive={false} />
            <Area dataKey="e" stroke={C.blue} fill={C.blue} fillOpacity={0.12} strokeWidth={1.5} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="chart short">
        <ResponsiveContainer>
          <AreaChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            <XAxis dataKey="t" hide />
            <YAxis width={narrow ? 64 : 52} tickLine={false} axisLine={false} tickFormatter={(v) => `${Number(v).toFixed(narrow ? 2 : 0)}%`} />
            <Tooltip formatter={(v: any) => [`${Number(v).toFixed(1)}%`, "Drawdown"]} />
            <Area dataKey="dd" stroke={C.red} fill={C.red} fillOpacity={0.18} strokeWidth={1} dot={false} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function RunDetail({ run, onClose }: { run: Run; onClose: () => void }) {
  const m = run.metrics || {};
  const s = run.settings || {};
  const ci = m.sharpe_ci90 as [number, number] | null | undefined;
  return (
    <div className="run-detail">
      <div className="panel-head">
        <StatusMark status={run.status} error={run.error} />
        <h2>
          v{run.strategy_version} · {when(run.created_at)}
        </h2>
        <button className="quiet close" onClick={onClose} aria-label="Close run">
          ✕
        </button>
      </div>
      {run.status === "done" && (
        <>
          <dl className="run-stats">
            <div>
              <dt>Return</dt>
              <dd className={(m.total_return ?? 0) >= 0 ? "gain" : "loss"}>{pct(m.total_return)}</dd>
            </div>
            <div>
              <dt>Max drawdown</dt>
              <dd className="loss">{pct(m.max_drawdown)}</dd>
            </div>
            <div>
              <dt>Trades</dt>
              <dd>{m.trades ?? "–"}</dd>
            </div>
            <div>
              <dt>Sharpe</dt>
              <dd title={ci ? `90% bootstrap ${num(ci[0])} to ${num(ci[1])}` : undefined}>{num(m.sharpe)}</dd>
            </div>
            <div>
              <dt>CAGR</dt>
              <dd>{pct(m.cagr)}</dd>
            </div>
            <div>
              <dt>Buy and hold</dt>
              <dd>{pct(m.benchmark_return)}</dd>
            </div>
          </dl>
          {run.equity && <EquityChart equity={run.equity} />}
        </>
      )}
      {run.status === "failed" && (
        <div className="run-failed">
          <span className="chip loss">{run.stage}</span>
          <pre>{run.error}</pre>
          {run.detail && (
            <details className="fold">
              <summary>Trace</summary>
              <pre>{run.detail}</pre>
            </details>
          )}
        </div>
      )}
      {(run.status === "queued" || run.status === "running") && (
        <div className="run-progress">
          {["data", "sandbox"].map((st) => (
            <span key={st} className={`chip${run.stage === st ? " alert" : ""}`}>
              {st}
            </span>
          ))}
          <span className="chip num">
            <Elapsed from={run.started_at || run.created_at} />
          </span>
        </div>
      )}
      <dl className="kv run-kv">
        {run.period && (
          <div>
            <dt>Period</dt>
            <dd>
              {day(run.period.start)} → {day(run.period.end)}
            </dd>
          </div>
        )}
        {(run.sources || []).map((src) => (
          <div key={src.name}>
            <dt>{src.name}</dt>
            <dd className="source-cell">
              <SourceMark source={src.source} />
              <span>
                {src.symbols.join(" ")} · {src.frequency}
              </span>
            </dd>
          </div>
        ))}
        <div>
          <dt>Fees</dt>
          <dd>{s.fee_bps} bps</dd>
        </div>
        <div>
          <dt>Slippage</dt>
          <dd>{s.slippage_bps} bps</dd>
        </div>
        {run.status === "done" && (
          <>
            <div>
              <dt>Fees paid</dt>
              <dd>{Number(m.fees_paid || 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}</dd>
            </div>
            <div>
              <dt>Volatility</dt>
              <dd>{pct(m.volatility).replace("+", "")}</dd>
            </div>
            <div>
              <dt>Exposure</dt>
              <dd>{pct(m.exposure, 0).replace("+", "")}</dd>
            </div>
          </>
        )}
        <div>
          <dt>Capital</dt>
          <dd>{Number(s.capital || 0).toLocaleString("en-US")}</dd>
        </div>
      </dl>
      {Object.keys(run.params || {}).length > 0 && (
        <details className="fold">
          <summary>Params</summary>
          <dl className="kv">
            {Object.entries(run.params).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{Array.isArray(v) ? v.join(", ") : String(v)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {run.trades && run.trades.length > 0 && (
        <details className="fold">
          <summary>Fills</summary>
          <div className="fill-rows">
            {run.trades
              .slice(-60)
              .reverse()
              .map((t, i) => (
                <div key={i} className="fill-row">
                  <span className="num muted">{day(t.at)}</span>
                  <span>{t.symbol}</span>
                  <span className={`num ${t.delta >= 0 ? "gain" : "loss"}`}>{pct(t.delta, 0)}</span>
                  <span className="num">{num(t.price, t.price < 2 ? 3 : 2)}</span>
                </div>
              ))}
          </div>
        </details>
      )}
      {run.log && (
        <details className="fold">
          <summary>Output</summary>
          <pre>{run.log}</pre>
        </details>
      )}
      <details className="fold">
        <summary>How this ran</summary>
        <p>
          The script ran in its own Vercel Sandbox microVM with no network and no secrets ({run.sandbox?.vcpus ?? 2} vCPU,{" "}
          {run.sandbox?.wall_seconds ?? 120} s limit). A target set on bar t fills at the bar t+1 price and earns from there, so the
          script never trades at a price it has already seen. Each fill pays the fee and slippage above on the traded amount; Kalshi
          contracts pay Kalshi&apos;s fee of 7% × p × (1 − p) per contract in place of the fee. Sharpe uses every bar&apos;s return,
          annualised; hover it for the 90% block-bootstrap range. Buy and hold is an equal-weight hold of the traded symbols over the
          same period, without costs.
        </p>
      </details>
    </div>
  );
}
