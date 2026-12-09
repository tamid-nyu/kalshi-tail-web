"use client";
import { useEffect, useMemo, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { Shell } from "./Lab";
import { MemberBar, SignIn, q, useMember, when } from "./member";
import { Avatar, BacktestMarks, Backtest, Comment, Comments, Person, fullName } from "./social";
import { LiveControl, LiveSection, useLive } from "./Live";
import { pct } from "./Backtests";

type Published = {
  id: string;
  name: string;
  summary: string;
  thesis: string;
  at_a_glance: Record<string, string>;
  published_version: number;
  published_at: string;
  author: Person;
  script: string;
  params: Record<string, any>;
  data_spec: Record<string, any>[];
  one_pager: { filename: string | null; kind: string | null; text: string };
  backtest: Backtest;
  is_owner: boolean;
  comments: Comment[];
};

const theme = EditorView.theme(
  {
    "&": { backgroundColor: "var(--void)", color: "#e6e6e6", height: "100%" },
    ".cm-content": { fontFamily: "var(--mono)", fontSize: "13px" },
    ".cm-gutters": { backgroundColor: "var(--void)", color: "#5c5c5c", border: "none", borderRight: "1px solid #383838" },
    "&.cm-focused": { outline: "none" },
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

export default function PublishedStrategy({ id }: { id: string }) {
  const { member, refresh } = useMember();
  const [s, setS] = useState<Published | null>(null);
  const [missing, setMissing] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const extensions = useMemo(() => [python(), theme, highlight, EditorView.editable.of(false)], []);
  const { view: live, load: loadLive } = useLive(id, !!s);

  useEffect(() => {
    if (member)
      q<Published>(`published/${id}`)
        .then(setS)
        .catch((x) => x.status === 404 && setMissing(true));
  }, [member, id]);

  if (member === undefined) return <Shell active="Feed"><div className="loading" /></Shell>;
  if (member === null) return <Shell active="Feed"><SignIn onSignedIn={refresh} /></Shell>;
  if (missing)
    return (
      <Shell active="Feed">
        <section className="page-heading">
          <div><h1>Not found</h1></div>
          <a className="button-link" href="/feed">Feed</a>
        </section>
      </Shell>
    );
  if (!s) return <Shell active="Feed"><div className="loading" /></Shell>;
  const glance = GLANCE.filter(([k]) => s.at_a_glance?.[k]);

  return (
    <Shell active="Feed">
      <section className="page-heading strategy-heading">
        <div>
          <a className="back" href="/feed" aria-label="Feed">‹</a>
          <h1 className="title-clip">{s.name}</h1>
          <span className="chip signal" title={new Date(s.published_at).toLocaleString()}>v{s.published_version}</span>
        </div>
        <MemberBar member={member} />
      </section>

      <div className="toolbar">
        <div className="toolbar-start">
          <a className="by" href={`/members/${s.author.id}`}>
            <Avatar person={s.author} size={26} />
            <strong>{fullName(s.author)}</strong>
          </a>
          <span className="muted num">{when(s.published_at)}</span>
          <BacktestMarks backtest={s.backtest} />
          {live?.connected && live.current && (
            <a className={`chip live-chip ${(live.current.metrics.total_return ?? 0) < 0 ? "loss" : "gain"}`} href="#live" title="Live since connect">
              <i className="mark ok live-dot" />
              {live.current.metrics.ticks && live.current.metrics.total_return ? pct(live.current.metrics.total_return, 2) : "Live"}
            </a>
          )}
        </div>
        <div className="toolbar-actions">
          <LiveControl view={live} onChange={loadLive} />
          {s.is_owner && (
            <a className="button-link" href={`/strategies/${s.id}`}>
              {s.backtest ? "Edit" : "Backtest"}
            </a>
          )}
          <button aria-pressed={sourceOpen} onClick={() => setSourceOpen((o) => !o)}>
            One-pager
          </button>
        </div>
      </div>

      <div className={`workbench${sourceOpen ? " with-source" : ""}`}>
        <div className="editor" aria-label="Strategy script">
          <CodeMirror value={s.script} extensions={extensions} theme="none" basicSetup={{ foldGutter: false, highlightActiveLine: false }} height="100%" />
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
            <div className="data-rows">
              {s.data_spec.map((d, i) => (
                <div className="data-row" key={i}>
                  <strong>{d.name}</strong>
                  <span className="chip">{d.source}</span>
                  <span className="num">{d.frequency}</span>
                  <span className="symbols">{(d.symbols || []).join(" ")}</span>
                  <span className="num muted">{d.start}</span>
                </div>
              ))}
            </div>
          </section>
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
          {s.thesis && (
            <details className="fold">
              <summary>Thesis</summary>
              <p>{s.thesis}</p>
            </details>
          )}
        </aside>
        <aside className="source-panel" aria-hidden={!sourceOpen}>
          <div className="source-inner">
            <h2>{s.one_pager.filename || "One-pager"}</h2>
            <pre>{s.one_pager.text}</pre>
          </div>
        </aside>
      </div>

      <LiveSection view={live} />

      <h3>Comments</h3>
      <div className="feed solo">
        <Comments base={`published/${s.id}`} initial={s.comments} />
      </div>
    </Shell>
  );
}
