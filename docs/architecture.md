# Architecture

## Overview

The system is composed of three decoupled layers:

```
┌─────────────────────────────────────────────────────────┐
│  COLLECTOR (GitHub Actions — scheduled cron)            │
│  Node.js script → Marketplace API + Open VSX API        │
│  → appends to /data/*.json → git commit & push          │
└──────────────────────────┬──────────────────────────────┘
                           │ git push triggers GH Pages build
┌──────────────────────────▼──────────────────────────────┐
│  STORAGE (GitHub repo — /data directory on master)      │
│  Append-only JSON time series, one file per extension   │
│  e.g. data/veverke.chatwizard.json                      │
└──────────────────────────┬──────────────────────────────┘
                           │ fetch() from browser
┌──────────────────────────▼──────────────────────────────┐
│  FRONTEND (GitHub Pages — static React/Vite app)        │
│  Loads JSON → computes metrics → renders charts         │
│  Recharts + regression-js + simple-statistics           │
└─────────────────────────────────────────────────────────┘
```

---

## Data Schema

### Per-Extension Time Series (`data/<namespace>.<name>.json`)

```json
[
  {
    "ts": "2026-05-27T10:00:00Z",
    "marketplace": {
      "installs": 12345,
      "updates": 4567,
      "averageRating": 4.3,
      "ratingCount": 89,
      "trendingWeekly": 0.12,
      "trendingMonthly": 0.45
    },
    "openVsx": {
      "downloads": 9876,
      "averageRating": 4.1,
      "ratingCount": 34
    },
    "github": {
      "stars": 42,
      "forks": 8,
      "contributions": 156,
      "contributors": 3
    }
  }
]
```

**GitHub fields:**
- `stars` — Total stargazers count from the GitHub API.
- `forks` — Total fork count from the GitHub API.
- `contributions` — Composite metric: sum of non-owner commits, issues, pull requests, and code reviews. Excludes contributions by the repo owner.
- `contributionsBreakdown` — Optional `{ commits, issues, prs, reviews }` split of `contributions`.
- `contributors` — Optional count of distinct committers from `/stats/contributors` (bots excluded, owner included). Additive field (Phase 6): older snapshots do not have it, and it is omitted rather than zeroed when GitHub answers `202 Accepted` while computing the statistics.

### Contributors (`data/<namespace>/<name>/contributors.json`)

A current snapshot (rewritten on every collector run) of who contributed outside
the repository owner, what they did, and where their profile says they are:

```json
{
  "generatedAt": "2026-06-24T12:00:00.000Z",
  "repo": "Veverke/chatwizard",
  "contributors": [
    {
      "login": "mikemikimike",
      "name": "Mike Mike",
      "htmlUrl": "https://github.com/mikemikimike",
      "location": "Berlin, Germany",
      "country": "Germany",
      "countryCode": "DE",
      "commits": 3,
      "issues": 0,
      "prs": 4,
      "reviews": 1,
      "contributions": 8
    }
  ]
}
```

- Per-kind counts come from the same paginated issues / pull requests / reviews /
  contributor-stats reads that feed `contributions`, so a row reconciles with the
  metric. The owner is excluded, and commits GitHub cannot attribute to an account
  have no row (they stay in the total).
- `stars` and `forks` come from the paginated `stargazers` and `forks` lists: an
  account stars a repository once, while a fork counts every copy the account
  made. An account that only starred or forked keeps a row with zero
  contributions, so support is visible next to activity. Both fields are additive
  and omitted rather than written as `0`. A failure to read either list is logged
  and yields no support data — the contributions of the same run still land.
- The UI never mixes the two: the `Contributors` panel distributes commits,
  issues, PRs, and reviews, while the `Supporters` panel distributes stars and
  forks (`src/metrics/contributors.ts` builds each from its own kinds, so the two
  share no denominator).
- `country` / `countryCode` are inferred by `src/metrics/country.ts` from the
  free-text `location` on the public GitHub profile (`GET /users/{login}`). This is
  a best effort: an unrecognised location renders as "Unknown", never as a guess.
- Bots (logins ending in `[bot]`) are listed and flagged but never looked up. When
  a profile request fails (rate limit, deleted account), the collector keeps the
  values from the previous snapshot instead of dropping the person. Contributors
  are re-read every run; a supporter's cached profile is reused, and at most
  `SUPPORTER_PROFILE_LIMIT` unknown supporters are looked up per run, so thousands
  of stars cannot exhaust the token budget.

### Release Timeline (`data/<namespace>.<name>.releases.json`)

```json
[
  {
    "version": "1.2.0",
    "publishedAt": "2026-04-15T08:00:00Z",
    "installsAtRelease": 9800,
    "downloadsAtRelease": 2100,
    "changelog": "Added chat history export"
  }
]
```

