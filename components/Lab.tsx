"use client";
import { useEffect, useMemo, useState } from "react";
import { AccountContext, AccountPanel, Member } from "./member";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
export const API =
  process.env.NEXT_PUBLIC_API_URL || "https://tamid-quant-api.vercel.app";
export const money = (v: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(v);
const pct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
export function Table({ rows, columns }: { rows: any[]; columns?: string[] }) {
  if (!rows.length) return <span className="chip">No rows</span>;
  const cols = columns || Object.keys(rows[0]);
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c}>{c.replaceAll("_", " ")}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {cols.map((c) => (
                <td key={c} className={typeof r[c] === "number" ? "num" : undefined}>
                  {typeof r[c] === "number"
                    ? Number.isInteger(r[c])
                      ? r[c]
                      : r[c].toFixed(4)
                    : String(r[c] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export const C = {
  blue: "#42B5E8",
  white: "#FFFFFF",
  gray: "#BDBDBD",
  line: "#383838",
  green: "#2ECC71",
  red: "#E74C3C",
};
// Platform nav, then the Kalshi lab's own pages one level down (shown inside the lab).
const NAV: [string, string][] = [
  ["Strategies", "/"],
  ["Datasets", "/datasets"],
  ["Feed", "/feed"],
  ["Leaderboard", "/leaderboard"],
  ["Kalshi", "/kalshi"],
  ["MCP", "/mcp"],
];
const LAB_NAV: [string, string, string][] = [
  ["Kalshi tail", "Tail", "/kalshi"],
  ["Kalshi explorer", "Explorer", "/explorer"],
  ["Uploads", "Uploads", "/uploads"],
  ["Ingest log", "Ingest log", "/ingest"],
  ["Backtests", "Backtests", "/runs"],
  ["API docs", "API docs", "/docs"],
  ["Write access", "Write access", "/access"],
];
export function Shell({
  children,
  active = "Kalshi tail",
}: {
  children: React.ReactNode;
  active?: string;
}) {
  const inLab = LAB_NAV.some(([key]) => key === active);
  const [account, setAccount] = useState<Member | null>(null);
  const [open, setOpen] = useState(false);
  const ctx = useMemo(() => ({ open: (m: Member) => (setAccount(m), setOpen(true)) }), []);
  return (
    <AccountContext.Provider value={ctx}>
      <header>
        <a className="brand" href="/" aria-label="TAMID Quant">
          <img src="/brand/lockup.png" alt="TAMID Quant" width={170} height={34} />
        </a>
        <nav>
          {NAV.map(([s, p]) => (
            <a aria-current={active === s || (inLab && s === "Kalshi") ? "page" : undefined} key={p} href={p}>
              {s}
            </a>
          ))}
        </nav>
      </header>
      {inLab && (
        <nav className="lab-nav" aria-label="Kalshi lab">
          {LAB_NAV.map(([key, label, p]) => (
            <a aria-current={active === key ? "page" : undefined} key={p} href={p}>
              {label}
            </a>
          ))}
        </nav>
      )}
      <div className={open ? "shell-body with-account" : "shell-body"}>
        <main>{children}</main>
        <aside className="account-panel" aria-hidden={!open} inert={!open || undefined}>
          {account && <AccountPanel key={account.id} member={account} onClose={() => setOpen(false)} />}
        </aside>
      </div>
      <footer>
        <img src="/brand/mark.svg" alt="TAMID Quant" width={24} height={22} />
        <span className="chip">Simulated · no live orders</span>
      </footer>
    </AccountContext.Provider>
  );
}
export default function Lab() {
  const [data, setData] = useState<any>();
  const [dataset, setDataset] = useState("btc");
  const [err, setErr] = useState("");
  const [search, setSearch] = useState("");
  const [side, setSide] = useState("");
  const [period, setPeriod] = useState("holdout");
  useEffect(() => {
    setErr("");
    setData(null);
    fetch(`${API}/strategies/kalshi-tail/results?dataset=${dataset}`)
      .then(async (r) => {
        if (!r.ok) throw Error(`API returned ${r.status}`);
        setData(await r.json());
      })
      .catch((e) => setErr(e.message));
  }, [dataset]);
  const sign = (v: number) => (v > 0 ? "gain" : v < 0 ? "loss" : undefined);
  const forwardStatus: Record<string, [string, string]> = {
    awaiting_ingestion: ["Awaiting ingestion", "alert"],
    incomplete_history: ["Partial coverage", "alert"],
  };
  return (
    <Shell>
      <section className="page-heading">
        <div>
          <h1>Kalshi tail</h1>
          <span className="chip signal">Frozen 2026-11-12</span>
          {data && (
            <span className="chip">
              src {data.source_commit.slice(0, 12)}
            </span>
          )}
        </div>
        <label>
          Dataset
          <select value={dataset} onChange={(e) => setDataset(e.target.value)}>
            <option value="btc">BTC · long history</option>
            <option value="gate150:S">BTC + SPX · S</option>
            <option value="gate150:P">BTC + SPX · P</option>
            <option value="gate100_posthoc:S">
              Five markets · S · exploratory
            </option>
            <option value="gate100_posthoc:P">
              Five markets · P · exploratory
            </option>
          </select>
        </label>
      </section>
      {err ? (
        <div role="alert" className="error">
          Cannot load research data: {err}.{" "}
          <button onClick={() => location.reload()}>Retry</button>
        </div>
      ) : !data ? (
        <div className="loading" role="status">
          Loading…
        </div>
      ) : (
        <>
          <div className="stats">
            {[
              ["Return", pct(data.summary.return_pct), sign(data.summary.return_pct)],
              ["Net P&L", money(data.summary.pnl), sign(data.summary.pnl)],
              ["Max drawdown", pct(data.summary.max_drawdown_pct), undefined],
              ["Trades", `${data.summary.trades}`, undefined],
              ["Traded days", `${data.summary.traded_days}`, undefined],
              ["Expiry days", `${data.summary.days}`, undefined],
            ].map(([l, v, c]) => (
              <div key={l}>
                <span>{l}</span>
                <strong className={c}>{v}</strong>
              </div>
            ))}
          </div>
          <section className="panel">
            <div className="section-title">
              <h2>Account value</h2>
              <div className="chips">
                <span className="chip">
                  {data.summary.start} → {data.summary.end}
                </span>
                <span className="chip">USD · net of fees</span>
                <span className="chip">$1,000 bankroll</span>
              </div>
            </div>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.daily}>
                  <CartesianGrid vertical={false} stroke={C.line} />
                  <XAxis
                    dataKey="day"
                    minTickGap={70}
                    tickFormatter={(v) => v.slice(0, 7)}
                  />
                  <YAxis domain={["auto", "auto"]} width={55} />
                  <Tooltip formatter={(v) => money(Number(v))} />
                  <Area
                    type="monotone"
                    dataKey="equity"
                    name="Account value"
                    stroke={C.blue}
                    fill={C.blue}
                    fillOpacity={0.08}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="chart short">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.daily}>
                  <XAxis dataKey="day" hide />
                  <YAxis width={55} unit="%" />
                  <Tooltip />
                  <Area
                    dataKey="drawdown"
                    name="Drawdown %"
                    stroke={C.red}
                    fill={C.red}
                    fillOpacity={0.15}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <details>
              <summary>How it trades</summary>
              <p>
                At 6 and 3 hours before expiry, trade against longshots priced
                below 10¢ or above 90¢. Learn the outcome rate from earlier
                expiry days, shrink the estimate toward the market, and size
                each book against its worst settlement. The frozen multi-market
                settings cap one market at 3% of bankroll and the two worst
                markets together at 4%.
              </p>
              <p>
                Lower chart is drawdown (%) from the cumulative P&L peak. Mean
                daily return is not significantly above zero. Fill prices can
                breach the assumed cap. All values come from the research API.
              </p>
            </details>
          </section>
          <div className="two-col">
            <section className="panel">
              <h2>Daily P&L</h2>
              <div className="chart medium">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.daily}>
                    <XAxis
                      dataKey="day"
                      minTickGap={80}
                      tickFormatter={(v) => v.slice(0, 7)}
                    />
                    <YAxis width={45} />
                    <Tooltip formatter={(v) => money(Number(v))} />
                    <Bar dataKey="pnl" name="P&L" isAnimationActive={false}>
                      {data.daily.map((d: any, i: number) => (
                        <Cell key={i} fill={d.pnl < 0 ? C.red : C.green} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="panel">
              <div className="section-title">
                <h2>Forward test</h2>
                <div className="chips">
                  <span className="chip">Since 2026-11-12</span>
                  {forwardStatus[data.forward.status] ? (
                    <span
                      className={
                        "chip " + forwardStatus[data.forward.status][1]
                      }
                    >
                      {forwardStatus[data.forward.status][0]}
                    </span>
                  ) : (
                    <span className="chip signal">Current</span>
                  )}
                </div>
              </div>
              <dl className="kv">
                <dt>Markets</dt>
                <dd>BTC + SPX</dd>
                <dt>History gate</dt>
                <dd>150 days</dd>
                {data.forward.summary && (
                  <>
                    <dt>Trades</dt>
                    <dd>{data.forward.summary.trades}</dd>
                    <dt>P&L</dt>
                    <dd className={sign(data.forward.summary.pnl)}>
                      {money(data.forward.summary.pnl)}
                    </dd>
                    <dt>Expiry days</dt>
                    <dd>{data.forward.summary.days}</dd>
                  </>
                )}
                {data.forward.missing_frozen_markets?.length > 0 && (
                  <>
                    <dt>Missing history</dt>
                    <dd>{data.forward.missing_frozen_markets.join(", ")}</dd>
                  </>
                )}
                {data.forward.blinded_estimators?.length > 0 && (
                  <>
                    <dt>
                      Blinded until
                    </dt>
                    <dd>{data.forward.forward_open}</dd>
                  </>
                )}
              </dl>
              <div className="actions result">
                <a href="/ingest">Ingest log</a>
              </div>
              <details>
                <summary>Notes</summary>
                <p>
                  Clean out-of-sample check: BTC + SPX under the frozen 150-day
                  history gate. Gold, WTI and natural gas remain exploratory.
                </p>
                {data.forward.status === "awaiting_ingestion" && (
                  <p>
                    No post-freeze observations ingested yet. Historical results
                    end November 11.
                  </p>
                )}
                {data.forward.blinded_estimators?.length > 0 && (
                  <p>
                    Shown for v1 estimators S and P.{" "}
                    {data.forward.blinded_estimators.join(" and ")} are scored
                    once on or after {data.forward.forward_open}, as
                    pre-registered.
                  </p>
                )}
                {data.forward.note && <p>{data.forward.note}</p>}
              </details>
            </section>
          </div>
          <section className="panel">
            <h2>Market contribution & correlation</h2>
            <Table rows={data.markets} />
            {data.correlation.length > 0 && <Table rows={data.correlation} />}
            <details>
              <summary>Notes</summary>
              <p>
                Full selected history. Correlations use days when both markets
                traded.
              </p>
            </details>
          </section>
          <section className="panel">
            <div className="section-title">
              <h2>Variant comparison</h2>
              <select
                aria-label="Comparison period"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                <option value="holdout">Holdout: Jul to Nov 2026</option>
                <option value="check">Check: Jan to Jun 2026</option>
              </select>
            </div>
            <Table
              rows={data.variants.filter((r: any) => r.period === period)}
              columns={[
                "gate",
                "model",
                "ret",
                "max_dd",
                "sharpe",
                "diff_lo",
                "diff_hi",
                "trades",
              ]}
            />
            <h3>BTC numbered models</h3>
            {data.numbered_variants.length ? (
              <Table
                rows={data.numbered_variants.filter(
                  (r: any) => r.period === period,
                )}
              />
            ) : (
              <div className="actions">
                <span className="chip alert">Not committed</span>
                <a href="/runs">Run #5 or #7</a>
              </div>
            )}
            <details>
              <summary>Notes</summary>
              <p>
                S learns each market separately. P adds cross-market pooling.
                Five-market comparisons break the 150-day gate and are
                exploratory. No holdout Sharpe improvement over BTC alone
                excludes zero.
              </p>
              <p>
                Base is shown above. #5 (model prior) and #7 (learned logistic
                estimator) are available as backtest variants; their output was
                not committed in the source.
              </p>
            </details>
          </section>
          <section className="panel">
            <h2>Calibration</h2>
            <Table rows={data.calibration} />
            <details>
              <summary>Notes</summary>
              <p>
                BTC model probability bins from the committed long-history
                reliability CSV.
              </p>
            </details>
          </section>
          <section className="panel">
            <div className="section-title">
              <h2>Trade ledger</h2>
              <div className="controls">
                <input
                  aria-label="Filter ticker or date"
                  placeholder="Ticker or date"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <select
                  aria-label="Filter side"
                  value={side}
                  onChange={(e) => setSide(e.target.value)}
                >
                  <option value="">Both sides</option>
                  <option value="1">Buy YES</option>
                  <option value="-1">Sell YES</option>
                </select>
              </div>
            </div>
            <Table
              rows={data.trades.filter(
                (t: any) =>
                  (!side || String(t.side) === side) &&
                  `${t.ticker} ${t.day}`
                    .toLowerCase()
                    .includes(search.toLowerCase()),
              )}
              columns={[
                "day",
                "market",
                "ticker",
                "H",
                "side",
                "q",
                "fill",
                "fee",
                "pnl",
              ]}
            />
          </section>
        </>
      )}
    </Shell>
  );
}
