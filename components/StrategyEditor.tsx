"use client";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import CodeMirror, { ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { Shell } from "./Lab";
import { AgentChip } from "./Strategies";
import PublishButton from "./PublishButton";
import { MemberBar, SignIn, q, useMember, when } from "./member";
import { Elapsed, Run, RunDetail, RunRows, SourceMark, StatusMark, revealPanel, useRunPoll } from "./Backtests";

type Check = { id: string; ok: boolean; detail: string };
type DataItem = {
  name: string;
  source: string;
  symbols: string[];
  frequency: string;
  tradable: boolean;
  stale: boolean;
  dataset: { id: string; status: string; error: string | null; rows: number | null } | null;
  unresolved?: Unresolved[];
};
type Unresolved = {
  symbol: string | null;
  detail: string;
  candidates: { symbol: string; title?: string; opened?: string; closes?: string }[];
};
const quoted = (sym: string) => new RegExp(`(["'])${sym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\1`, "g");
const RUN_CHECKS = ["syntax", "imports", "sandbox", "entrypoint", "data", "params"];
type Strategy = {
  id: string;
  name: string;
  status: string;
  summary: string;
  thesis: string;
  at_a_glance: Record<string, string>;
  data_spec: Record<string, any>[];
  params: Record<string, any>;
  script: string;
  checks: Check[];
  review: { missing?: { section: string; detail: string }[]; assumptions?: string[]; questions?: string[] };
  source: { filename?: string; kind?: string; chars?: number };
  agent_state: "done" | "unavailable" | "failed";
  model: string | null;
  version: number;
  updated_at: string;
  published_version?: number | null;
};

const theme = EditorView.theme(
  {
    "&": { backgroundColor: "var(--void)", color: "#e6e6e6", height: "100%" },
    ".cm-content": { fontFamily: "var(--mono)", fontSize: "13px", caretColor: "#42b5e8" },
    ".cm-gutters": { backgroundColor: "var(--void)", color: "#5c5c5c", border: "none", borderRight: "1px solid #383838" },
    ".cm-activeLine": { backgroundColor: "#262626" },
    ".cm-activeLineGutter": { backgroundColor: "#262626", color: "#bdbdbd" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": { backgroundColor: "#1d3f50 !important" },
    "&.cm-focused": { outline: "none" },
    ".cm-cursor": { borderLeftColor: "#42b5e8" },
  },
  { dark: true },
);
const highlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [t.keyword, t.controlKeyword, t.definitionKeyword], color: "#42b5e8" },
    { tag: [t.string], color: "#9fd8b4" },
    { tag: [t.number, t.bool, t.null], color: "#f0a500" },
    { tag: [t.comment], color: "#6f6f6f", fontStyle: "italic" },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "#ffffff" },
    { tag: [t.definition(t.variableName)], color: "#ffffff", fontWeight: "600" },
  ]),
);

const GLANCE: [string, string][] = [
  ["asset_class", "Asset class"],
  ["strategy_type", "Type"],
  ["direction", "Direction"],
  ["holding_period", "Holding"],
  ["universe", "Universe"],
];

function Checks({ checks }: { checks: Check[] }) {
  return (
    <div className="checks">
      {checks.map((c) =>
        c.ok ? (
          <span key={c.id} className="chip gain">{c.id}</span>
        ) : (
          <details key={c.id} className="check-fail">
            <summary className="chip loss">{c.id}</summary>
            <p>{c.detail}</p>
          </details>
        ),
      )}
    </div>
  );
}

