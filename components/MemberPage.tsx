"use client";
import { useCallback, useEffect, useState } from "react";
import { Shell } from "./Lab";
import { MemberBar, SignIn, q, useMember, when } from "./member";
import { Avatar, BacktestMarks, FeedItem, Item, fullName } from "./social";

type Page = {
  member: { id: string; first_name: string | null; last_name: string | null; semester: string | null; photo_url: string | null; board: boolean; is_me: boolean };
  strategies: Extract<Item, { kind: "strategy" }>[];
  posts: Item[];
  next_cursor: string | null;
};

export default function MemberPage({ id }: { id: string }) {
  const { member, refresh } = useMember();
  const [page, setPage] = useState<Page | null>(null);
  const [missing, setMissing] = useState(false);

  const load = useCallback(() => {
    q<Page>(`members/${id}`)
      .then(setPage)
      .catch((x) => x.status === 404 && setMissing(true));
  }, [id]);
  useEffect(() => {
    if (member) load();
  }, [member, load]);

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
  if (!page) return <Shell active="Feed"><div className="loading" /></Shell>;
  const m = page.member;

  return (
    <Shell active="Feed">
      <section className="page-heading">
        <div className="profile-head">
          <a className="back" href="/feed" aria-label="Feed">‹</a>
          <Avatar person={m} size={56} />
          <h1>{fullName(m)}</h1>
          {m.board && <span className="chip signal">Board</span>}
          {m.semester && <span className="chip">{m.semester}</span>}
        </div>
        <MemberBar member={member} />
      </section>

      <h3>Strategies</h3>
      {page.strategies.length > 0 ? (
        <div className="rows published-rows" role="table" aria-label="Published strategies">
          <div className="row head" role="row">
            <span role="columnheader">Name</span>
            <span role="columnheader">Universe</span>
            <span role="columnheader">Version</span>
            <span role="columnheader">Backtest</span>
            <span role="columnheader">Published</span>
          </div>
          {page.strategies.map((s) => (
            <a className="row" role="row" key={s.id} href={`/s/${s.id}`}>
              <span role="cell" className="row-name">
                <img src="/brand/mark.svg" alt="" width={16} height={15} />
                <strong>{s.strategy.name}</strong>
              </span>
              <span role="cell" className="muted">{s.strategy.at_a_glance?.universe || s.strategy.at_a_glance?.asset_class || ""}</span>
              <span role="cell" className="num">v{s.strategy.published_version}</span>
              <span role="cell"><BacktestMarks backtest={s.backtest} /></span>
              <span role="cell" className="num muted">{when(s.at)}</span>
            </a>
          ))}
        </div>
      ) : (
        m.is_me && (
          <a className="button-link" href="/">
            Publish a strategy
          </a>
        )
      )}

      <h3>Posts</h3>
      {page.posts.length > 0 ? (
        <div className="feed">
          {page.posts.map((it) => (
            <FeedItem key={it.id} item={it} onChange={load} />
          ))}
        </div>
      ) : (
        m.is_me && (
          <a className="button-link" href="/feed">
            Post
          </a>
        )
      )}
    </Shell>
  );
}
