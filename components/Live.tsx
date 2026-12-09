"use client";
import { useCallback, useEffect, useState } from "react";
import { Shell } from "./Lab";
import { MemberBar, SignIn, q, useMember } from "./member";
import { EquityChart, day, num, pct } from "./Backtests";
import { Avatar, fullName } from "./social";

type Metrics = {
  total_return: number | null;
  benchmark_return: number | null;
  max_drawdown: number | null;
  days_live: number;
  ticks: number;
  equity: number;
};

export type LiveRecord = {
  id: string;
  strategy_id: string;
  version: number;
  status: "active" | "stopped";
  capital: number;
  cadence: "hour" | "day";
  started_at: string;
  stopped_at: string | null;
  last_tick_at: string | null;
  checked_at: string | null;
  last_error: string | null;
  settings: Record<string, number>;
  metrics: Metrics;
  equity: [string, number, number, number | null][];
  decision: {
    data_at: string;
    decided_at: string;
    positions: Record<string, number>;
    prices: Record<string, number>;
    price_at: Record<string, string>;
    held: Record<string, number>;
  } | null;
  ticks: {
    seq: number;
    decided_at: string;
    data_at: string;
    equity: number;
    benchmark: number | null;
    fees: number;
    filled: Record<string, number>;
  }[];
  data: { name: string; source: string; symbols: string[]; frequency: string; tradable: boolean }[];
};

type LiveView = {
  strategy_id: string;
  is_owner: boolean;
  connected: boolean;
  can_connect: boolean;
  published_version: number | null;
  limit: { active: number; max: number } | null;
  current: LiveRecord | null;
  past: (Omit<LiveRecord, "equity" | "decision" | "ticks" | "data">)[];
};

const weight = (v?: number | null) => (!v ? "0%" : pct(v, 0));
const short = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "–";
const days = (d?: number | null) => (d === null || d === undefined ? "–" : `${Math.floor(d)}d`);
const stamp = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false }) + " UTC" : "–";
// The bar a decision used: a date for daily data, the hour (UTC) for intraday data.
const bar = (iso: string | null | undefined, cadence: "hour" | "day") =>
  !iso ? "–" : cadence === "hour" ? `${iso.slice(5, 10)} ${iso.slice(11, 16)}` : iso.slice(0, 10);
// No change yet reads 0.00%, not +0.00%.
const ret = (v?: number | null, digits = 2) => (v === 0 ? (0).toFixed(digits) + "%" : pct(v, digits));
const sign = (v?: number | null) => (!v ? "" : v > 0 ? "gain" : "loss");
// A drawdown is never positive: no loss yet reads 0, not +0.
const dd = (v?: number | null, digits = 2) => (v === null || v === undefined ? "–" : v < 0 ? pct(v, digits) : (0).toFixed(digits) + "%");

function LiveMark({ rec }: { rec: LiveRecord }) {
  if (rec.status === "stopped") return <i className="mark off" title="Disconnected" />;
  if (rec.last_error) return <i className="mark bad" title={rec.last_error} />;
  if (!rec.metrics.ticks) return <i className="mark busy" title="First tick" />;
  return <i className="mark ok live-dot" title={`Last tick ${stamp(rec.last_tick_at)}`} />;
}

/** The connect / disconnect control for a strategy's owner, shown in the strategy toolbar. */
export function LiveControl({ view, onChange }: { view: LiveView | null; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!view || !view.is_owner) return null;
  async function act(method: "POST" | "DELETE") {
    setBusy(true);
    setErr("");
    try {
      await q(`strategies/${view!.strategy_id}/live`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "POST" ? "{}" : undefined,
      });
      onChange();
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }
  const full = !!view.limit && view.limit.active >= view.limit.max;
  return (
    <>
      {err && <span className="chip loss">{err}</span>}
      {view.limit && (
        <span className="chip num" title="Connected strategies">
          {view.limit.active}/{view.limit.max}
        </span>
      )}
      {view.connected ? (
        <button className="quiet" onClick={() => act("DELETE")} disabled={busy}>
          {busy ? "…" : "Disconnect"}
        </button>
      ) : (
        view.can_connect && (
          <button className="primary" onClick={() => act("POST")} disabled={busy || full}>
            {busy ? "…" : "Connect"}
          </button>
        )
      )}
    </>
  );
}

export function useLive(strategyId: string, enabled: boolean) {
  const [view, setView] = useState<LiveView | null>(null);
  const load = useCallback(() => {
    q<LiveView>(`strategies/${strategyId}/live`).then(setView).catch(() => setView(null));
  }, [strategyId]);
  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);
  // Until the first tick lands, check again every few seconds.
  const waiting = !!view?.current && view.current.status === "active" && view.current.metrics.ticks === 0 && !view.current.last_error;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [waiting, load]);
  return { view, load };
}

