"use client";
import { useState } from "react";
import { q } from "./member";

/** Publish (or republish the current version) and unpublish, shown in the strategy editor's toolbar. */
export default function PublishButton({
  id,
  status,
  version,
  publishedVersion,
  dirty,
  onChange,
}: {
  id: string;
  status: string;
  version: number;
  publishedVersion?: number | null;
  dirty: boolean;
  onChange: (v: { status: string; published_version: number | null }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const live = status === "published";
  async function act(path: "publish" | "unpublish") {
    setBusy(true);
    setErr("");
    try {
      const r = await q<{ status: string; published_version: number | null }>(`strategies/${id}/${path}`, { method: "POST" });
      onChange({ status: r.status, published_version: r.published_version });
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }
  const error = err && <span className="chip loss">{err}</span>;
  if (!live)
    return (
      <>
        {error}
        <button className="primary" onClick={() => act("publish")} disabled={busy || dirty}>
        {busy ? "…" : "Publish"}
        </button>
      </>
    );
  return (
    <>
      {error}
      <a className="chip signal publish-link" href={`/s/${id}`} title="Published view">
        Published v{publishedVersion}
      </a>
      {publishedVersion !== version && (
        <button className="primary" onClick={() => act("publish")} disabled={busy || dirty}>
          {busy ? "…" : `Publish v${version}`}
        </button>
      )}
      <button className="quiet" onClick={() => act("unpublish")} disabled={busy}>
        Unpublish
      </button>
    </>
  );
}
