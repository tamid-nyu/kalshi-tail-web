"use client";
import { Fragment, useCallback, useEffect, useState } from "react";
import { q, when } from "./member";

export type Person = { id: string; first_name: string | null; last_name: string | null; photo_url: string | null; board: boolean };
export type Backtest = { id?: string; metrics?: Record<string, any>; strategy_version?: number; finished_at?: string } | null;
export type Comment = {
  id: string;
  author: Person;
  body: string;
  at: string;
  edited_at: string | null;
  hidden: boolean;
  can_edit: boolean;
  can_hide: boolean;
};
export type Item =
  | {
      kind: "strategy";
      id: string;
      at: string;
      author: Person;
      strategy: { id: string; name: string; summary: string; at_a_glance: Record<string, string>; published_version: number };
      backtest: Backtest;
      comment_count: number;
    }
  | {
      kind: "post";
      id: string;
      at: string;
      author: Person;
      body: string;
      edited_at: string | null;
      hidden: boolean;
      strategy: { id: string; name: string } | null;
      comment_count: number;
      can_edit: boolean;
      can_hide: boolean;
    };

export const fullName = (p: { first_name: string | null; last_name: string | null }) =>
  [p.first_name, p.last_name].filter(Boolean).join(" ") || "Member";

export function Avatar({ person, size = 36 }: { person: { first_name: string | null; last_name: string | null; photo_url: string | null }; size?: number }) {
  const initials = ((person.first_name || "?")[0] + (person.last_name || "")[0] || "").toUpperCase();
  return person.photo_url ? (
    <img className="avatar" src={person.photo_url} alt="" width={size} height={size} style={{ width: size, height: size }} />
  ) : (
    <span className="avatar initials" aria-hidden="true" style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>
      {initials}
    </span>
  );
}