/** Live paper performance since connect: stats, equity against its benchmark, the newest decision, ticks. */
export function LiveSection({ view }: { view: LiveView | null }) {
  const rec = view?.current;
  if (!view || !rec) return null;
  const m = rec.metrics;
  const positions = Object.keys({ ...(rec.decision?.prices || {}) });
  return (
    <section className="live" id="live">
      <div className="live-head">
        <LiveMark rec={rec} />
        <h3>Live</h3>
        <span className="chip signal" title={`Pinned at connect · ${stamp(rec.started_at)}`}>
          v{rec.version}
        </span>
        <span className="chip" title="Paper portfolio">
          {rec.cadence === "hour" ? "Hourly" : "Daily"}
        </span>
      </div>
      <dl className="run-stats live-stats">
        <div>
          <dt>Return</dt>
          <dd className={sign(m.total_return) || undefined}>{ret(m.total_return, 2)}</dd>
        </div>
        <div>
          <dt>Benchmark</dt>
          <dd>{ret(m.benchmark_return, 2)}</dd>
        </div>
        <div>
          <dt>Max drawdown</dt>
          <dd className={sign(m.max_drawdown) || undefined}>{dd(m.max_drawdown)}</dd>
        </div>
        <div>
          <dt>Days live</dt>
          <dd>{days(m.days_live)}</dd>
        </div>
        <div>
          <dt>Since</dt>
          <dd title={day(rec.started_at)}>{short(rec.started_at)}</dd>
        </div>
        <div>
          <dt>Version</dt>
          <dd>v{rec.version}</dd>
        </div>
      </dl>
      {rec.equity.length > 1 && <EquityChart equity={rec.equity} hourly={rec.cadence === "hour"} />}

      {rec.decision && positions.length > 0 && (
        <div className="rows live-rows">
          <div className="row head">
            <span>Symbol</span>
            <span className="row-end">Target</span>
            <span className="row-end">Held</span>
            <span className="row-end">Price</span>
            <span className="row-end">Bar</span>
          </div>
          {positions.map((s) => {
            const w = rec.decision!.positions[s] ?? 0;
            const h = rec.decision!.held[s] ?? 0;
            const p = rec.decision!.prices[s];
            return (
              <div className="row" key={s}>
                <span className="row-name">
                  <strong>{s}</strong>
                </span>
                <span className={`num row-end ${sign(w)}`}>{weight(w)}</span>
                <span className="num row-end">{weight(h)}</span>
                <span className="num row-end">{num(p, p < 2 ? 3 : 2)}</span>
                <span className="num muted row-end">{bar(rec.decision!.price_at[s] || rec.decision!.data_at, rec.cadence)}</span>
              </div>
            );
          })}
        </div>
      )}

      {rec.last_error && (
        <details className="fold">
          <summary>Last error</summary>
          <pre className="run-failed">{rec.last_error}</pre>
        </details>
      )}
      {rec.ticks.length > 0 && (
        <details className="fold">
          <summary>Ticks</summary>
          <div className="fill-rows tick-rows">
            {rec.ticks.map((t) => (
              <div key={t.seq} className="fill-row">
                <span className="num muted">{stamp(t.decided_at)}</span>
                <span>
                  {Object.entries(t.filled)
                    .map(([s, d]) => `${s} ${pct(d, 0)}`)
                    .join(" · ") || "–"}
                </span>
                <span className="num muted">{bar(t.data_at, rec.cadence)}</span>
                <span className="num">{Math.round(t.equity).toLocaleString("en-US")}</span>
              </div>
            ))}
          </div>
        </details>
      )}
      {view.past.length > 0 && (
        <details className="fold">
          <summary>Earlier records</summary>
          <div className="fill-rows">
            {view.past.map((p) => (
              <div key={p.id} className="fill-row">
                <span className="num muted">
                  {day(p.started_at)} → {day(p.stopped_at)}
                </span>
                <span>v{p.version}</span>
                <span className={`num ${sign(p.metrics.total_return)}`}>{ret(p.metrics.total_return, 2)}</span>
                <span className="num">{days(p.metrics.days_live)}</span>
              </div>
            ))}
          </div>
        </details>
      )}
      <details className="fold">
        <summary>How this runs</summary>
        <p>
          Paper trading only: no broker is connected and no order is ever placed. Connecting pins v{rec.version}; edits and new
          versions do not change this record, and connecting again starts a new one. {rec.cadence === "hour" ? "Every hour" : "Once a day after the US close (22:00 UTC)"}, a
          scheduled job refreshes the data and runs the pinned script in the same sandbox as backtests. It records the target
          the script outputs on the newest bar, with that bar&apos;s timestamp. That target fills at the next tick&apos;s prices,
          paying {rec.settings.fee_bps} bps fees and {rec.settings.slippage_bps} bps slippage (Kalshi pays its own fee), so no
          decision trades at a price it has seen. The record is append-only: each tick marks the previous holdings to the
          newly observed prices and nothing is recomputed. Benchmark is an equal-weight hold of the traded symbols from the
          first tick, without costs.
        </p>
      </details>
    </section>
  );
}

