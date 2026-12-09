"use client";
import { useEffect, useState } from "react";
import { Shell } from "./Lab";
import { MemberBar, SignIn, q, useMember, when } from "./member";

const MCP_URL = process.env.NEXT_PUBLIC_MCP_URL || "https://tamid-quant-mcp.vercel.app/mcp";
type Token = { id: string; name: string; created_at: string; last_used_at: string | null };

export default function McpTokens() {
  const { member, refresh } = useMember();
  const [tokens, setTokens] = useState<Token[] | null>(null);
  const [name, setName] = useState("Claude");
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState("");

  const load = () => q<Token[]>("me/tokens").then(setTokens).catch((x) => setErr(x.message));
  useEffect(() => {
    if (member) load();
  }, [member]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      const t = await q<{ token: string }>("me/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      setFresh(`${MCP_URL}/${t.token}`);
      setCopied(false);
      load();
    } catch (x: any) {
      setErr(x.message);
    }
  }

  async function revoke(id: string) {
    await q(`me/tokens/${id}`, { method: "DELETE" }).catch((x) => setErr(x.message));
    load();
  }

  if (member === undefined) return <Shell active="MCP"><div className="loading" /></Shell>;
  if (member === null) return <Shell active="MCP"><SignIn onSignedIn={refresh} /></Shell>;

  return (
    <Shell active="MCP">
      <section className="page-heading">
        <div>
          <h1>MCP</h1>
          <code className="chip">{MCP_URL}</code>
        </div>
        <MemberBar member={member} />
      </section>
      <form className="token-form" onSubmit={create}>
        <input aria-label="Token name" value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} />
        <button className="primary">Create connector URL</button>
        {err && <span className="chip loss">{err}</span>}
      </form>
      {fresh && (
        <div className="fresh-token">
          <code>{fresh}</code>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(fresh);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      {tokens && tokens.length > 0 && (
        <div className="rows token-rows" role="table" aria-label="Connector tokens">
          <div className="row head" role="row">
            <span role="columnheader">Name</span>
            <span role="columnheader">Created</span>
            <span role="columnheader">Last used</span>
            <span role="columnheader" />
          </div>
          {tokens.map((t) => (
            <div className="row" role="row" key={t.id}>
              <span role="cell"><strong>{t.name}</strong></span>
              <span role="cell" className="num muted">{when(t.created_at)}</span>
              <span role="cell" className="num muted">{t.last_used_at ? when(t.last_used_at) : "never"}</span>
              <span role="cell" className="row-end">
                <button className="quiet" onClick={() => revoke(t.id)}>Revoke</button>
              </span>
            </div>
          ))}
        </div>
      )}
    </Shell>
  );
}