/** Pull a number out of slice 2's metrics, which may be a bare value or {value, ci}. */
function metric(m: Record<string, any> | undefined, ...keys: string[]): number | null {
  for (const k of keys) {
    const v = m?.[k];
    const n = typeof v === "number" ? v : typeof v?.value === "number" ? v.value : typeof v?.point === "number" ? v.point : null;
    if (n !== null && Number.isFinite(n)) return n;
  }
  return null;
}
const pct = (v: number) => `${v > 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;

export function BacktestMarks({ backtest }: { backtest: Backtest }) {
  const m = backtest?.metrics;
  if (!m) return null;
  const sharpe = metric(m, "sharpe", "sharpe_ratio");
  const ret = metric(m, "total_return", "return");
  const dd = metric(m, "max_drawdown", "max_dd");
  return (
    <span className="marks">
      {sharpe !== null && (
        <span className={`chip ${sharpe > 0 ? "gain" : "loss"}`} title="Sharpe">
          SR {sharpe.toFixed(2)}
        </span>
      )}
      {ret !== null && <span className={`chip ${ret >= 0 ? "gain" : "loss"}`} title="Total return">{pct(ret)}</span>}
      {dd !== null && <span className="chip loss" title="Max drawdown">DD {pct(-Math.abs(dd))}</span>}
    </span>
  );
}

const URL_RE = /(https?:\/\/[^\s<>"')]+)/g;
export function Linked({ text }: { text: string }) {
  return (
    <>
      {text.split(URL_RE).map((part, i) =>
        i % 2 ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow">
            {part}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function CommentIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M1.5 2h11v7.5H6L3 12V9.5H1.5z" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function Editor({
  initial = "",
  max,
  label,
  action,
  onSubmit,
  onCancel,
  extra,
}: {
  initial?: string;
  max: number;
  label: string;
  action: string;
  onSubmit: (body: string) => Promise<void>;
  onCancel?: () => void;
  extra?: React.ReactNode;
}) {
  const [body, setBody] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setErr("");
    try {
      await onSubmit(body.trim());
      setBody("");
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="composer" onSubmit={submit}>
      <textarea aria-label={label} value={body} maxLength={max} rows={body.length > 120 ? 5 : 2} onChange={(e) => setBody(e.target.value)} />
      <div className="composer-actions">
        {extra}
        {err && <span className="chip loss">{err}</span>}
        {onCancel && (
          <button type="button" className="quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button className="primary" disabled={busy || !body.trim()}>
          {busy ? "…" : action}
        </button>
      </div>
    </form>
  );
}

function Actions({
  canEdit,
  canHide,
  hidden,
  onEdit,
  onDelete,
  onHide,
}: {
  canEdit: boolean;
  canHide: boolean;
  hidden: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onHide: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      {canEdit && (
        <button className="quiet small" onClick={onEdit}>
          Edit
        </button>
      )}
      {canEdit &&
        (confirm ? (
          <button className="quiet small danger" onClick={onDelete} onBlur={() => setConfirm(false)} autoFocus>
            Delete?
          </button>
        ) : (
          <button className="quiet small" onClick={() => setConfirm(true)}>
            Delete
          </button>
        ))}
      {canHide && (
        <button className="quiet small" onClick={onHide}>
          {hidden ? "Unhide" : "Hide"}
        </button>
      )}
    </>
  );
}

function CommentRow({ c, onChange }: { c: Comment; onChange: () => void }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className={`comment${c.hidden ? " is-hidden" : ""}`}>
      <a href={`/members/${c.author.id}`} className="comment-avatar">
        <Avatar person={c.author} size={26} />
      </a>
      <div className="comment-body">
        <div className="byline">
          <a href={`/members/${c.author.id}`} className="author">
            {fullName(c.author)}
          </a>
          <span className="muted num">{when(c.at)}</span>
          {c.edited_at && <span className="chip" title={when(c.edited_at)}>Edited</span>}
          {c.hidden && <span className="chip alert">Hidden</span>}
          <span className="item-actions">
            <Actions
              canEdit={c.can_edit}
              canHide={c.can_hide}
              hidden={c.hidden}
              onEdit={() => setEditing(true)}
              onDelete={() => q(`comments/${c.id}`, { method: "DELETE" }).then(onChange)}
              onHide={() => q(`comments/${c.id}/${c.hidden ? "unhide" : "hide"}`, { method: "POST" }).then(onChange)}
            />
          </span>
        </div>
        {editing ? (
          <Editor
            initial={c.body}
            max={2000}
            label="Comment"
            action="Save"
            onCancel={() => setEditing(false)}
            onSubmit={async (body) => {
              await q(`comments/${c.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
              setEditing(false);
              onChange();
            }}
          />
        ) : (
          <p className="text">
            <Linked text={c.body} />
          </p>
        )}
      </div>
    </div>
  );
}