type Leader = {
  rank: number;
  deployment_id: string;
  strategy_id: string;
  name: string;
  version: number;
  started_at: string;
  last_tick_at: string | null;
  cadence: "hour" | "day";
  metrics: Metrics;
  mine: boolean;
  author: { id: string; first_name: string | null; last_name: string | null; photo_url: string | null };
};

export default function Leaderboard() {
  const { member, refresh } = useMember();
  const [board, setBoard] = useState<{ items: Leader[]; limit: { active: number; max: number } } | null>(null);
  const [mine, setMine] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (!member) return;
    q<{ items: Leader[]; limit: { active: number; max: number } }>("leaderboard")
      .then(setBoard)
      .catch(() => setBoard({ items: [], limit: { active: 0, max: 0 } }));
    q<{ id: string; name: string; status: string }[]>("strategies")
      .then((r) => setMine(r.filter((s) => s.status === "published")))
      .catch(() => setMine([]));
  }, [member]);

  if (member === undefined) return <Shell active="Leaderboard"><div className="loading" /></Shell>;
  if (member === null) return <Shell active="Leaderboard"><SignIn onSignedIn={refresh} /></Shell>;
  const connected = new Set((board?.items || []).filter((x) => x.mine).map((x) => x.strategy_id));
  const open = mine.filter((s) => !connected.has(s.id));

  return (
    <Shell active="Leaderboard">
      <section className="page-heading">
        <div>
          <h1>Leaderboard</h1>
        </div>
        <MemberBar member={member} />
      </section>
      {board === null ? (
        <div className="loading" />
      ) : (
        <div className="rows leader-rows">
          <div className="row head">
            <span className="row-end">#</span>
            <span>Strategy</span>
            <span>Member</span>
            <span className="row-end">Return</span>
            <span className="row-end">Bench</span>
            <span className="row-end">DD</span>
            <span className="row-end">Days</span>
          </div>
          {board.items.map((x) => (
            <a key={x.deployment_id} className={`row${x.mine ? " mine" : ""}`} href={`/s/${x.strategy_id}#live`}>
              <span className="num row-end muted">{x.rank}</span>
              <span className="row-name">
                <strong>{x.name}</strong>
                <span className="chip signal">v{x.version}</span>
                {!x.metrics.ticks && <i className="mark busy" title="First tick" />}
              </span>
              <span className="by">
                <Avatar person={x.author} size={22} />
                <span className="by-name">{fullName(x.author)}</span>
              </span>
              <span className={`num row-end ${sign(x.metrics.total_return)}`}>
                {ret(x.metrics.total_return, 2)}
              </span>
              <span className="num row-end">{ret(x.metrics.benchmark_return, 2)}</span>
              <span className={`num row-end ${sign(x.metrics.max_drawdown)}`}>{dd(x.metrics.max_drawdown, 1)}</span>
              <span className="num row-end">{days(x.metrics.days_live)}</span>
            </a>
          ))}
          {open.map((s) => (
            <a key={s.id} className="row open-row" href={`/s/${s.id}#live`}>
              <span className="row-end">
                <i className="mark off" />
              </span>
              <span className="row-name">
                <strong>{s.name}</strong>
              </span>
              <span />
              <span className="row-end live-connect">
                <span className="chip signal">Connect</span>
              </span>
              <span />
              <span />
              <span />
            </a>
          ))}
          {board.items.length === 0 && open.length === 0 && (
            <a className="row open-row" href="/">
              <span className="row-end">
                <i className="mark off" />
              </span>
              <span className="row-name">
                <strong>Strategies</strong>
              </span>
              <span />
              <span className="row-end live-connect">
                <span className="chip signal">Publish</span>
              </span>
              <span />
              <span />
              <span />
            </a>
          )}
        </div>
      )}
    </Shell>
  );
}