function List({ items }: { items?: string[] }) {
  if (!items?.length) return null;
  return <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

export default function StrategyEditor({ id }: { id: string }) {
  const { member, refresh } = useMember();
  const [s, setS] = useState<Strategy | null>(null);
  const [script, setScript] = useState("");
  const [name, setName] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [saving, setSaving] = useState(false);
  const [writing, setWriting] = useState(false);
  const [err, setErr] = useState("");
  const [missing, setMissing] = useState(false);
  const [panel, setPanel] = useState<"source" | "run" | null>(null);
  const sourceOpen = panel === "source";
  const lastPanel = useRef<"source" | "run">("source");
  if (panel) lastPanel.current = panel;
  const shown = panel || lastPanel.current;
  const [data, setData] = useState<DataItem[] | null>(null);
  const [pulling, setPulling] = useState(false);
  const [runs, setRuns] = useState<Run[]>([]);
  const [active, setActive] = useState<Run | null>(null);
  const [starting, setStarting] = useState(false);
  const [source, setSource] = useState<string | null>(null);
  const [versions, setVersions] = useState<any[] | null>(null);
  const [swapping, setSwapping] = useState(false);
  const cm = useRef<ReactCodeMirrorRef>(null);

  const load = useCallback(
    (v: Strategy) => {
      setS(v);
      setScript(v.script);
      setName(v.name);
    },
    [],
  );

  useEffect(() => {
    if (member)
      q<Strategy>(`strategies/${id}`)
        .then(load)
        .catch((x) => (x.status === 404 ? setMissing(true) : setErr(x.message)));
  }, [member, id, load]);

  const loadData = useCallback(() => {
    q<DataItem[]>(`strategies/${id}/data`).then(setData).catch(() => setData([]));
  }, [id]);
  useEffect(() => {
    if (!member) return;
    loadData();
    q<Run[]>(`strategies/${id}/runs`).then(setRuns).catch(() => setRuns([]));
  }, [member, id, loadData, s?.version]);

  const upsert = useCallback((r: Run) => {
    setRuns((rs) => [r, ...rs.filter((x) => x.id !== r.id)].sort((a, b) => b.created_at.localeCompare(a.created_at)));
    setActive((a) => (a && a.id === r.id ? r : a));
    if (r.status === "done" || r.status === "failed") loadData();
  }, [loadData]);
  const live = runs.find((r) => r.status === "queued" || r.status === "running") || null;
  useRunPoll(live, upsert);

  async function pullData() {
    setPulling(true);
    setErr("");
    try {
      setData(await q<DataItem[]>(`strategies/${id}/data`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }));
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setPulling(false);
    }
  }

  async function swap(old: string, next: string) {
    if (!s) return;
    setSwapping(true);
    setErr("");
    try {
      const body = { version: s.version, script: script.replace(quoted(old), (_m, mark) => mark + next + mark) };
      load(await q<Strategy>(`strategies/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
      setVersions(null);
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setSwapping(false);
    }
  }

  function reveal(sym: string | null, name: string) {
    const view = cm.current?.view;
    if (!view) return;
    const text = view.state.doc.toString();
    const m = quoted(sym || name).exec(text);
    if (!m) return;
    view.dispatch({ selection: { anchor: m.index + 1, head: m.index + m[0].length - 1 }, scrollIntoView: true });
    view.focus();
  }

  async function openRun(r: Run) {
    setActive(r);
    setPanel("run");
    revealPanel(".source-panel");
    if (r.status === "done" && !r.equity) {
      try {
        setActive(await q<Run>(`runs/${r.id}`));
      } catch {}
    }
  }

  const dirty = !!s && (script !== s.script || name.trim() !== s.name);

  const save = useCallback(async () => {
    if (!s || !dirty || saving) return;
    setSaving(true);
    setErr("");
    try {
      const body: Record<string, unknown> = { version: s.version };
      if (script !== s.script) body.script = script;
      if (name.trim() !== s.name) body.name = name.trim();
      load(await q<Strategy>(`strategies/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
      setVersions(null);
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setSaving(false);
    }
  }, [s, dirty, saving, script, name, id, load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  async function rewrite() {
    setWriting(true);
    setErr("");
    try {
      load(await q<Strategy>(`strategies/${id}/write`, { method: "POST" }));
      refresh();
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setWriting(false);
    }
  }

  async function startRun() {
    if (!s) return;
    setStarting(true);
    setErr("");
    try {
      if (dirty) await save();
      const r = await q<Run>(`strategies/${id}/runs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      upsert(r);
      setActive(r);
      setPanel("run");
      revealPanel(".source-panel");
      loadData();
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setStarting(false);
    }
  }

  function toggleSource() {
    setPanel((p) => (p === "source" ? null : "source"));
    if (source === null) q<{ text: string }>(`strategies/${id}/source`).then((v) => setSource(v.text)).catch(() => setSource(""));
  }

  const extensions = useMemo(() => [python(), theme, highlight], []);

  if (member === undefined) return <Shell active="Strategies"><div className="loading" /></Shell>;
  if (member === null) return <Shell active="Strategies"><SignIn onSignedIn={refresh} /></Shell>;
  if (missing)
    return (
      <Shell active="Strategies">
        <section className="page-heading">
          <div><h1>Not found</h1></div>
          <a className="button-link" href="/">Strategies</a>
        </section>
      </Shell>
    );
  if (!s) return <Shell active="Strategies"><div className="loading" /></Shell>;

  const glance = GLANCE.filter(([k]) => s.at_a_glance?.[k]);
  const review = s.review || {};
  const reviewCount = (review.missing?.length || 0) + (review.assumptions?.length || 0) + (review.questions?.length || 0);

  return (
    <Shell active="Strategies">
      <section className="page-heading strategy-heading">
        <div>
          <a className="back" href="/" aria-label="All strategies">
            ‹
          </a>
          {editingName ? (
            <input
              className="name-input"
              aria-label="Strategy name"
              autoFocus
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setEditingName(false)}
              onKeyDown={(e) => e.key === "Enter" && setEditingName(false)}
            />
          ) : (
            <h1 className="editable" onClick={() => setEditingName(true)} title="Rename">
              {name}
            </h1>
          )}
          <span className="chip">{s.status}</span>
          <span className="chip" title={`Updated ${when(s.updated_at)}`}>v{s.version}</span>
          <AgentChip state={s.agent_state} />
        </div>
        <MemberBar member={member} />
      </section>

      <div className="toolbar">
        <Checks checks={s.checks} />
        <div className="toolbar-actions">
          {err && <span className="chip loss">{err}</span>}
          {s.agent_state !== "done" && (
            <button className="primary" onClick={rewrite} disabled={writing}>
              {writing ? "Writing…" : "Write script"}
            </button>
          )}
          <PublishButton id={id} status={s.status} version={s.version} publishedVersion={s.published_version} dirty={dirty} onChange={(v) => setS((x) => x && { ...x, ...v })} />
          <button aria-pressed={sourceOpen} onClick={toggleSource}>
            One-pager
          </button>
          <button
            className="primary"
            onClick={startRun}
            disabled={starting || !!live || s.checks.some((c) => RUN_CHECKS.includes(c.id) && !c.ok)}
          >
            {live ? <Elapsed from={live.started_at || live.created_at} /> : starting ? "Run…" : "Run"}
          </button>
          <button className="primary" onClick={save} disabled={!dirty || saving}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      <div className={`workbench${panel === "source" ? " with-source" : panel === "run" && active ? " with-run" : ""}`}>
        <div className="editor" aria-label="Strategy script">
          <CodeMirror
            ref={cm}
            value={script}
            onChange={setScript}
            extensions={extensions}
            theme="none"
            basicSetup={{ foldGutter: false, highlightActiveLine: true }}
            height="100%"
          />
        </div>
        <aside className="facts">
          {s.summary && <h2 className="summary">{s.summary}</h2>}
          {glance.length > 0 && (
            <section>
              <h3>At a glance</h3>
              <dl className="kv">
                {glance.map(([k, label]) => (
                  <div key={k}>
                    <dt>{label}</dt>
                    <dd>{s.at_a_glance[k]}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <section>
            <h3>Data</h3>
            <div className="data-rows with-status">
              {s.data_spec.map((d, i) => {
                const item = data?.find((x) => x.name === d.name);
                const ds = item?.dataset;
                const bad = ds?.status === "ready" ? [] : item?.unresolved || [];
                const swaps = bad.filter((u) => u.symbol && u.candidates?.length);
                return (
                  <Fragment key={i}>
                    <div className={`data-row${swaps.length ? " has-swap" : ""}`}>
                      <SourceMark source={d.source} />
                      <strong>{d.name}</strong>
                      <span className="num">{d.frequency}</span>
                      <span className="symbols">
                        {(d.symbols || []).map((x: string, j: number) => (
                          <span key={j} className={bad.some((u) => u.symbol === x) ? "symbol-missing" : undefined}>
                            {j ? " " : ""}
                            {x}
                          </span>
                        ))}
                      </span>
                      <span className="num muted">{d.start}</span>
                      <span className="data-state">
                        {bad.length ? (
                          <button
                            className="mark-button"
                            aria-label={`${d.name} in the script`}
                            title={bad.map((u) => `${u.symbol || d.name}: ${u.detail}`).join("\n")}
                            onClick={() => reveal(bad[0].symbol, d.name)}
                          >
                            <StatusMark status="failed" />
                          </button>
                        ) : ds && ds.status === "ready" && !item?.stale ? (
                          <a href={`/datasets?open=${ds.id}`} aria-label={`${d.name} in the catalog`}>
                            <StatusMark status="ready" />
                          </a>
                        ) : ds && ds.status === "unavailable" ? (
                          <StatusMark status="unavailable" error={ds.error} />
                        ) : data === null ? null : (
                          <button className="chip-button" onClick={pullData} disabled={pulling} title={ds?.error || undefined}>
                            {pulling ? <i className="mark busy" /> : ds?.status === "failed" ? "Retry" : "Pull"}
                          </button>
                        )}
                      </span>
                    </div>
                    {swaps.length > 0 && (
                      <div className="swap-row">
                        {swaps.map((u) => (
                          <span className="swap" key={u.symbol}>
                            <s>{u.symbol}</s>
                            <span aria-hidden="true">→</span>
                            {u.candidates.map((c) => (
                              <button
                                key={c.symbol}
                                className="chip-button"
                                title={[c.title, c.opened && `${c.opened} – ${c.closes || ""}`].filter(Boolean).join(" · ")}
                                disabled={swapping || dirty}
                                onClick={() => swap(u.symbol!, c.symbol)}
                              >
                                {c.symbol}
                              </button>
                            ))}
                          </span>
                        ))}
                      </div>
                    )}
                  </Fragment>
                );
              })}
            </div>
          </section>
          {runs.length > 0 && (
            <section>
              <h3>Runs</h3>
              <RunRows runs={runs} active={panel === "run" ? active?.id || null : null} onOpen={openRun} />
            </section>
          )}
          {Object.keys(s.params || {}).length > 0 && (
            <section>
              <h3>Params</h3>
              <dl className="kv">
                {Object.entries(s.params).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd className="num">{Array.isArray(v) ? v.join(", ") : String(v)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {reviewCount > 0 && (
            <details className="fold">
              <summary>Review</summary>
              {review.missing?.length ? (
                <>
                  <h3>Missing from the one-pager</h3>
                  <ul>{review.missing.map((m, i) => <li key={i}><strong>{m.section}</strong> {m.detail}</li>)}</ul>
                </>
              ) : null}
              {review.assumptions?.length ? (<><h3>Assumed</h3><List items={review.assumptions} /></>) : null}
              {review.questions?.length ? (<><h3>Open questions</h3><List items={review.questions} /></>) : null}
            </details>
          )}
          {s.thesis && (
            <details className="fold">
              <summary>Thesis</summary>
              <p>{s.thesis}</p>
            </details>
          )}
          <details
            className="fold"
            onToggle={(e) => {
              if ((e.target as HTMLDetailsElement).open && versions === null)
                q<any[]>(`strategies/${id}/versions`).then(setVersions).catch(() => setVersions([]));
            }}
          >
            <summary>Versions</summary>
            <div className="data-rows">
              {(versions || []).map((v) => (
                <div className="data-row version-row" key={v.version}>
                  <strong>v{v.version}</strong>
                  <span className="chip">{v.origin}</span>
                  <span>{[v.first_name, v.last_name].filter(Boolean).join(" ")}</span>
                  <span className="num muted">{when(v.created_at)}</span>
                </div>
              ))}
            </div>
          </details>
        </aside>
        <aside className="source-panel" aria-hidden={!panel}>
          {shown === "run" && active ? (
            <div className="source-inner run-inner">
              <RunDetail run={active} onClose={() => setPanel(null)} />
            </div>
          ) : (
            <div className="source-inner">
              <h2>{s.source?.filename || "One-pager"}</h2>
              <pre>{source ?? ""}</pre>
            </div>
          )}
        </aside>
      </div>
    </Shell>
  );
}