/** Comments on a post (`posts/<id>`) or a published strategy (`published/<id>`). */
export function Comments({ base, initial, onCount }: { base: string; initial?: Comment[]; onCount?: (n: number) => void }) {
  const [rows, setRows] = useState<Comment[] | null>(initial ?? null);
  const load = useCallback(() => {
    q<Comment[]>(`${base}/comments`)
      .then((r) => (setRows(r), onCount?.(r.filter((c) => !c.hidden).length)))
      .catch(() => setRows([]));
  }, [base, onCount]);
  useEffect(() => {
    if (!initial) load();
  }, [initial, load]);
  return (
    <div className="comments">
      {(rows || []).map((c) => (
        <CommentRow key={c.id} c={c} onChange={load} />
      ))}
      <Editor
        max={2000}
        label="Comment"
        action="Comment"
        onSubmit={async (body) => {
          await q(`${base}/comments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
          load();
        }}
      />
    </div>
  );
}

/** Folds open and shut by animating its row height; nothing below jumps. */
export function Fold({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div className={`fold-panel${open ? " open" : ""}`} aria-hidden={!open}>
      <div>{children}</div>
    </div>
  );
}

export function FeedItem({ item, onChange }: { item: Item; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const [count, setCount] = useState(item.comment_count);
  const [editing, setEditing] = useState(false);
  const base = item.kind === "post" ? `posts/${item.id}` : `published/${item.id}`;
  const onCount = useCallback((n: number) => setCount(n), []);
  return (
    <article className={`feed-row${item.kind === "post" && item.hidden ? " is-hidden" : ""}`}>
      <a href={`/members/${item.author.id}`} className="feed-avatar" aria-label={fullName(item.author)}>
        <Avatar person={item.author} />
      </a>
      <div className="feed-main">
        <div className="byline">
          <a href={`/members/${item.author.id}`} className="author">
            {fullName(item.author)}
          </a>
          {item.author.board && <span className="chip signal">Board</span>}
          {item.kind === "post" && item.hidden && <span className="chip alert">Hidden</span>}
        </div>
        {item.kind === "strategy" ? (
          <a className="strategy-card" href={`/s/${item.strategy.id}`}>
            <img src="/brand/mark.svg" alt="" width={22} height={20} />
            <strong>{item.strategy.name}</strong>
            <span className="chip">v{item.strategy.published_version}</span>
            <BacktestMarks backtest={item.backtest} />
          </a>
        ) : editing ? (
          <Editor
            initial={item.body}
            max={4000}
            label="Post"
            action="Save"
            onCancel={() => setEditing(false)}
            onSubmit={async (body) => {
              await q(`posts/${item.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
              setEditing(false);
              onChange();
            }}
          />
        ) : (
          <>
            <p className="text">
              <Linked text={item.body} />
            </p>
            {item.strategy && (
              <a className="strategy-card small" href={`/s/${item.strategy.id}`}>
                <img src="/brand/mark.svg" alt="" width={16} height={15} />
                <strong>{item.strategy.name}</strong>
              </a>
            )}
          </>
        )}
        <div className="item-bar">
          <button
            className={`quiet small comment-toggle${open ? " on" : ""}`}
            aria-expanded={open}
            aria-label="Comments"
            onClick={() => (setOpen(!open), setSeen(true))}
          >
            <CommentIcon />
            {count > 0 && <span className="num">{count}</span>}
          </button>
          {item.kind === "post" && (
            <Actions
              canEdit={item.can_edit}
              canHide={item.can_hide}
              hidden={item.hidden}
              onEdit={() => setEditing(true)}
              onDelete={() => q(`posts/${item.id}`, { method: "DELETE" }).then(onChange)}
              onHide={() => q(`posts/${item.id}/${item.hidden ? "unhide" : "hide"}`, { method: "POST" }).then(onChange)}
            />
          )}
        </div>
        <Fold open={open}>{seen && <Comments base={base} onCount={onCount} />}</Fold>
      </div>
      <time className="feed-when num muted" dateTime={item.at} title={new Date(item.at).toLocaleString()}>
        {when(item.at)}
      </time>
    </article>
  );
}

export function PostComposer({
  viewer,
  strategies,
  onPosted,
}: {
  viewer: { first_name: string | null; last_name: string | null; photo_url: string | null };
  strategies: { id: string; name: string }[];
  onPosted: () => void;
}) {
  const [about, setAbout] = useState("");
  return (
    <div className="feed-row composer-row">
      <span className="feed-avatar">
        <Avatar person={viewer} />
      </span>
      <div className="feed-main">
        <Editor
          max={4000}
          label="Post"
          action="Post"
          extra={
            strategies.length > 0 && (
              <select aria-label="About a strategy" value={about} onChange={(e) => setAbout(e.target.value)}>
                <option value="">—</option>
                {strategies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )
          }
          onSubmit={async (body) => {
            await q("posts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(about ? { body, strategy_id: about } : { body }),
            });
            setAbout("");
            onPosted();
          }}
        />
      </div>
      <span />
    </div>
  );
}
