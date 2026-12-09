"use client";
import { useEffect, useRef, useState } from "react";
import { Shell } from "./Lab";
import { MemberBar, SignIn, q, useMember, when } from "./member";

type Row = {
  id: string;
  name: string;
  status: string;
  summary: string;
  at_a_glance: Record<string, string>;
  agent_state: "done" | "unavailable" | "failed";
  version: number;
  checks: { id: string; ok: boolean }[];
  updated_at: string;
};

const ACCEPT = ".pdf,.docx,.txt,.md";

export function ChecksMark({ checks }: { checks: { id: string; ok: boolean }[] }) {
  const failed = checks.filter((c) => !c.ok).length;
  return (
    <span className={`chip ${failed ? "loss" : "gain"}`} title={checks.map((c) => `${c.id} ${c.ok ? "ok" : "failed"}`).join(", ")}>
      {failed ? `${failed} ✕` : "✓"}
    </span>
  );
}

export function AgentChip({ state }: { state: Row["agent_state"] }) {
  if (state === "done") return null;
  return <span className="chip alert">{state === "unavailable" ? "Agent offline" : "Agent failed"}</span>;
}

function OnePagerSheet({ onCreated, disabled }: { onCreated: (id: string) => void; disabled: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [err, setErr] = useState("");
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    const t = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const ready = paste ? text.trim().length >= 80 : !!file;

  async function write() {
    setBusy(true);
    setSeconds(0);
    setErr("");
    const form = new FormData();
    if (paste) form.set("text", text);
    else if (file) form.set("file", file);
    try {
      const s = await q<Row>("strategies", { method: "POST", body: form });
      onCreated(s.id);
    } catch (x: any) {
      setErr(x.message);
      setBusy(false);
    }
  }

  function take(f?: File | null) {
    if (!f) return;
    setFile(f);
    setPaste(false);
    setErr("");
  }

  return (
    <div className="sheet-column">
      <div
        className={`sheet${over ? " over" : ""}${busy ? " reading" : ""}${file || paste ? " filled" : ""}`}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files?.[0]);
        }}
      >
        <h2>One-pager</h2>
        {paste ? (
          <textarea
            aria-label="One-pager text"
            value={text}
            autoFocus
            disabled={busy}
            onChange={(e) => setText(e.target.value)}
          />
        ) : (
          <button
            type="button"
            className="sheet-body"
            aria-label="Choose a one-pager file"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {file ? (
              <span className="sheet-file">
                <strong>{file.name}</strong>
                <span className="chip">{Math.max(1, Math.round(file.size / 1024))} KB</span>
              </span>
            ) : (
              <span className="sheet-lines" aria-hidden="true">
                {Array.from({ length: 14 }, (_, i) => (
                  <i key={i} style={{ width: `${[92, 70, 84, 60, 88, 76, 40, 90, 66, 82, 74, 58, 86, 48][i]}%` }} />
                ))}
              </span>
            )}
          </button>
        )}
        <div className="sheet-kinds">
          {["PDF", "DOCX"].map((k) => (
            <button key={k} type="button" className="chip-button" disabled={busy} onClick={() => (setPaste(false), input.current?.click())}>
              {k}
            </button>
          ))}
          <button type="button" className="chip-button" aria-pressed={paste} disabled={busy} onClick={() => (setPaste(true), setFile(null))}>
            Text
          </button>
        </div>
        {busy && <span className="scan" aria-hidden="true" />}
        <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => take(e.target.files?.[0])} />
      </div>
      <div className="sheet-actions">
        <button className="primary" disabled={!ready || busy || disabled} onClick={write}>
          {busy ? `Writing ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "Write script"}
        </button>
        {err && <span className="chip loss sheet-error">{err}</span>}
      </div>
    </div>
  );
}

export default function Strategies() {
  const { member, refresh } = useMember();
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    if (member) q<Row[]>("strategies").then(setRows).catch(() => setRows([]));
  }, [member]);

  if (member === undefined) return <Shell active="Strategies"><div className="loading" /></Shell>;
  if (member === null)
    return (
      <Shell active="Strategies">
        <SignIn onSignedIn={refresh} />
      </Shell>
    );

  const limitReached = member.agent.used_today >= member.agent.daily_limit;
  return (
    <Shell active="Strategies">
      <section className="page-heading">
        <div>
          <h1>Strategies</h1>
        </div>
        <MemberBar member={member} />
      </section>
      <div className="studio">
        <OnePagerSheet disabled={limitReached} onCreated={(id) => (location.href = `/strategies/${id}`)} />
        <div className="strategy-list">
          {rows && rows.length > 0 && (
            <div className="rows" role="table" aria-label="Strategies">
              <div className="row head" role="row">
                <span role="columnheader">Name</span>
                <span role="columnheader">Universe</span>
                <span role="columnheader">Status</span>
                <span role="columnheader">Checks</span>
                <span role="columnheader">Version</span>
                <span role="columnheader">Updated</span>
              </div>
              {rows.map((r) => (
                <a className="row" role="row" key={r.id} href={`/strategies/${r.id}`}>
                  <span role="cell" className="row-name">
                    <strong>{r.name}</strong>
                    <AgentChip state={r.agent_state} />
                  </span>
                  <span role="cell" className="muted">{r.at_a_glance?.universe || r.at_a_glance?.asset_class || ""}</span>
                  <span role="cell"><span className="chip">{r.status}</span></span>
                  <span role="cell"><ChecksMark checks={r.checks} /></span>
                  <span role="cell" className="num">v{r.version}</span>
                  <span role="cell" className="num muted">{when(r.updated_at)}</span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </Shell>
  );
}