- `installsAtRelease` — VS Marketplace install count at the time the version was first detected by the collector.
- `downloadsAtRelease` — Open VSX download count at the time the version was first detected by the collector (`null` if the extension isn't on Open VSX).

### Extension Registry (`data/extensions.json`)

```json
[
  {
    "id": "Veverke.chatwizard",
    "namespace": "Veverke",
    "name": "chatwizard",
    "displayName": "ChatWizard",
    "githubRepo": "Veverke/chatwizard",
    "trackedSince": "2026-05-27T00:00:00Z"
  }
]
```

---

## Frontend Architecture (v2.0.0)

### Route map

```
#/                                  Landing
#/discover/:username                Auto-discovery results
#/overview                          Portfolio (table + KPI strip)
#/extension/:extensionId            → redirects to /overview
#/extension/:extensionId/overview   Overview workspace
#/extension/:extensionId/growth     Growth workspace
#/extension/:extensionId/releases   Releases workspace
#/extension/:extensionId/forecasts  Forecasting workspace
#/extension/:extensionId/benchmarks Benchmarks workspace
#/extension/:extensionId/github     GitHub workspace
#/extension/:extensionId/insights   Insights workspace
#/*                                 Not found
```

`src/routes/appRoutes.tsx` owns the table. Every workspace is a `React.lazy`
chunk wrapped in a route-level `ErrorBoundary` plus a `Suspense` fallback, so a
failing workspace cannot blank the shell and the first route never downloads the
other six chart bundles. The legacy `/extension/:id` URL redirects with
`replace` and keeps its query string.

### Data flow

```
data/extensions.json ──► useExtensions (single fetch, in App)
                              │
                              ▼
                     RegistryContext { scoped, all, loading, error }
                              │                    │
                    ExtensionsContext (scoped)    └──► ExtensionWorkspaceLayout,
                              │                        Overview portfolio
                              ▼
                    AppSidebar / Layout

data/<ns>.<name>/{data,releases,monthly,contributors}.json + data/events.json
        └──► ExtensionWorkspaceLayout (one fetch per session)
                    └──► ExtensionWorkspaceContext
                              └──► the seven workspaces (pure metrics + charts)
```

- **One registry fetch.** `App` calls `useExtensions(username)` exactly once and
  publishes `{ scoped, all }`. `all` resolves workspace deep links for any
  tracked extension; `scoped` is what the portfolio and sidebar show. Neither the
  workspace layout nor the portfolio loads `extensions.json` again.
- **One core-data fetch per extension session.** `ExtensionWorkspaceLayout` loads
  the time series, releases, monthly rollups, and events once and exposes them
  through `ExtensionWorkspaceContext`; switching workspaces only swaps the
  `<Outlet>`.
- **No fetching inside charts.** Components receive data by props or context and
  never compute hidden state.

### Module layout

| Area | Responsibility |
|---|---|
| `src/metrics/*` | Pure functions with typed inputs/outputs and no React/DOM imports. One file per measure; every threshold lives in a frozen config object in that file. |
| `src/hooks/*` | Data loading and UI state (`useExtensionData`, `useWorkspacesMetrics`, `useInsights`, `useGoals`, `useBenchmarks`, …). |
| `src/routes/workspaces/*.tsx` | The seven workspaces: composition, layout, and the L1/L2/L3 order. |
| `src/routes/workspaces/*Kpis.ts` | KPI view-model builders, one per workspace, so the strip and the charts read the same numbers. |
| `src/components/ui/*` | `WorkspaceShell`, `SectionCard`, `ChartFrame`, `ChartDataTable`, `KpiStrip`, `ErrorBoundary`, `CollapsibleSection`, `EmptyState`, `InsightList`, `ScoreRing`. |
| `src/utils/*` | `dataLoader`, `range` (filtering + LTTB downsampling), `chartTables` (data-table view models), `download`, Marketplace/GitHub adapters. |
| `src/styles/global.css` | Design tokens, layout, chart, and accessibility styles (one file, sectioned). |

### Performance rules

- **Lazy workspaces:** `React.lazy` per workspace; Recharts lands in a shared
  chunk (`CartesianChart`, ~341 KB / 101 KB gzip) that all workspaces reuse.
  Initial route payload is the shell (~383 KB / 121 KB gzip) plus one workspace.
- **Chart point budget:** `MAX_CHART_POINTS = 800`; longer line series are
  downsampled with Largest-Triangle-Three-Buckets (`downsampleLttb`) so shape and
  spikes survive. Tables and heatmaps are never downsampled.
- **Memoized metrics:** every derived series is computed in `useMemo` in the
  workspace, not in each card.
- **3-canvas budget:** no workspace renders more than three Recharts canvases at
  once; deeper charts sit in `CollapsibleSection`.
- **Errors stay local:** a route-level `ErrorBoundary` per workspace plus one at
  the app root; the sidebar, header, and other workspaces remain usable.

### Accessibility contract

- One skip link (`Skip to main content`) that moves focus to `<main
  id="main-content">`; it uses a click handler because the app is a hash router.
- `:focus-visible` ring on every interactive element, defined once in
  `global.css`.
- Sortable headers are real buttons inside `<th>` with `aria-sort`.
- Every chart has a data-table alternative: a `ChartDataTable` disclosure
  (`aria-expanded` + `aria-controls`, table unmounted while collapsed) or, where
  the visualisation already exposes its numbers as text or as a table (momentum
  gauge score, cohort heatmap, leaderboard, peer table, monthly table), that
  text/table itself.
- A single global `prefers-reduced-motion` block disables animations and
  transitions.
- Layout verified at 1440/1024/768/390 px.

### Testing strategy

| Layer | Tool | Scope |
|---|---|---|
| Metrics | Vitest | Pure functions: boundaries, degenerate input, determinism |
| Hooks | Vitest + Testing Library | Loading/error/empty states, cancellation, memo deps |
| Components | Vitest + Testing Library | Accessible names, keyboard operation, empty states, data tables |
| Workspaces | Vitest + Testing Library | L1/L2/L3 content, KPI strips, exports, `?range=` preservation |
| E2E | Playwright | Shell, all seven workspaces, 0/1/N registries, keyboard accessibility, reduced motion, mobile |

Coverage thresholds (enforced by `vitest.config.ts`): lines, functions, and
statements ≥ 90 %, branches ≥ 88.6 %.

---

## Phase 1: MVP

**Goal:** Collect, store, and visualize basic time-series data with derived metrics on a zero-cost stack.

### Collector

- Runtime: Node.js (GitHub Actions, `ubuntu-latest`)
- Schedule: Every 6 hours (`0 */6 * * *`)
- APIs consumed:
  - VS Marketplace: `POST https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery` (flags: 914 — installs, updates, rating, trending)
  - Open VSX: `GET https://open-vsx.org/api/<namespace>/<name>`
- Output: Append one record to `data/<namespace>.<name>.json`; update `data/extensions.json`

### Storage

- Plain JSON files in the `master` branch under `/data/`
- Committed by the Actions bot after each successful collection run
- Git history provides full audit log at no extra cost

### Frontend

- Stack: React 18 + Vite + TypeScript
- Hosting: GitHub Pages (`gh-pages` branch), deployed via GitHub Actions on every push to `master`
- Routing: React Router (hash-based for GH Pages compatibility)
- Charts: Recharts (composable, TypeScript-native)
- Analytics: `regression-js` (projections), custom JS (velocity, acceleration, peaks)

### Analytics Capabilities (MVP)

| Feature | Implementation |
|---|---|
| Installs over time | Line chart from raw time series |
| Rating over time | Line chart from raw time series |
| Daily/weekly velocity | `Δinstalls / Δtime` computed client-side |
| Acceleration | `Δvelocity / Δtime` |
| Peak detection | Local maxima in velocity signal |
| Projections | Linear + exponential regression, R² shown |
| Release correlation | Vertical reference lines at release dates |
| Installs per release | `installs(now) - installs(releaseDate)` |
| Cross-registry split | Marketplace vs Open VSX as % of total |
| GitHub stars over time | Line chart from `github.stars` |
| GitHub forks over time | Line chart from `github.forks` |
| GitHub contributions over time | Line chart from `github.contributions` (non-owner) |

---

## Phase 2: Growth

**Goal:** Improve UX, add auto-discovery, enrich with events, and add offline caching.

### New Capabilities

- **Auto-discovery:** GitHub API (`GET /users/<user>/repos`) — detect extensions by `package.json` `engines.vscode` field. Automatically add to tracking without manual config.
- **Event annotations:** Developer can define arbitrary events (blog post, HN submission) in `data/events.json`; these appear as labeled vertical lines on all charts.
- **Momentum score:** Weighted composite: `score = 0.5 * normalizedVelocity + 0.3 * normalizedAcceleration + 0.2 * recencyFactor`. Used to rank extensions on the overview dashboard.
- **Forecast scenarios:** Three overlay lines per projection: optimistic (exponential), neutral (linear), pessimistic (flat/decay).
- **localStorage caching:** Last fetched dataset cached in `localStorage` for instant load; invalidated on next successful fetch.
- **Multi-extension overview:** Sortable table of all tracked extensions with sparklines, velocity badges, and momentum scores.

### Infrastructure Changes

- Collector adds GitHub API call to enumerate and register new extensions automatically.
- `data/events.json` added to schema.
- Frontend adds global "Overview" route.

---

## Phase 3: Scale

**Goal:** Support ecosystem-level analysis and embeddable artifacts, if the tool grows beyond personal use.

### New Capabilities

- **IndexedDB caching:** Replace `localStorage` with IndexedDB for large datasets. Cache precomputed metrics (velocity, regression coefficients) to avoid recomputing on every render.
- **Category aggregation:** Aggregate installs across extensions by VS Code category tag (AI, Linters, Themes). Requires enriched metadata in `extensions.json`.
- **Ecosystem leaderboards:** Trending-this-week, all-time-top, rising-stars — computed from aggregated data.
- **Embeddable badges:** Static SVG badges generated by a lightweight edge function (Cloudflare Workers free tier) reading the latest JSON. Example: `![Installs](https://...badge/Veverke.chatwizard/installs.svg)`.
- **Optional backend:** If query complexity outgrows frontend feasibility, introduce a lightweight read-only API (Cloudflare Worker or Vercel Serverless function) that serves pre-aggregated JSON.

### Infrastructure Changes

- Add `category` and `tags` fields to `extensions.json`.
- Add Cloudflare Worker for badge endpoint (optional, stays free).
- No mandatory database — scale with static JSON until forced otherwise.

---

## Technology Decisions

### Why GitHub Actions (not a Windows Service)?

| Criterion | Windows Service | GitHub Actions |
|---|---|---|
| Infra cost | $0 (own machine) | $0 (GH free tier) |
| Machine must be running | Yes | No |
| Platform portability | Windows only | Any |
| Version history for data | Manual | Built-in (git) |
| Failure recovery | Manual restart | GH retry logic |
| Onboarding for others | Hard | Fork + enable |

### Why JSON (not SQLite or Postgres)?

- Dataset is bounded (1–50 extensions × hourly samples × 1 year ≈ 500K rows maximum)
- JSON is human-readable and trivially diffable in git
- No query engine needed — all analytics computed in-memory in the browser
- Zero setup for new users — no DB migration, no connection string

### Why Recharts (not Chart.js)?

- React-native component model — no imperative `ref` wrangling
- Built-in `ComposedChart` supports overlay lines (projections) cleanly
- TypeScript types are first-class
- Smaller API surface — easier to build custom tooltips and annotations

### Why regression-js?

- Pure JS, no WASM, no server round-trip
- Supports linear, exponential, polynomial, logarithmic, power
- Returns R² coefficient — lets the UI communicate projection confidence to the user
- 4KB minified

---

## Repository Structure

```
vscode-extension-analytics/
├── .github/
│   └── workflows/
│       ├── collect.yml          # Cron: fetch stats, commit JSON
│       ├── discover.yml         # Weekly: auto-discover new extensions
│       └── deploy.yml           # Push to master: build & deploy GH Pages
├── collect/
│   ├── index.ts                 # Entry point — orchestrates collection
│   ├── marketplace.ts           # VS Marketplace API client
│   ├── openvsx.ts               # Open VSX API client
│   ├── github.ts                # GitHub API client (auto-discovery)
│   ├── storage.ts               # JSON append/read helpers
│   └── __tests__/
├── data/
│   ├── extensions.json          # Registry of tracked extensions
│   ├── events.json              # Annotated events (blog posts, etc.)
│   └── <namespace>.<name>.json  # Per-extension time series
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── routes/
│   │   ├── Overview.tsx         # Multi-extension dashboard
│   │   └── Extension.tsx        # Single extension deep-dive
│   ├── components/
│   │   ├── charts/
│   │   │   ├── InstallsChart.tsx
│   │   │   ├── RatingChart.tsx
│   │   │   ├── VelocityChart.tsx
│   │   │   └── ProjectionOverlay.tsx
│   │   ├── cards/
│   │   │   ├── StatsCard.tsx
│   │   │   └── ReleaseImpactCard.tsx
│   │   └── annotations/
│   │       └── EventAnnotation.tsx
│   ├── metrics/
│   │   ├── velocity.ts
│   │   ├── acceleration.ts
│   │   ├── projections.ts
│   │   ├── peaks.ts
│   │   ├── momentum.ts
│   │   └── releaseCorrelation.ts
│   ├── hooks/
│   │   ├── useExtensionData.ts
│   │   └── useAutoDiscover.ts
│   └── types/
│       └── schema.ts            # Shared TypeScript types matching data schema
├── tests/
│   ├── unit/                    # Vitest unit tests
│   └── e2e/                     # Playwright E2E tests
├── fixtures/
│   └── data/                    # Real-world fixture JSON for tests
├── vite.config.ts
├── vitest.config.ts
├── playwright.config.ts
├── package.json
└── tsconfig.json
```
