"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { C, Shell, Table } from "./Lab";
import { MemberBar, SignIn, q, useMember, when } from "./member";
import { Dataset, SourceMark, StatusMark, compact, day, revealPanel } from "./Backtests";

const SOURCES: [string, string, string, string][] = [
  // source, default fields, default frequency, symbol example
  ["yahoo", "close", "1d", "SPY QQQ"],
  ["coinbase", "close", "1d", "BTC-USD"],
  ["fred", "value", "1d", "DGS10"],
  ["kalshi", "yes_bid yes_ask", "1h", "KXBTCD-26DEC0917-T90999.99"],
  ["polymarket", "price", "1d", "market-slug"],
  ["upload", "pnl", "1d", "lab-btc-tail-daily"],
];
const FREQS = ["1d", "1h", "1w", "1mo", "5m", "1m"];

function PullForm({ onPulled }: { onPulled: (d: Dataset) => void }) {
  const [source, setSource] = useState("yahoo");
  const [symbols, setSymbols] = useState("");
  const [fields, setFields] = useState("close");
  const [frequency, setFrequency] = useState("1d");
  const [start, setStart] = useState("2015-01-01");
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const example = SOURCES.find((s) => s[0] === source)!;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const d = await q<Dataset>("datasets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source,
          symbols: symbols.split(/[\s,]+/).filter(Boolean),
          fields: fields.split(/[\s,]+/).filter(Boolean),
          frequency,
          start,
          end: end || null,
        }),
      });
      onPulled(d);
      setSymbols("");
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="pull-form" onSubmit={submit}>
      <select
        aria-label="Source"
        value={source}
        onChange={(e) => {
          const s = SOURCES.find((x) => x[0] === e.target.value)!;
          setSource(s[0]);
          setFields(s[1]);
          setFrequency(s[2]);
        }}
      >
        {SOURCES.map(([s]) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <input aria-label="Symbols" placeholder={example[3]} required value={symbols} onChange={(e) => setSymbols(e.target.value)} />
      <input aria-label="Fields" required value={fields} onChange={(e) => setFields(e.target.value)} />
      <select aria-label="Frequency" value={frequency} onChange={(e) => setFrequency(e.target.value)}>
        {FREQS.map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
      <input aria-label="Start" type="date" required value={start} onChange={(e) => setStart(e.target.value)} />
      <input aria-label="End" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
      <button className="primary" disabled={busy}>
        {busy ? <i className="mark busy" /> : "Pull"}
      </button>
      {err && <span className="chip loss sheet-error">{err}</span>}
    </form>
  );
}

function Preview({ d, onRefresh, busy }: { d: Dataset; onRefresh: () => void; busy: boolean }) {
  const series = Object.entries(d.sample?.series || {});
  const [col, setCol] = useState(0);
  const pick = series[Math.min(col, series.length - 1)];
  const data = (pick?.[1] || []).map(([t, v]) => ({ t: t.slice(0, 10), v }));
  const rows = (d.sample?.head || []).map((r) => Object.fromEntries((d.sample?.columns || []).map((c, i) => [c, r[i]])));
  return (
    <>
      {series.length > 1 && (
        <div className="chips">
          {series.map(([name], i) => (
            <button key={name} className="chip-button" aria-pressed={i === col} onClick={() => setCol(i)}>
              {name}
            </button>
          ))}
        </div>
      )}
      {data.length > 1 && (
        <div className="chart medium">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={C.line} vertical={false} />
              <XAxis dataKey="t" minTickGap={60} tickLine={false} axisLine={{ stroke: C.line }} />
              <YAxis width={52} tickLine={false} axisLine={false} domain={["auto", "auto"]} tickFormatter={(v) => compact(v)} />
              <Tooltip />
              <Line dataKey="v" stroke={C.blue} strokeWidth={1.5} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <dl className="kv run-kv">
        <div>
          <dt>Symbols</dt>
          <dd>{d.symbols.join(" ")}</dd>
        </div>
        <div>
          <dt>Fields</dt>
          <dd>{d.fields.join(" ")}</dd>
        </div>
        <div>
          <dt>Frequency</dt>
          <dd>{d.frequency}</dd>
        </div>
        <div>
          <dt>Rows</dt>
          <dd>{d.rows?.toLocaleString("en-US") ?? "–"}</dd>
        </div>
        <div>
          <dt>Period</dt>
          <dd>
            {day(d.first_at)} → {day(d.last_at)}
          </dd>
        </div>
        {d.pulled_at && (
          <div>
            <dt>Pulled</dt>
            <dd>{when(d.pulled_at)}</dd>
          </div>
        )}
      </dl>
      {(d.status === "failed" || d.status === "unavailable") && d.error && (
        <details className="fold" open={d.status === "failed"}>
          <summary>{d.status === "failed" ? "Error" : "Unavailable"}</summary>
          <pre className="run-failed">{d.error}</pre>
        </details>
      )}
      {d.origin === "pulled" && d.status !== "unavailable" && (
        <button className="chip-button refresh" onClick={onRefresh} disabled={busy}>
          {busy ? <i className="mark busy" /> : d.status === "failed" ? "Retry" : "Pull again"}
        </button>
      )}
      {rows.length > 0 && (
        <details className="fold" open>
          <summary>Rows</summary>
          <Table rows={rows} />
        </details>
      )}
    </>
  );
}

export default function Datasets() {
  const { member, refresh } = useMember();
  const [rows, setRows] = useState<Dataset[] | null>(null);
  const [open, setOpen] = useState<Dataset | null>(null);
  const [panel, setPanel] = useState(false);
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const opened = useRef(false);

  const reload = useCallback(() => q<Dataset[]>("datasets").then(setRows).catch(() => setRows([])), []);
  const show = useCallback(async (id: string) => {
    setPanel(true);
    revealPanel(".catalog-panel");
    try {
      setOpen(await q<Dataset>(`datasets/${id}`));
    } catch {
      setPanel(false);
    }
  }, []);

  useEffect(() => {
    if (!member) return;
    reload();
    const id = new URLSearchParams(location.search).get("open");
    if (id && !opened.current) {
      opened.current = true;
      show(id);
    }
  }, [member, reload, show]);

  async function again(d: Dataset) {
    setBusy(true);
    try {
      const r = await q<Dataset>("datasets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...d.request, refresh: true }),
      });
      await show(r.id);
      reload();
    } catch {
    } finally {
      setBusy(false);
    }
  }

  if (member === undefined) return <Shell active="Datasets"><div className="loading" /></Shell>;
  if (member === null) return <Shell active="Datasets"><SignIn onSignedIn={refresh} /></Shell>;

  return (
    <Shell active="Datasets">
      <section className="page-heading">
        <div>
          <h1>Datasets</h1>
        </div>
        <MemberBar member={member} />
      </section>
      <div className="toolbar datasets-toolbar">
        <div className="chips">
          {["yahoo", "coinbase", "fred", "kalshi", "polymarket"].map((s) => (
            <SourceMark key={s} source={s} />
          ))}
        </div>
        <div className="toolbar-actions">
          <button className="primary" aria-pressed={form} onClick={() => setForm((f) => !f)}>
            Pull
          </button>
        </div>
      </div>
      <div className={`fold-open${form ? " on" : ""}`}>
        <div>
          <PullForm
            onPulled={(d) => {
              reload();
              show(d.id);
            }}
          />
        </div>
      </div>
      <div className={`catalog${panel ? " with-panel" : ""}`}>
        <div className="rows dataset-rows">
          <div className="row head">
            <span />
            <span>Name</span>
            <span>Freq</span>
            <span className="row-end">Rows</span>
            <span>Period</span>
            <span />
            <span className="row-end">Pulled</span>
          </div>
          {(rows || []).map((d) => (
            <button key={d.id} className={`row${open?.id === d.id && panel ? " on" : ""}`} onClick={() => show(d.id)}>
              <SourceMark source={d.source} />
              <span className="row-name">
                <strong>{d.origin === "pulled" ? d.symbols.join(" ") : d.name}</strong>
                {d.origin !== "pulled" && <span className="chip">{d.origin}</span>}
                {d.origin === "pulled" && <span className="muted">{d.fields.join(" ")}</span>}
              </span>
              <span className="num">{d.frequency}</span>
              <span className="num row-end">{compact(d.rows)}</span>
              <span className="num muted">
                {day(d.first_at)} → {day(d.last_at)}
              </span>
              <StatusMark status={d.status} error={d.error} />
              <span className="num muted row-end">{when(d.pulled_at)}</span>
            </button>
          ))}
        </div>
        <aside className="catalog-panel" aria-hidden={!panel}>
          <div className="catalog-inner">
            {open ? (
              <>
                <div className="panel-head">
                  <SourceMark source={open.source} />
                  <h2>{open.name}</h2>
                  <StatusMark status={open.status} error={open.error} />
                  <button className="quiet close" onClick={() => setPanel(false)} aria-label="Close dataset">
                    ✕
                  </button>
                </div>
                <Preview d={open} onRefresh={() => again(open)} busy={busy} />
              </>
            ) : (
              <div className="loading" />
            )}
          </div>
        </aside>
      </div>
    </Shell>
  );
}
