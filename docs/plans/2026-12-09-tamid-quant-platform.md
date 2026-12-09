# TAMID Quant platform plan

The goal is one TAMID Quant app where members:
- turn a one-pager into a strategy script,
- pull datasets and backtest against them,
- publish strategies,
- connect them to live markets as paper trading,
- post about them.

Each slice ships web, API, database and MCP together and goes live before the next slice starts.

| Piece | Repo | Live |
|---|---|---|
| Web | `tamid-nyu/kalshi-tail-web` (Next.js) | https://tamid-quant.vercel.app, also https://kalshi-tail-web.vercel.app |
| API | `tamid-nyu/tamid-quant-api` (FastAPI, `studio/` package, routes under `/platform`) | https://tamid-quant-api.vercel.app |
| Database | Neon Postgres via the Vercel integration, resource `tamid-quant-db`, connected to `tamid-quant-api` | `DATABASE_URL` |
| MCP | `tamid-nyu/tamid-quant-mcp` (Node, stateless Streamable HTTP), also behind `tamid-mcp-gateway` | https://tamid-quant-mcp.vercel.app/mcp/<token> |

Git deploys are off in every project (`git.deploymentEnabled: false`). Deploy production by hand after merging: `npx vercel@latest deploy --prod --yes --scope team_nrjOnKmTNVWkAdf40l6k6hkK`. Deploy the API before the web app.

## Rules every slice keeps

- **One identity.** Every request is made as a member, using a session token (web) or a personal MCP token. The API decides what that member can do, and the web app and MCP tools never decide it separately.
- **Owner-only drafts.** A draft is visible to its owner alone. Publishing (slice 3) is the only way other members can see a strategy.
- **Script interface v1** (`studio/interface.py`, GET `/platform/interface`). This is the contract between the agent, the editor and every runner. Change it only with a new `interface_version`, and keep v1 scripts runnable.
- **Member code never runs in the API function.** The API function holds the database, Blob, Google and member-list credentials. Scripts run only in an isolated sandbox that has no environment secrets and no network (slice 2).
- **UI:**
  - At rest the screen shows only headers, names, values and marks. Prose sits behind an expand.
  - No captions or helper text, and no counts on headings.
  - Rows share columns with their header.
  - Side panels push content aside and never float over it.
  - Anything missing links to the place where it can be added.

## Slice 1: one-pager to draft script (shipped)

- **Tables:**
  - `members`
  - `sign_in_codes`
  - `tokens` (kind `session` or `mcp`)
  - `strategies`
  - `strategy_versions`
  - `agent_runs`
- **Sign-in:** only addresses on the TAMID member or board list can sign in. A 6-digit code is emailed from the TAMID Google account.
- **Agent:** Claude Opus 5.5, through the Vercel AI Gateway with OIDC, or through Anthropic when `ANTHROPIC_API_KEY` is set.
  - Input is a PDF, DOCX or text one-pager.
  - Output is the script plus `data_spec`, `params`, `at_a_glance` and `review` (`missing`, `assumptions`, `questions`).
  - The output goes through static checks: `syntax`, `imports`, `sandbox`, `entrypoint`, `data`, `params`, `data_used`. A failing check gets one repair pass.
  - The draft is saved even when the model is offline (`agent_state`).
  - `AGENT_DAILY_LIMIT` runs per member per day.
- **Web:**
  - `/` (sign-in, one-pager sheet, strategy rows)
  - `/strategies/[id]` (editor, checks, data, params, review, one-pager side panel, versions)
  - `/mcp` (connector URLs)
- **MCP tools:**
  - `write_strategy_from_one_pager`
  - `list_strategies`
  - `get_strategy`
  - `update_strategy`
  - `get_script_interface`

## Slice 2: datasets and backtests

**Goal.** A member picks a draft, pulls the data its `DATA` asks for, runs the script in a sandbox and sees the results.

**Data catalog.** Each `DATA.source` maps to a loader:

| Source | Loader |
|---|---|
| `yahoo` | Yahoo chart API, daily |
| `kalshi` | existing `shared/kalshi.py` |
| `coinbase` | candles |
| `fred` | API key `FRED_API_KEY` |
| `upload` | existing `shared/uploads.py` |
| `polymarket` | CLOB prices |
| `options` | none yet; marked unavailable |
| `calendar` | an uploaded CSV |

A loader turns a request into one Parquet frame in the interface shape: a UTC `DatetimeIndex` with `(symbol, field)` columns. Each frame is cached in Blob under `platform/datasets/<sha of request>.parquet`.

**Datasets table.**
```
datasets(id, request jsonb, request_sha unique, source, rows, start, end, blob_path,
         status ready|pulling|failed|unavailable, error, pulled_at, pulled_by)
```
Datasets are shared by all members, so two strategies with the same request share one pull.

**Sandbox.** Vercel Sandbox, a separate microVM per run:
- Python 3.13 with numpy, pandas, scipy, statsmodels and scikit-learn.
- No secrets and no network after the data is copied in.
- Limits: 2 vCPU, 120 s wall time, 2 GB memory.

The runner script (`runner/run.py`, in the API repo):
1. Imports the member script.
2. Builds `data` from the Parquet files.
3. Calls `positions(data, PARAMS | overrides)`.
4. Checks the output: index within the data, columns among the tradable symbols, values finite and within leverage.
5. Simulates fills at t+1 with costs (`cost_bps`, default 5; Kalshi uses its fee formula).
6. Writes `result.json` and `equity.parquet`.

**Runs table.**
```
runs(id, strategy_id, strategy_version, member_id, params jsonb, dataset_ids uuid[],
     status queued|running|done|failed, error, metrics jsonb, started_at, finished_at, ms)
```
`metrics`: total return, CAGR, Sharpe with a bootstrap CI, max drawdown, turnover, trades and exposure. Equity, positions and trades go to Blob.

