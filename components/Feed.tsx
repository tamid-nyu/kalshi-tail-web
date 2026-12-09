"use client";
import { useCallback, useEffect, useState } from "react";
import { Shell } from "./Lab";
import { MemberBar, SignIn, q, useMember } from "./member";
import { FeedItem, Item, PostComposer } from "./social";

type Feed = { items: Item[]; next_cursor: string | null; viewer: { id: string; is_board: boolean; photo_url: string | null } };

export default function FeedPage() {
  const { member, refresh } = useMember();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [mine, setMine] = useState<{ id: string; name: string }[]>([]);
  const [more, setMore] = useState(false);

  const load = useCallback(() => {
    q<Feed>("feed").then(setFeed).catch(() => setFeed({ items: [], next_cursor: null, viewer: { id: "", is_board: false, photo_url: null } }));
  }, []);

  useEffect(() => {
    if (!member) return;
    load();
    q<{ id: string; name: string; status: string }[]>("strategies")
      .then((r) => setMine(r.filter((s) => s.status === "published")))
      .catch(() => setMine([]));
  }, [member, load]);

  async function older() {
    if (!feed?.next_cursor) return;
    setMore(true);
    try {
      const next = await q<Feed>(`feed?cursor=${encodeURIComponent(feed.next_cursor)}`);
      setFeed({ ...next, items: [...feed.items, ...next.items] });
    } finally {
      setMore(false);
    }
  }

  if (member === undefined) return <Shell active="Feed"><div className="loading" /></Shell>;
  if (member === null)
    return (
      <Shell active="Feed">
        <SignIn onSignedIn={refresh} />
      </Shell>
    );

  return (
    <Shell active="Feed">
      <section className="page-heading">
        <div>
          <h1>Feed</h1>
        </div>
        <MemberBar member={member} />
      </section>
      <div className="feed">
        <PostComposer viewer={{ ...member, photo_url: feed?.viewer.photo_url ?? null }} strategies={mine} onPosted={load} />
        {feed === null ? (
          <div className="loading" />
        ) : (
          feed.items.map((it) => <FeedItem key={`${it.kind}-${it.id}`} item={it} onChange={load} />)
        )}
      </div>
      {feed?.next_cursor && (
        <div className="feed-more">
          <button onClick={older} disabled={more}>
            {more ? "…" : "Older"}
          </button>
        </div>
      )}
    </Shell>
  );
}
