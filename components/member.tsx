"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Member = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  semester: string | null;
  has_password?: boolean;
  must_change_password?: boolean;
  agent: { daily_limit: number; used_today: number };
};

// A session from a temporary password: every page shows only the new-password screen until it is changed.
let pendingChange = false;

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
      .then((m) => {
        pendingChange = !!m.must_change_password;
        setMember(pendingChange ? null : m);
      })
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

// The account panel sits beside the page in Shell and pushes it aside; MemberBar opens it.
export const AccountContext = createContext<{ open: (m: Member) => void }>({ open: () => {} });

export function MemberBar({ member }: { member: Member }) {
  const name = [member.first_name, member.last_name].filter(Boolean).join(" ") || member.email;
  const account = useContext(AccountContext);
  return (
    <div className="member-bar">
      <button className="member-name" title={member.email} onClick={() => account.open(member)}>
        {name}
      </button>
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

async function post(path: string, body: object) {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const v = await r.json().catch(() => ({}));
  if (!r.ok) {
    const d = v.detail;
    throw Object.assign(Error(typeof d === "string" ? d : d?.message || "Sign-in failed"), {
      code: d?.code as string | undefined,
      status: r.status,
    });
  }
  return v;
}

function PasswordFields({
  current,
  setCurrent,
  next,
  setNext,
  needCurrent,
}: {
  current: string;
  setCurrent: (v: string) => void;
  next: string;
  setNext: (v: string) => void;
  needCurrent: boolean;
}) {
  return (
    <>
      {needCurrent && (
        <input
          type="password"
          aria-label="Current password"
          placeholder="Current"
          autoComplete="current-password"
          required
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      )}
      <input
        type="password"
        aria-label="New password"
        placeholder="New"
        autoComplete="new-password"
        minLength={12}
        required
        autoFocus={!needCurrent || !!current}
        value={next}
        onChange={(e) => setNext(e.target.value)}
      />
      <span className="meter" aria-hidden="true">
        <span style={{ width: `${Math.min(100, (next.length / 12) * 100)}%` }} className={next.length >= 12 ? "full" : ""} />
      </span>
    </>
  );
}

export function AccountPanel({ member, onClose }: { member: Member; onClose: () => void }) {
  const name = [member.first_name, member.last_name].filter(Boolean).join(" ") || member.email;
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [hasPassword, setHasPassword] = useState(!!member.has_password);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setState(null);
    try {
      await post("/api/member/q/me/password", hasPassword ? { current, new: next } : { new: next });
      setState({ ok: true, text: "Saved" });
      setHasPassword(true);
      setCurrent("");
      setNext("");
    } catch (x: any) {
      setState({ ok: false, text: x.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="account-inner">
      <div className="panel-head">
        <h2 title={member.email}>{name}</h2>
        <button className="quiet close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </div>
      <h3>Password</h3>
      <form className="password-form" onSubmit={submit}>
        <PasswordFields current={current} setCurrent={setCurrent} next={next} setNext={setNext} needCurrent={hasPassword} />
        <button className="primary" disabled={busy || next.length < 12}>
          {busy ? "…" : "Save"}
        </button>
      </form>
      {state && <span className={`chip ${state.ok ? "gain" : "loss"}`}>{state.text}</span>}
    </div>
  );
}

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [mode, setMode] = useState<"code" | "password">("code");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [next, setNext] = useState("");
  const [stage, setStage] = useState<"email" | "code" | "change">(pendingChange ? "change" : "email");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; code?: string } | null>(null);

  function pick(m: "code" | "password") {
    setMode(m);
    setStage("email");
    setCode("");
    setErr(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      if (stage === "change") {
        await post("/api/member/q/me/password", { current: password, new: next });
        pendingChange = false;
        onSignedIn();
      } else if (mode === "password") {
        const v = await post("/api/member/auth/password", { email, password });
        if (v.must_change) {
          pendingChange = true;
          setStage("change");
        } else onSignedIn();
      } else if (stage === "email") {
        await post("/api/member/auth/code", { email });
        setStage("code");
      } else {
        await post("/api/member/auth/verify", { email, code });
        onSignedIn();
      }
    } catch (x: any) {
      setErr({ text: x.message, code: x.code });
    } finally {
      setBusy(false);
    }
  }

  if (stage === "change")
    return (
      <section className="sign-in">
        <img src="/brand/mark.svg" alt="" width={56} height={52} />
        <h1>New password</h1>
        <form onSubmit={submit}>
          <PasswordFields current={password} setCurrent={setPassword} next={next} setNext={setNext} needCurrent />
          <button className="primary" disabled={busy || next.length < 12}>
            {busy ? "…" : "Save"}
          </button>
          <button
            type="button"
            className="quiet"
            onClick={async () => {
              await fetch("/api/member/sign-out", { method: "POST" });
              pendingChange = false;
              location.href = "/";
            }}
          >
            Sign out
          </button>
        </form>
        {err && (
          <div className="sign-in-error" role="alert">
            <span className="chip loss">{err.text}</span>
          </div>
        )}
      </section>
    );

  return (
    <section className="sign-in">
      <img src="/brand/mark.svg" alt="" width={56} height={52} />
      <h1>Sign in</h1>
      <div className="sign-in-modes" role="group" aria-label="Sign-in method">
        <button type="button" className="chip-button" aria-pressed={mode === "code"} onClick={() => pick("code")}>
          Code
        </button>
        <button type="button" className="chip-button" aria-pressed={mode === "password"} onClick={() => pick("password")}>
          Password
        </button>
      </div>
      <form onSubmit={submit}>
        <input
          type="email"
          aria-label="TAMID member email"
          placeholder="netid@stern.nyu.edu"
          autoComplete={mode === "password" ? "username" : "email"}
          required
          value={email}
          disabled={stage === "code"}
          onChange={(e) => setEmail(e.target.value)}
        />
        {mode === "password" && (
          <input
            type="password"
            aria-label="Password"
            placeholder="Password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {mode === "code" && stage === "code" && (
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
          {busy ? "…" : mode === "code" && stage === "email" ? "Send code" : "Sign in"}
        </button>
        {mode === "code" && stage === "code" && (
          <button type="button" className="quiet" onClick={() => (setStage("email"), setCode(""), setErr(null))}>
            Change email
          </button>
        )}
      </form>
      {err && (
        <div className="sign-in-error" role="alert">
          <span className="chip loss">{err.code === "not_member" ? "Not on the member list" : err.text}</span>
          {err.code === "not_member" && (
            <a className="button-link" href={MEMBERSHIP_MAIL}>
              Ask to be added
            </a>
          )}
          {mode === "password" && (err.code === "bad_password" || err.code === "locked") && (
            <button type="button" className="button-link" onClick={() => pick("code")}>
              Code
            </button>
          )}
        </div>
      )}
    </section>
  );
}