**API routes.**

| Method and path | Purpose |
|---|---|
| GET `/platform/datasets` | list datasets |
| POST `/platform/strategies/{id}/data` | pull or refresh every `DATA` entry |
| GET `/platform/datasets/{id}` | metadata and a head sample |
| POST `/platform/strategies/{id}/runs` | body `{params?, start?, end?}` |
| GET `/platform/runs/{id}` | one run |
| GET `/platform/strategies/{id}/runs` | a strategy's runs |

Runs are asynchronous: POST returns `queued`, a Vercel Queue or `waitUntil` job starts the sandbox, and the client polls.

**Web.** On `/strategies/[id]`:
- Every data row gets a status mark, and a missing row links to its pull action.
- A Run button.
- Run rows with metrics.
- An equity chart (recharts, already a dependency).
- Clicking a run opens a run side panel.

`/datasets` lists the shared datasets.

**MCP tools:**
- `pull_strategy_data`
- `list_datasets`
- `run_backtest`
- `get_run`

**Done when:**
- The JEDI, Momentum HMM and Kalshi tail one-pagers each produce a draft that runs end to end on live data.
- A script that tries file or network access fails inside the sandbox, and the API is unaffected.

## Slice 3: publish, posts and feed

**Goal.** Members publish strategies and post about them. Everyone signed in sees one feed.

**Tables.**
```
strategies.status gains 'published'   -- published_at, published_version
posts(id, member_id, strategy_id null, run_id null, body text <= 4000,
      created_at, edited_at, deleted_at)
reactions(post_id, member_id, kind, primary key (post_id, member_id, kind))
comments(id, post_id, member_id, body, created_at, deleted_at)
```

**Permissions:**
- The owner publishes and unpublishes.
- Published strategies are readable by every member. Each reader sees the published version, not the live draft.
- Anyone can fork a published strategy into their own draft, which records `forked_from`.
- A post belongs to its author. Board members (`board_members` list) can hide any post.

**API routes:**
- POST `/platform/strategies/{id}/publish`
- POST `/platform/strategies/{id}/unpublish`
- POST `/platform/strategies/{id}/fork`
- GET `/platform/feed?cursor=`
- POST, PATCH and DELETE on `/platform/posts`
- `/platform/posts/{id}/comments`
- `/platform/posts/{id}/reactions`

**Web:**
- `/feed`. Rows use member photos (the TAMID board headshots where available, otherwise initials) and strategy marks.
- A Publish action on the editor.
- `/s/[id]` is the published view.

**MCP tools:**
- `publish_strategy`
- `list_feed`
- `create_post`
- `fork_strategy`

## Slice 4: live markets (paper trading) (shipped)

**Goal.** A published strategy can be connected to live data and run on a schedule as a paper portfolio, with live performance next to its backtest. Paper only: no broker credentials exist anywhere in this system.

**Tables** (`studio/migrations/slice4_live.sql`):
```
deployments(id, strategy_id, version, member_id, script, params, data_spec, settings, capital,
            cadence hour|day, status active|stopped, started_at, stopped_at, last_tick_at, checked_at, last_error)
paper_ticks(deployment_id, seq, decided_at, data_at, prices, price_at, filled, fees, held, target,
            equity, benchmark, positions)     -- primary key (deployment_id, seq), unique (deployment_id, data_at)
```
- Connect pins the published version: script, params and DATA are copied in. A trigger refuses any change to them. Reconnecting starts a new record at the newest published version.
- `paper_ticks` is append-only: a trigger refuses updates and deletes.

**How it runs:**
- One tick runs at connect, then the Vercel Cron `GET /platform/cron/live` (hourly at :05, `CRON_SECRET`) wakes the due ones. The team is on Pro, so the cron runs hourly.
- Cadence follows the data: daily data ticks once a day after 22:00 UTC, intraday data (1m, 5m, 1h) every hour.
- A tick refreshes the data through today, then runs the pinned script in the slice 2 sandbox in the runner's live mode. Live mode reports the target on the newest bar, that bar's timestamp and the newest observed prices.
- If no new bar has arrived, the tick records nothing.
- Otherwise it marks the previous holdings to these prices, fills the previous tick's target at these prices (backtest fees and slippage, Kalshi fee), and stores the new target. That target fills at the next tick.
- Benchmark: equal-weight hold of the traded symbols from the first tick.
- `LIVE_LIMIT` (default 3) connected strategies per member; one active connection per strategy.

**API routes:**
- POST, DELETE and GET `/platform/strategies/{id}/live` (connect, disconnect, the current and earlier records)
- GET `/platform/live/{id}` (one record with every tick)
- GET `/platform/leaderboard`
- POST `/platform/live/{id}/tick` and GET `/platform/cron/live` (`CRON_SECRET` only)

**Web.** A Live section on `/s/[id]`: stats, equity against the benchmark, and the newest target, held weight and price per symbol. Ticks, earlier records and how it runs sit behind folds. The owner gets Connect and Disconnect. `/leaderboard` is a new nav entry.

**MCP tools:**
- `connect_strategy`
- `disconnect_strategy`
- `get_live_performance`
- `leaderboard`

## Slice 5: everything left over

- **Google sign-in:** add it beside email codes once a TAMID Google OAuth web client exists. The redirect URI must be registered in the console, which no agent can do.
- **Kalshi lab:** fold its write access (`/access` password) into member sign-in, with roles from the board list.
- **Notifications:** email digests of feed activity, opt-in.
- **Version diff view** and restore.
- **Per-member storage quota** for uploads, and dataset sharing settings.
- **Tests:** a Playwright suite that signs in with a seeded code in a test schema.
