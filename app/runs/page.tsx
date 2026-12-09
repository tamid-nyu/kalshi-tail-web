"use client";
import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { API, C, Shell, Table, money } from "../../components/Lab";
import { response } from "../../components/client";
type Params = {
  markets: string[];
  cap: number;
  k: number;
  C: number;
  slip: number;
  q_max: number;
  estimator: string;
  start: string;
  end: string;
  variant: string;
  upload_id: string;
  min_history_days: number;
};
export default function Runs() {
  const [params, setParams] = useState<Params>({
    markets: ["BTC"],
    cap: 3,
    k: 1,
    C: 3,
    slip: 2,
    q_max: 50,
    estimator: "S",
    start: "",
    end: "2026-11-11",
    variant: "base",
    upload_id: "",
    min_history_days: 150,
  });
  const [markets, setMarkets] = useState<any[]>([]);
  const [uploads, setUploads] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [selected, setSelected] = useState("");
  const [run, setRun] = useState<any>();
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [comparison, setComparison] = useState<any>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  function field(key: keyof Params, value: any) {
    setParams((p) => ({ ...p, [key]: value }));
  }
  async function refresh() {
    try {
      const [m, u, r] = await Promise.all([
        fetch(API + "/strategies/kalshi-tail/markets").then(response),
        fetch(API + "/uploads").then(response),
        fetch(API + "/strategies/kalshi-tail/runs").then(response),
      ]);
      setMarkets(m);
      setUploads(u.filter((d: any) => d.kind === "observations"));
      setRuns(r);
    } catch (e) {
      setMessage(String(e));
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    if (selected)
      fetch(API + "/strategies/kalshi-tail/runs/" + selected)
        .then(response)
        .then(setRun)
        .catch((e) => setMessage(String(e)));
  }, [selected]);
  async function create() {
    setBusy(true);
    setMessage(
      "Running the original walk-forward engine. Results and input provenance will be saved.",
    );
    try {
      const body = {
        ...params,
        cap: params.cap / 100,
        C: params.C / 100,
        slip: params.slip / 100,
        start: params.start || null,
        end: params.end || null,
        upload_id: params.upload_id || null,
      };
      const r = await fetch("/api/lab/strategies/kalshi-tail/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then(response);
      setRun(r);
      setSelected(r.id);
      const held = r.result?.forward_rows_held_back ?? 0;
      setMessage(
        `Completed: ${r.summary.trades} trades, ${money(r.summary.pnl)} P&L.` +
          (held
            ? ` ${held} forward observations were held back (V2/V3 forward results open May 12, 2027).`
            : ""),
      );
      await refresh();
    } catch (e) {
      setMessage(String(e));
      await refresh();
    } finally {
      setBusy(false);
    }
  }
  async function compare() {
    setMessage("Loading comparison…");
    try {
      setComparison(
        await fetch(
          `${API}/strategies/kalshi-tail/compare?left=${left}&right=${right}`,
        ).then(response),
      );
      setMessage("Comparison loaded.");
    } catch (e) {
      setMessage(String(e));
    }
  }
  const compareData: Record<string, any> = {};
  if (comparison) {
    for (const d of comparison.left.result?.daily || [])
      compareData[d.day] = { day: d.day, left: d.equity };
    for (const d of comparison.right.result?.daily || [])
      compareData[d.day] = {
        ...compareData[d.day],
        day: d.day,
        right: d.equity,
      };
  }
  return (
    <Shell active="Backtests">
      <section className="page-heading">
        <div>
          <h1>Backtests</h1>
          <span className="chip">Walk-forward engine</span>
        </div>
      </section>
      <section className="panel">
        <h2>Run settings</h2>
        <fieldset>
          <legend>Markets</legend>
          <div className="market-options">
            {markets.map((m) => (
              <label key={m.key}>
                <input
                  type="checkbox"
                  checked={params.markets.includes(m.key)}
                  onChange={(e) =>
                    field(
                      "markets",
                      e.target.checked
                        ? [...params.markets, m.key]
                        : params.markets.filter((k) => k !== m.key),
                    )
                  }
                />
                <span>
                  {m.key}
                  <span className="chips">
                    <span className="chip">{m.expiry_days}d</span>
                    <span className={"chip " + (m.history_gate ? "signal" : "alert")}>
                      {m.history_gate ? "Gate passed" : "Below gate"}
                    </span>
                    {!m.frozen && <span className="chip">Exploratory</span>}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="form-grid">
          {[
            ["cap", "Per-market cap c (%)", 0.1, 20, 0.1],
            ["k", "Worst markets k", 1, 7, 1],
            ["C", "Combined cap C (%)", 0.1, 50, 0.1],
            ["slip", "Slippage buffer (%)", 0, 20, 0.1],
            ["q_max", "Maximum contracts per order", 1, 1000, 1],
            ["min_history_days", "Minimum history days", 30, 1000, 1],
          ].map(([key, label, min, max, step]) => (
            <label key={String(key)}>
              {label}
              <input
                type="number"
                min={Number(min)}
                max={Number(max)}
                step={Number(step)}
                value={Number(params[key as keyof Params])}
                onChange={(e) =>
                  field(key as keyof Params, Number(e.target.value))
                }
              />
            </label>
          ))}
          <label>
            Estimator
            <select
              value={params.estimator}
              onChange={(e) => field("estimator", e.target.value)}
            >
              <option value="S">S · separate learning</option>
              <option value="P">P · partial pooling</option>
              <option value="V2">V2 · predictor v2 (pooled logistic, F1)</option>
              <option value="V3">V3 · predictor v3 (v2 + P blend)</option>
            </select>
          </label>
          <label>
            Variant
            <select
              value={params.variant}
              onChange={(e) => field("variant", e.target.value)}
            >
              <option value="base">Base · multi-market engine</option>
              <option value="#5">#5 · BTC model prior</option>
              <option value="#7">#7 · BTC learned logistic</option>
            </select>
          </label>
          <label>
            Additional observation dataset
            <select
              value={params.upload_id}
              onChange={(e) => field("upload_id", e.target.value)}
            >
              <option value="">Stored observations only</option>
              {uploads.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} · {u.rows} rows
                </option>
              ))}
            </select>
          </label>
          <label>
            Report from
            <input
              type="date"
              value={params.start}
              onChange={(e) => field("start", e.target.value)}
            />
          </label>
          <label>
            Report through
            <input
              type="date"
              value={params.end}
              onChange={(e) => field("end", e.target.value)}
            />
          </label>
        </div>
        <details>
          <summary>Rules</summary>
          <p>
            The default is the committed BTC baseline through November 11.
            Earlier observations always train the estimator; the start date
            only changes the reported window. Caps and slippage are percentages
            of bankroll and price, respectively.
          </p>
          <p>
            A history threshold below 150 days is exploratory. #5 and #7 require
            BTC alone, estimator S, k = 1, C = c, and complete model
            probabilities. Markets with missing history produce a validation
            error. V2 and V3 are frozen for a forward verdict read on or after
            May 12, 2027; until then their runs stop at November 11, 2026.
          </p>
        </details>
        <div className="actions result">
        <button
          className="primary"
          disabled={busy || !params.markets.length}
          onClick={create}
        >
          {busy ? "Running backtest…" : "Run backtest"}
        </button>
        </div>
        <p role="status" className="result">
          {message}
        </p>
      </section>
      <section className="panel">
        <div className="section-title">
          <h2>Saved runs</h2>
          <button onClick={refresh}>Refresh</button>
        </div>
        {runs.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Created",
                    "Markets / model",
                    "Status",
                    "Trades",
                    "P&L",
                    "Details",
                  ].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td>{r.created}</td>
                    <td>
                      {r.parameters.markets.join(", ")} ·{" "}
                      {r.parameters.estimator} · {r.parameters.variant}
                    </td>
                    <td>{r.status}</td>
                    <td>{r.summary?.trades ?? ""}</td>
                    <td>{r.summary ? money(r.summary.pnl) : ""}</td>
                    <td>
                      <button onClick={() => setSelected(r.id)}>
                        Open run
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <span className="chip">No runs</span>
        )}
      </section>
      {run && (
        <section className="panel">
          <div className="section-title">
            <h2>Run {run.id.slice(0, 8)}</h2>
            <span
              className={
                "chip " +
                (run.status === "completed"
                  ? "signal"
                  : run.status === "failed"
                    ? "loss"
                    : "alert")
              }
            >
              {run.status}
            </span>
          </div>
          {run.error && (
            <pre role="alert">{JSON.stringify(run.error, null, 2)}</pre>
          )}
          {run.result && (
            <>
              <div className="stats four">
                {[
                  ["Net P&L", money(run.result.summary.pnl)],
                  ["Return", run.result.summary.return_pct.toFixed(3) + "%"],
                  [
                    "Max drawdown",
                    run.result.summary.max_drawdown_pct.toFixed(3) + "%",
                  ],
                  ["Trades", run.result.summary.trades],
                ].map(([l, v]) => (
                  <div key={l}>
                    <span>{l}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <div className="chart">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={run.result.daily}>
                    <XAxis dataKey="day" minTickGap={90} />
                    <YAxis domain={["auto", "auto"]} />
                    <Tooltip />
                    <CartesianGrid vertical={false} stroke={C.line} />
                    <Line
                      dataKey="equity"
                      name="Account value"
                      stroke={C.blue}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="chips">
                <span className="chip">{run.result.engine}</span>
                <span className="chip">
                  src {run.result.source_commit.slice(0, 12)}
                </span>
                {run.result.warning && (
                  <span className="chip alert">Warning</span>
                )}
              </div>
              {run.result.warning && (
                <details>
                  <summary>Warning</summary>
                  <p>{run.result.warning}</p>
                </details>
              )}
              <details>
                <summary>Provenance</summary>
                <p className="provenance">
                  Ordered input SHA-256: {run.result.input_sha256}
                </p>
              </details>
              <details>
                <summary>Parameters</summary>
                <pre>{JSON.stringify(run.parameters, null, 2)}</pre>
              </details>
              <details>
                <summary>Trades</summary>
                <Table
                  rows={run.result.trades}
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
              </details>
              <details>
                <summary>Daily P&L and risk</summary>
                <Table rows={run.result.daily} />
              </details>
            </>
          )}
        </section>
      )}
      <section className="panel">
        <h2>Compare two runs</h2>
        <div className="form-grid">
          {[
            ["Left run", left, setLeft],
            ["Right run", right, setRight],
          ].map(([label, value, setter]: any) => (
            <label key={label}>
              {label}
              <select value={value} onChange={(e) => setter(e.target.value)}>
                <option value="">Select a completed run</option>
                {runs
                  .filter((r) => r.status === "completed")
                  .map((r) => (
                    <option value={r.id} key={r.id}>
                      {r.id.slice(0, 8)} · {r.parameters.markets.join(",")} ·{" "}
                      {r.parameters.estimator} · {money(r.summary.pnl)}
                    </option>
                  ))}
              </select>
            </label>
          ))}
        </div>
        <button className="primary" disabled={!left || !right} onClick={compare}>
          Compare runs
        </button>
        {comparison && (
          <>
            <dl className="kv">
              <dt>Right − left P&L</dt>
              <dd
                className={
                  comparison.pnl_difference > 0
                    ? "gain"
                    : comparison.pnl_difference < 0
                      ? "loss"
                      : undefined
                }
              >
                {money(comparison.pnl_difference)}
              </dd>
            </dl>
            <div className="two-col">
              {[
                ["Left", comparison.left],
                ["Right", comparison.right],
              ].map(([label, r]: any) => (
                <div key={label}>
                  <h3>
                    {label}: {r.id.slice(0, 8)}
                  </h3>
                  <Table rows={[r.result.summary]} />
                  <pre>{JSON.stringify(r.parameters, null, 2)}</pre>
                </div>
              ))}
            </div>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={Object.values(compareData).sort((a, b) =>
                    a.day.localeCompare(b.day),
                  )}
                >
                  <XAxis dataKey="day" minTickGap={80} />
                  <YAxis domain={["auto", "auto"]} />
                  <Tooltip />
                  <Line
                    name="Left account value"
                    dataKey="left"
                    stroke={C.blue}
                    dot={false}
                  />
                  <Line
                    name="Right account value"
                    dataKey="right"
                    stroke={C.white}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <details>
              <summary>Notes</summary>
              <p>
                Curves use each run’s reported window. Compare matching dates
                and inputs for a meaningful result.
              </p>
            </details>
          </>
        )}
      </section>
    </Shell>
  );
}
