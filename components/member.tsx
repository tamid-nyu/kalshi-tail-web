"use client";
import { useCallback, useEffect, useState } from "react";

export type Member = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  semester: string | null;
  agent: { daily_limit: number; used_today: number };
};

export const MEMBERSHIP_MAIL =
  "mailto:nyu@tamidgroup.org?subject=TAMID%20Quant%20access&body=Please%20add%20my%20email%20to%20the%20TAMID%20member%20list.";

export async function q<T = any>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`/api/member/q/${path}`, { cache: "no-store", ...init });
  const text = await r.text();
  let value: any = {};
  try {
    value = text ? JSON.parse(text) : {};
  } catch {
    value = { detail: text.slice(0, 200) };
  }
  if (!r.ok) {
    const d = value.detail;
    const err: any = Error(typeof d === "string" ? d : d?.message || `Request failed (${r.status})`);
    err.status = r.status;
    throw err;
  }
  return value;
}

export function useMember() {
  const [member, setMember] = useState<Member | null | undefined>(undefined);
  const refresh = useCallback(() => {
    q<Member>("me")
      .then(setMember)
      .catch(() => setMember(null));
  }, []);
  useEffect(refresh, [refresh]);
  return { member, refresh, setMember };
}

export function when(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function MemberBar({ member }: { member: Member }) {
  const name = [member.first_name, member.last_name].filter(Boolean).join(" ") || member.email;
  return (
    <div className="member-bar">
      <span className="member-name" title={member.email}>
        {name}
      </span>
      {member.semester && <span className="chip">{member.semester}</span>}
      <span className="chip" title="Agent runs today">
        {member.agent.used_today}/{member.agent.daily_limit}
      </span>
      <button
        className="quiet"
        onClick={async () => {
          await fetch("/api/member/sign-out", { method: "POST" });
          location.href = "/";
        }}
      >
        Sign out
      </button>
    </div>
  );
}

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; notMember?: boolean } | null>(null);

  async function post(path: string, body: object) {
    const r = await fetch(`/api/member/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const v = await r.json().catch(() => ({}));
    if (!r.ok) {
      const d = v.detail;
      throw Object.assign(Error(typeof d === "string" ? d : d?.message || "Sign-in failed"), {
        notMember: d?.code === "not_member",
      });
    }
    return v;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      if (stage === "email") {
        await post("code", { email });
        setStage("code");
      } else {
        await post("verify", { email, code });
        onSignedIn();
      }
    } catch (x: any) {
      setErr({ text: x.message, notMember: x.notMember });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sign-in">
      <img src="/brand/mark.svg" alt="" width={56} height={52} />
      <h1>Sign in</h1>
      <form onSubmit={submit}>
        <input
          type="email"
          aria-label="TAMID member email"
          placeholder="netid@stern.nyu.edu"
          autoComplete="email"
          required
          value={email}
          disabled={stage === "code"}
          onChange={(e) => setEmail(e.target.value)}
        />
        {stage === "code" && (
          <input
            className="code-input"
            aria-label="Sign-in code"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            maxLength={6}
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          />
        )}
        <button className="primary" disabled={busy}>
          {busy ? "…" : stage === "email" ? "Send code" : "Sign in"}
        </button>
        {stage === "code" && (
          <button type="button" className="quiet" onClick={() => (setStage("email"), setCode(""), setErr(null))}>
            Change email
          </button>
        )}
      </form>
      {err && (
        <div className="sign-in-error" role="alert">
          <span className="chip loss">{err.notMember ? "Not on the member list" : err.text}</span>
          {err.notMember && (
            <a className="button-link" href={MEMBERSHIP_MAIL}>
              Ask to be added
            </a>
          )}
        </div>
      )}
    </section>
  );
}
