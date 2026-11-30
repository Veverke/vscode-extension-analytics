# Phase 0 — Discovery and Decisions (P0)

> **Phase:** P0 (§10 · §14.5) · **Status:** ✅ Completed 2026-11-30
> **Branch:** `new-layout-ver-2.0.0` · **Source plan:** [new-layout-work-plan.md](../new-layout-work-plan.md)
> **Feeds:** P1 (app shell), P2 (health score / insight foundation), P7 (benchmarks collector)

Phase 0 is a **decision gate**: no UI code may be written against an unverified API
assumption. This record contains the verified VS Marketplace contract, the
category/benchmark decision, the frozen route + workspace metadata contract, the
frozen view-model contract, the formula contracts with their thresholds, the
0/1/N fixture plan, and the validation commands that gate every later phase.

---

## 0. Task → outcome

| Task  | Requirement (plan §14.5)                          | Outcome                                                                                                                      |
| ----- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| P0-01 | Marketplace category/peer API spike + raw fixture | Verified 9 contract points; fixture at `fixtures/data/marketplace-category-response.json` (§1)                                 |
| P0-02 | Decide category grouping fallback                 | Registry override → `categories[0]` → `Uncategorized`; peer set from the live category query (§2)                              |
| P0-03 | Freeze route map + workspace metadata contract    | Frozen in §3; implementation lands in P1-01                                                                                   |
| P0-04 | Freeze view-model contracts                       | `src/types/analytics.ts` (§4)                                                                                                 |
| P0-05 | Freeze formula contracts and thresholds           | §5 — health, momentum, milestones, cohorts, spikes, releases, forecasts, benchmarks, GitHub, insights                          |
| P0-06 | Fixture plan for 0/1/N registries + benchmarks    | §6; `fixtures/data/extensions-empty.json` added for the 0-extension state                                                     |
| P0-07 | Validation commands and PR gates                  | §7                                                                                                                            |
| —     | Add this plan to the repo docs index              | `README.md` → Documentation section                                                                                           |

Reproducible tooling added in this phase:

- `scripts/spike-marketplace-category.mjs` — records the fixture, re-verifies the live
  contract (`--probe`), resolves per-extension categories (`--extension`), and prints
  request bodies (`--dry-run`).
- `collect/__tests__/marketplace-category-response.test.ts` — pins the recorded
  response fields the P7 collector maps (no network).


---

## 1. P0-01 — Marketplace category / peer API spike

### 1.1 Endpoint and verified request

```text
POST https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery
Content-Type: application/json
Accept: application/json;api-version=7.2-preview.1
Accept-Language: en-us
```

```json
{
  "filters": [
    {
      "criteria": [{ "filterType": 5, "value": "AI" }],
      "pageNumber": 1,
      "pageSize": 5,
      "sortBy": 4,
      "sortOrder": 0
    }
  ],
  "assetTypes": [],
  "flags": 918
}
```

### 1.2 Verified contract

| # | Question                                  | Verified answer                                                                                                                       |
| - | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1 | Which `filterType` selects a category?    | `5`. `filterType: 7` is ExtensionName (a full `publisher.extension` id), which `collect/marketplace.ts` already uses.                  |
| 2 | Do today's flags return `categories`?     | No. `flags: 914` returns `categories: null` for every peer.                                                                            |
| 3 | Which flags return categories?            | `918` = `914 \| 4` (IncludeCategoryAndTags). `950` also works; **918** is chosen because it is additive over the existing 914 constant. |
| 4 | Where does paging live?                   | On the **filter object**: `pageNumber`, `pageSize`, `sortBy`, `sortOrder`. A root-level `pagingInfo` is silently ignored (the response then returns the 1000-result cap). |
| 5 | Which sort returns the intended peer set? | `sortBy: 4` (InstallCount) with `sortOrder: 0` → strictly descending installs (asserted by the fixture test).                          |
| 6 | Is category matching case-sensitive?      | No — `"ai"` returns the same peers as `"AI"`, and the response still carries canonical labels (`"AI"`).                                |
| 7 | What happens for an unknown category?     | HTTP **400** with an error payload (`"The category 'X' is not available in language 'en-us'."`) and **no `results`**. Treat as "no peers". |
| 8 | How is the category population learned?   | `results[0].resultMetadata` → `{ metadataType: "ResultCount", metadataItems: [{ name: "TotalCount", count }] }`. `5942` peers in `AI` at capture. |
| 9 | Is the response locale-sensitive?         | Labels came back in English for `Accept-Language: de-DE`/`ja-JP`, but evaluation is against `en-us` (named in the 400 message). Pin `Accept-Language: en-us`. |

Two structural details that break naive parsers:

- `resultMetadata` and `pagingToken` live on **`results[0]`**, not on the response root.
- A response may omit `results` entirely (unknown category). The adapter must return an
  empty peer list rather than throw.

### 1.3 Evidence — per-extension category resolution

`filterType: 7` + `flags: 918` resolves a tracked extension's categories
(`node --use-system-ca scripts/spike-marketplace-category.mjs --extension <id>`):

| Tracked extension (actual registry)  | `categories` returned               | Installs at capture |
| ------------------------------------ | ----------------------------------- | ------------------- |
| `Veverke.chatwizard`                 | `["AI", "Chat"]`                    | 447                 |
| `Veverke.copilot-reviewer-assistant` | `["SCM Providers", "AI"]`           | 10                  |
| `Veverke.vscode-extension-analytics` | `["Data Science", "Visualization"]` | 14                  |

**Consequence:** `categories[0]` is not a reliable "primary" category — a Copilot
code-review tool resolves to `SCM Providers`. The registry must be able to override it
(§2). These rows are evidence, not product assumptions: no UI code may hardcode them.

### 1.4 Recorded fixture

| Item          | Value                                                                               |
| ------------- | ----------------------------------------------------------------------------------- |
| File          | `fixtures/data/marketplace-category-response.json` (~110 KB raw response, 5 peers)   |
| Query         | category `AI`, `pageSize 5`, `sortBy 4`, `flags 918`                                |
| Re-record     | `node scripts/spike-marketplace-category.mjs --category AI --page-size 5`            |
| Re-verify     | `npm run verify:marketplace` (= `node scripts/spike-marketplace-category.mjs --probe`) |
| Contract test | `collect/__tests__/marketplace-category-response.test.ts`                            |

The fixture pins: identity fields (`publisher.publisherName`, `extensionName`,
`displayName`, ISO `lastUpdated`), numeric statistics (`install`, `averagerating`,
`ratingcount`), non-empty `categories` containing the queried label, descending install
order, one latest `version` with ISO `lastUpdated`, and the `ResultCount`/`TotalCount`
population. If Microsoft changes the response, that test fails before the collector does.

### 1.5 Carry-forward requirements for the P7 collector

1. Send `Accept-Language: en-us` and `flags: 918`; keep `api-version=7.2-preview.1`.
2. Query peers with `filterType 5`, `pageSize 25`, `sortBy 4`, `sortOrder 0`; use
   `pageNumber` for additional pages (the 1000-result cap is far above 25).
3. Treat HTTP 400 "category not available", a missing `results`, or an empty
   `extensions` array as **"no peers"** — never as a thrown failure that blanks a run.
4. Record `TotalCount` as the category population so percentiles can disclose sample
   size (§5.8) even though only the top 25 peers are stored.
5. Deduplicate peers by full id (`publisherName.extensionName`) and always include the
   target extension in its own peer set, even when it is outside the top 25.
6. Snapshots are timestamped with the collection run time (UTC), because this data comes
   from a live API — not from the 6-hourly time series, whose "now" is the latest sample.
7. One category query per category per weekly run; on failure keep the previously
   committed snapshot file and mark the run partial.


---

## 2. P0-02 — Category source and benchmark fallback (decision)

**Decision — accepted 2026-11-30.**

### 2.1 Category resolution order

Benchmark grouping resolves a category per extension in this priority order:

1. **Registry override** — `primaryCategory` on the registry entry in
   `data/extensions.json`, when present and non-empty. Optional and additive: legacy
   entries without the field keep working, and no data migration is required.
2. **Marketplace `categories[0]`** — resolved with `filterType 7` + `flags 918` and
   persisted into the benchmark snapshot at collection time (so history does not change
   when an author edits Marketplace metadata).
3. **`"Uncategorized"`** sentinel when the extension exposes no categories, is not on
   the Marketplace, or the lookup fails. The workspace stays usable with a bounded peer
   set; it is never blocked.

### 2.2 Peer set

- Live category query: `filterType 5`, `pageSize 25`, `sortBy 4` (installs desc).
- The target extension is always included (deduplicated by full id), even when it is
  outside the top 25.
- `TotalCount` from `results[0].resultMetadata` is stored as the **category population**
  so percentiles can disclose sample size (§5.8).
- Growth percentile for a peer requires two snapshots ≥ 28 days apart; otherwise `null`
  with a "collecting history" state. Peer growth rates are never invented.

### 2.3 Storage contract

```text
data/benchmarks/index.json
{
  "generatedAt": "2026-11-30T06:00:00.000Z",
  "categories": [
    {
      "category": "AI",
      "file": "ai.json",
      "population": 5942,
      "peerCount": 25,
      "firstSnapshotAt": "2026-11-30T06:00:00.000Z",
      "latestSnapshotAt": "2026-11-30T06:00:00.000Z",
      "snapshotCount": 1
    }
  ]
}

data/benchmarks/<slug>.json
[
  {
    "capturedAt": "2026-11-30T06:00:00.000Z",
    "category": "AI",
    "population": 5942,
    "peers": [
      { "id": "<publisher>.<extension>", "displayName": "…", "installs": 0,
        "averageRating": 0, "ratingCount": 0, "categories": ["AI"],
        "lastUpdated": "2026-11-30T00:00:00.000Z" }
    ]
  }
]
```

`slug` = category label lowercased with every non-alphanumeric run replaced by `-`
(`AI` → `ai`, `SCM Providers` → `scm-providers`). The writer asserts slug uniqueness;
on collision it fails the run instead of silently merging categories.

Files are **append-only snapshots**; `index.json` is regenerated from them, so a partial
run can never make the index point at a missing file.

### 2.4 Why this decision

- The API path is **verified** (§1), so no part of P7 has to be written against an
  assumption or a hardcoded peer list.
- `categories[0]` alone misclassifies real extensions (§1.3), which is why the registry
  override exists and why `primaryCategory` is optional rather than required.
- Deriving categories from the user's tracked extensions keeps the UI
  registry-agnostic: adding a tracked extension needs zero UI changes, and benchmark
  collection for its category starts on the next weekly run.

### 2.5 Fallback matrix

| Situation                                   | Required behaviour                                                                                  |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Extension tracked after the last weekly run | "Collecting history" state; no fabricated peer list                                                 |
| `data/benchmarks/*` missing (404)           | `useBenchmarks` tolerates 404 → workspace shows "Benchmark data is being collected"; everything else still renders |
| Category rejected (HTTP 400) or no peers    | Empty peer list for that category; live competitor comparison (if any) still works                   |
| Fewer than two snapshots / < 28 days gap    | Growth percentile `null` + "collecting history" tooltip; installs/rating percentiles still shown     |
| Only one peer (the extension itself)        | Percentiles render with `n = 1` and a "limited peer data" note                                       |
| Extension has no category                   | `Uncategorized` with a bounded peer set                                                             |
| User has added zero competitors             | Valid state: competitor card renders an add-CTA, no empty chart                                     |

Rules: never infer a category from an id or display name, never hardcode a category
list, never invent peer growth rates, never block a workspace because benchmark data is
missing.


---

## 3. P0-03 — Route map, workspace metadata, and sidebar contract (frozen)

### 3.1 Route map

Hash routing stays (`createHashRouter`) for GitHub Pages and the VS Code webview.

| Route                               | Element                              | Phase    | Notes                                   |
| ----------------------------------- | ------------------------------------ | -------- | --------------------------------------- |
| `/`                                 | `Landing`                            | existing | unchanged                               |
| `/discover/:username`               | `DiscoverResults`                    | existing | unchanged                               |
| `/overview`                         | `Overview` (Portfolio)               | P1 (+P2) | inside `Layout`                         |
| `/extension/:extensionId`           | `<Navigate to="overview" replace />` | P1       | backwards-compatible deep link          |
| `/extension/:extensionId/overview`  | `OverviewWorkspace`                  | P1/P2    |                                         |
| `/extension/:extensionId/growth`    | `GrowthWorkspace`                    | P3       |                                         |
| `/extension/:extensionId/releases`  | `ReleasesWorkspace`                  | P4       |                                         |
| `/extension/:extensionId/forecasts` | `ForecastingWorkspace`               | P5       | path is plural `forecasts`, id `forecasts` |
| `/extension/:extensionId/benchmarks`| `BenchmarksWorkspace`                | P7       |                                         |
| `/extension/:extensionId/github`    | `GithubWorkspace`                    | P6       |                                         |
| `/extension/:extensionId/insights`  | `InsightsWorkspace`                  | P8       |                                         |
| anything else inside `Layout`       | not-found                            | P1       | sidebar stays usable                    |

Router shape: `/` → `App` → [`Landing` (index), `discover/:username`, `Layout` →
[`overview`, `extension/:extensionId` → `ExtensionWorkspaceLayout` → (index redirect + 7
workspaces)]].

The `Navigate` must be `replace` so browser Back does not bounce between
`/extension/:id` and `/extension/:id/overview`.


### 3.2 Workspace metadata contract

Frozen values. Implementation file: `src/routes/workspaces.ts` (**P1-01**).

```ts
export type WorkspaceId =
  | 'overview'
  | 'growth'
  | 'releases'
  | 'forecasts'
  | 'benchmarks'
  | 'github'
  | 'insights'

export interface WorkspaceDefinition {
  id: WorkspaceId
  path: string
  label: string
  icon: string
  goal: string
  description: string
}

export const WORKSPACES: WorkspaceDefinition[] = [
  { id: 'overview',   path: 'overview',   label: 'Overview',    icon: '🏠', goal: 'How is my extension doing today?',           description: 'Health score, key KPIs, and top insights.' },
  { id: 'growth',     path: 'growth',     label: 'Growth',      icon: '📈', goal: 'How fast am I growing?',                     description: 'Install history, velocity, cohorts, milestones, and spikes.' },
  { id: 'releases',   path: 'releases',   label: 'Releases',    icon: '🚀', goal: 'Which releases created growth?',             description: 'Impact ranking, timeline, cadence, and adoption curves.' },
  { id: 'forecasts',  path: 'forecasts',  label: 'Forecasting', icon: '🔮', goal: 'Where am I headed?',                         description: 'Forecast cone, confidence bands, and goal prediction.' },
  { id: 'benchmarks', path: 'benchmarks', label: 'Benchmarks',  icon: '🏁', goal: 'How do I compare to others?',                description: 'Percentiles, positioning, and category leaderboards.' },
  { id: 'github',     path: 'github',     label: 'GitHub',      icon: '🐙', goal: 'Is community activity generating installs?', description: 'Stars, contributions, correlation, and burst signals.' },
  { id: 'insights',   path: 'insights',   label: 'Insights',    icon: '💡', goal: 'Explain the data for me.',                   description: 'Lifecycle, spike investigations, waterfalls, and insight feed.' },
]
```

### 3.3 Metadata rules

- The list above is the **only** source of workspace navigation order, labels, goals,
  descriptions, icons, and paths. Sidebar, breadcrumbs, quick links, insight actions, and
  tests all read from it.
- `path` is relative to `/extension/:id/`; links are
  `/extension/${extensionId}/${path}` and keep the current `?range=` value.
- Adding a workspace later = one entry + one route + one folder. No shell redesign.
- P1-01 ships a table-driven unit test over `WORKSPACES` (ids, order, unique paths) so the
  contract cannot drift silently.
- Labels and goals are user-facing copy: no extension names, counts, or categories.

### 3.4 Sidebar contract

| Context                                      | Sidebar content                                                                          |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Portfolio route (`/overview`, `/discover/*`) | Portfolio links + the current user's tracked extensions (dynamic count)                   |
| Extension workspace                          | Extension switcher + 7 workspace links + collapsible "All extensions"                     |
| Unknown route                                | Portfolio links + tracked extensions; main area shows not-found                           |
| Mobile (`<= 768px`)                          | Off-canvas drawer from a header menu button; workspace links as a horizontal scroll strip |
| Tablet (`769px–1100px`)                      | Icon rail; labels on hover/focus                                                          |

Non-negotiable invariants:

- Keep the existing `aria-label="Extension navigation"` landmark (pinned by
  `tests/unit/Layout.test.tsx`) and add a second landmark named `Workspace navigation`.
- Active workspace link uses `NavLink` with `aria-current="page"`.
- **0 tracked extensions:** Portfolio + Discover only — no extension section, no
  "All extensions", and the sidebar stays visible (no dead-end empty state).
- **1 tracked extension:** the single-extension shortcut still lands on that extension's
  Overview; workspace nav and a one-item switcher still render.
- **N:** the list scrolls and the switcher is searchable/filterable.
- The switcher preserves the current workspace (`/extension/{newId}/{workspace}`) and is
  keyboard operable (button + popover, or `<select>`).
- An extension opened outside the user's tracked list (deep link / "Show all tracked
  extensions") is pinned as **"Currently viewing"**, appears in the switcher, and is
  **excluded** from `{N}` and from the tracked count.
- "Back to portfolio" link at the top of the extension section.
- `{N}` is always `trackedExtensions.length` — never a constant. Copy says "your tracked
  extensions" / "N extensions", never "the 3 extensions".


---

## 4. P0-04 — View-model contract

Frozen in `src/types/analytics.ts`. `src/types/schema.ts` stays the description of
**collected** data; `analytics.ts` describes **derived** values only.

| Export                                   | Purpose                                                            | Owner phase              |
| ---------------------------------------- | ------------------------------------------------------------------ | ------------------------ |
| `RangeKey`                               | `?range=` value: `7d` \| `30d` \| `90d` \| `180d` \| `all` (default `90d`) | P1 (`useRangeParam`, `RangePicker`) |
| `HealthGrade` / `HealthConfidence`       | Health bands and confidence levels (§5.2)                          | P2                       |
| `HealthComponent`                        | One weighted contributor: `key`, `label`, `score` (0–1), `weight`   | P2                       |
| `HealthScore`                            | `score` (0–100), `grade`, `components`, `confidence`, `explanation` | P2                       |
| `KpiDeltaTone` / `Kpi`                   | KPI card with pre-formatted `value` / `delta` and `tooltip`         | P2 (`KpiStrip`)          |
| `Milestone`                              | Install-target crossing with interpolated `crossedAt` (§5.4)        | P3 (shared with P2)      |
| `InsightPriority` / `InsightCategory` / `Insight` | Rule-engine output: priority, category, title, description, `evidence`, action link | P2 (top 3) / P8 (feed) |
| `MetricClock`                            | `asOf`, `asOfMs`, `hoursSinceLatestPoint` — the injectable "now"   | P1 (workspace context)   |

Rules:

- Metric modules are pure: they take plain data (plus an explicit `MetricClock`) and
  return these types. No React, no hooks, no `Date.now()` inside a metric.
- Components receive formatted values through props; they never compute or fetch.
- Optional fields are **absent**, never `NaN` or `0`-as-unknown. "Unknown" is expressed
  by a missing field (`null` only where a nullable metric is defined, e.g. percentile
  growth).
- No `any`; no default exports (repo convention); every exported type is documented.
- P1-02 may **append** types. Changing a frozen shape requires updating this record and
  the tests that depend on it in the same PR.


---

## 5. P0-05 — Formula contracts and thresholds

Every formula below is a pure function in `src/metrics/*`, unit-tested with fixture data
and an injected clock. Thresholds live in one exported config object per module (e.g.
`HEALTH_WEIGHTS`, `INSIGHT_THRESHOLDS`) — never as literals scattered in JSX.

### 5.1 Shared rules

1. **"Now" is the latest collected data point** (`MetricClock.asOf`), not wall-clock
   time. A paused collector must not produce empty charts or a false decline.
2. **Determinism:** same data + same clock ⇒ identical output. Tests inject a fixed
   clock; `computeMomentum` gains an optional `nowMs` (P2) for this reason.
3. **Clamping:** clamp every normalized component to `[0, 1]`; clamp displayed counts to
   `>= 0`; never emit `NaN`/`Infinity` (guard every divisor with `max(1, x)`).
4. **Short history:** below a module's minimum sample count, return an explicit
   "insufficient data" result (`confidence: 'preliminary'` or `null`), never a
   misleading `0`.
5. **Rounding:** keep full precision internally; round only at the display boundary
   (integers for installs, one decimal for ratings, whole percent for growth).
6. **Missing channels:** absent GitHub / Open VSX / release data produces a documented
   neutral value plus a confidence downgrade — never an exception.

### 5.2 Health score (`src/metrics/healthScore.ts`)

| Component       | Weight | Normalization                                                                                    |
| --------------- | ------ | ------------------------------------------------------------------------------------------------ |
| Velocity        | 0.30   | `clamp01(recentInstallsPerDay / max(1, ownP75InstallsPerDay))`, up to 180 days of history          |
| Acceleration    | 0.20   | `clamp01(0.5 + (recentVelocity − priorVelocity) / (2 × max(1, abs(priorVelocity))))`              |
| Rating quality  | 0.15   | `clamp01((averageRating − 3.0) / 2.0)` when `ratingCount >= 3`, else `0.5`                        |
| Release cadence | 0.15   | `clamp01(1 − daysSinceLastRelease / 90)`, `0.5` when there are no releases                        |
| Community       | 0.10   | `clamp01(starDelta30 / max(1, ownP75StarDelta30))`                                                |
| Data freshness  | 0.10   | `clamp01(1 − hoursSinceLatestPoint / 48)`                                                         |

Definitions: *recent* = the last 30 days ending at `asOf`; *prior* = the 30 days before
that; `ownP75…` = 75th percentile of the extension's **own** daily values over the last
180 days (self-relative: the score never depends on other extensions).

```text
score = round(100 × Σ(weightᵢ × componentᵢ))      // componentᵢ already in [0, 1]
```

| Score | Grade     |
| ----- | --------- |
| ≥ 80  | excellent |
| 65–79 | healthy   |
| 45–64 | stable    |
| 25–44 | at-risk   |
| < 25  | declining |

- `insufficientData` when there are fewer than **14** data points or no complete 30-day
  window → return the computed score with `confidence: 'preliminary'`; the UI must show
  "Preliminary — more history needed".
- Fallbacks (`0.5`): no GitHub data (community), missing or fewer than 3 ratings (rating
  quality), no releases (cadence). **Each fallback used downgrades confidence by one
  level** (`high → medium → low`, floor `low`) and is named in `explanation`.
- `explanation` is one sentence plus the fallbacks used, e.g. "Healthy because installs
  are accelerating; GitHub data unavailable (neutral community score)."

### 5.3 Momentum gauge (`src/metrics/momentumGauge.ts`)

```text
score = clamp(0, 100, (computeMomentum(data, nowMs) + 1) × 50)   // signed [-1, 1] → [0, 100]
band  = score >= 80 ? 'explosive-growth'
      : score >= 60 ? 'growing'
      : score >= 40 ? 'stable'
      : score >= 20 ? 'slowing'
      :               'declining'
```

- **Existing inconsistency to fix (P2):** `computeMomentum` returns a signed value in
  `[-1, 1]`, but `MomentumBadge` and `MetricsPanel` display it as if it were `0–100`.
  Keep the signed value for ranking (portfolio sort, insight rules) and use
  `toMomentumScore(score) = (score + 1) × 50` for every displayed gauge/badge.
- `computeMomentum` semantics must not change without updating `useAllExtensionsData`
  sorting and the existing momentum tests.
- User-facing band labels: Explosive Growth / Growing / Stable / Slowing / Declining.


### 5.4 Milestone velocity (`src/metrics/milestones.ts`)

```text
targets = [100, 500, 1_000, 5_000, 10_000, 25_000, 50_000]

for each target:
  find first i where installs[i] >= target        // installs = running max (see below)
  if none          → reached=false, progressPct = min(100, latestInstalls / target × 100)
  if i == 0        → crossedAt = data[0].ts, daysFromStart = 0, progressPct = 100
  else:
    ratio         = (target − installs[i−1]) / (installs[i] − installs[i−1])
    crossedAt     = ts[i−1] + ratio × (ts[i] − ts[i−1])
    daysFromStart = (crossedAt − data[0].ts) / 86_400_000
```

- Crossings are **interpolated**, never snapped to the next sample.
- Use the **running maximum** of installs so a downward correction cannot produce a
  second crossing or a negative ratio.
- Empty series → every milestone `reached: false`, `progressPct: 0`; no `crossedAt`.
- `crossedAt`/`daysFromStart` are present only when `reached` is true.

### 5.5 Growth analyses (P3)

**Install cohort heatmap** (`src/metrics/cohorts.ts`)

- Reuse `computeDailyInstalls` (already spreads growth across multi-day collector gaps).
- Calendar mode: rows = `YYYY-MM`, columns = day 1–31; weekday mode: rows = ISO week,
  columns = Sun–Sat.
- Intensity uses **quantile buckets (0–4)**, not `value / max`, so one spike cannot
  flatten the rest. Empty/missing days render neutral with a `—` tooltip.

**Growth funnel decomposition** (`src/metrics/growthFunnel.ts`)

- Refactor `dailyInstalls.ts` to expose `computeDailyDeltas(data, getValue)` and keep
  `computeDailyInstalls` as a thin wrapper (no behavior change).
- Marketplace and Open VSX deltas are bucketed by week/month and are **additive**.
- GitHub stars and release markers are **signals on separate axes**, never stacked onto
  channel gains (release-driven installs are already inside Marketplace installs).

**Install spikes** (`src/metrics/spikes.ts`)

```text
dailyInstalls = computeDailyInstalls(data)
baseline      = trailing 30-day mean, σ = trailing 30-day standard deviation
isSpike       = zScore >= 2 AND installs >= max(10, 2 × trailingMean)
```

- Returns `{ date, installs, baseline, zScore, nearbyReleases, nearbyEvents, starDelta }`.
- Fewer than 30 days of history → no spikes (explicit "not enough history" state).
- Growth shows the top 5 with a link into the Insights investigation view.

### 5.6 Releases (P4)

**Impact** — unchanged from `computeReleaseImpact`: a release's window runs from its
`publishedAt` to the next release's `publishedAt`; the newest release runs to the latest
collected data point. No release belongs to two windows.

**Timeline** (`computeReleaseTimeline`)

```text
end            = nextRelease?.publishedAt ?? asOf
durationDays   = max(1, (end − publishedAt) / 86_400_000)
installsPerDay = impact.installsGained / durationDays
```

**Frequency** (`computeReleaseFrequency`)

```text
for each month in range:
  count               = releases with publishedAt in that month
  rollingAvgInterval  = mean gap in days between consecutive releases ending in that month
```

**Adoption curves** (`computeReleaseAdoptionCurves(releases, data, maxDays = 90)`)

- Baseline = `release.installsAtRelease` when it is a positive snapshot, otherwise the
  Marketplace installs interpolated at the release timestamp from the two surrounding
  samples.
- `cumulativeGain(d) = installsAt(release + d days) − installsAt(release)` for
  `d ∈ [0, maxDays]`, stopping at the next release date.
- Only releases with **≥ 3 days** of post-release data are plotted; excluded releases are
  listed with an explanatory note (never silently dropped).
- Newest-release rates are measured to the latest data point, not wall-clock time.


### 5.7 Forecasting (P5)

**Forecast cone** (`src/metrics/forecastCone.ts`)

1. Fit the selected model through `computeProjection` (linear / exponential /
   polynomial) on the selected series.
2. Residuals `e = y − ŷ`; residual standard error `se = sqrt(Σe² / (n − 2))`.
3. For a future index `x0`:

```text
Sxx              = Σ(x − x̄)²
predictionSE(x0) = se × sqrt(1 + 1/n + (x0 − x̄)² / Sxx)
expected(x0)     = model.predict(x0)
lower(x0)        = max(0, expected(x0) − z × predictionSE(x0))
upper(x0)        = expected(x0) + z × predictionSE(x0)        // z = 1.2816 (80%), 1.96 (95%)
```

4. Exponential models: fit in log space when possible, otherwise use a multiplicative
   band (`expected × exp(∓z × seLog)`).
5. `n < 14` **or** `r² < 0.3` → widen the band by 25 % and set `confidence: 'low'`; the
   UI must show a warning instead of presenting the forecast as fact.
6. Clamp all values at `>= 0`; cap the horizon at 24 months; bands must always bracket
   the expected line.

**Goal achievement predictor** (`src/metrics/goalProjection.ts`)

- Goal shape: `{ metric: 'marketplaceInstalls' | 'totalDownloads', target: number, targetDate?: string }`.
- Search `x0` from 1…730 days in daily steps for the first
  `model.predict(x0) >= target`; return `{ target, estimatedDate, daysRemaining, model,
  confidence, bestCaseDate, worstCaseDate, reachable }`.
- Best/worst case use the upper/lower cone; unreachable → `reachable: false` plus the
  maximum projected value (never a misleading date).
- Persist per extension in `localStorage` under `analytics:goals:<extensionId>` (P5
  `useGoals`); a corrupt/absent entry falls back to "no goal", never throws.

**Model comparison** — rank by R², but prefer **linear** when R² differs by < 0.02
(more stable, easier to explain). Always show why a model was selected.

**Backtest** (`src/metrics/backtest.ts`) — fit on data up to 30 days ago, predict the last
30 days, report MAE and MAPE ("Typical error: ±N installs (±X%)"). Hidden when there is
not enough history.

### 5.8 Benchmarks (P7)

**Percentile** (`src/metrics/benchmarks.ts`)

```text
percentile(value, peerValues) =
  (count(peer < value) + 0.5 × count(peer == value)) / count(peer) × 100
```

- Peer growth rate: `(latestInstalls − installsAtOldestSnapshotWithin28d) / installsAtOldestSnapshotWithin28d`.
- Peer without 28 days of snapshots → growth percentile `null` + "collecting history".
- The target extension is part of the peer set; duplicates are removed by id.
- Always display `n = peerValues.length` and the snapshot date next to a percentile.

**Positioning matrix** — X = `log10(max(1, installs))` (raw counts on tick labels);
Y = 28-day growth % clamped to `[-50, +200]` with an "off-scale" marker for outliers;
bubble size = `sqrt(ratingCount)` scaled to 8–28 px; quadrants split at the category
medians (Emerging / Rising Stars / Market Leaders / Declining); the target extension is
drawn last with a ring and label.

**Leaderboard timeline** — rank peers by installs per weekly snapshot, inverted Y axis
(rank 1 on top), top 10 peers + the target, remainder grouped as "Other"; tooltip
highlights rank changes ≥ 3.

**Data dependency** — no snapshot file ⇒ "Benchmark data is being collected"; live
competitor percentiles only when the user added competitors; peer growth is never
invented (§2.5).

### 5.9 GitHub correlation (P6)

**Weekly deltas** (`src/metrics/timeSeries.ts`) — bucket points into ISO weeks (UTC),
`weeklyDelta = last(metric, week) − last(metric, previousWeek)`; clamp **cumulative**
counters (stars, forks, contributions) at 0 because they can be corrected downward; keep
install deltas as measured but clamp burst-chart display at 0.

**Pearson correlation** (`src/metrics/correlation.ts`)

```text
r = Σ((x − x̄)(y − ȳ)) / sqrt(Σ(x − x̄)² × Σ(y − ȳ)²)
```

- `null` when either series has zero variance or fewer than 6 buckets.
- Strength labels: `|r| ≥ 0.7` strong, `0.4–0.7` moderate, `0.2–0.4` weak, `< 0.2` negligible.
- The UI always states the sample size and "correlation ≠ causation".

**Lag correlation** — for `lag ∈ [0, 8]` weeks correlate install gains at week `t` with
star gains at `t − lag`; return the best `|r|` only when `n >= 8`; positive lag = stars
lead installs.

**Normalized burst overlay** — `z = (value − mean) / max(σ, 1)`; raw values stay in the
tooltip; release counts use a separate categorical axis.


### 5.10 Insights (P8)

**Lifecycle** (`src/metrics/lifecycle.ts`) — rules evaluated in order; returns
`{ stage, confidence, evidence[], recommendedAction }`; no classification with fewer
than 30 days of data (`unknown` + explanation).

| Stage      | Primary rule                                                      | Supporting signals                              |
| ---------- | ----------------------------------------------------------------- | ----------------------------------------------- |
| Discovery  | age < 90 days **or** total installs < 500                          | positive momentum, recent release, low ratings  |
| Growth     | 90-day install slope > 0 **and** acceleration ≥ 0                  | momentum ≥ 60, growing stars, recent releases   |
| Expansion  | installs above the extension's own 70th percentile **and** velocity positive but decelerating | high install base, steady releases, rating ≥ 4.0 |
| Maturity   | velocity variance low over 90 days **and** momentum in 35–60        | stable rating, infrequent releases, high base   |
| Decline    | 90-day slope < 0 **or** momentum < 20                              | negative acceleration, star growth slowing, release gap > 90 days |

`confidence` is `high` when at least two supporting signals agree, else `medium`/`low`.

**Spike investigation** (`src/metrics/spikeInvestigation.ts`) — reuse `detectInstallSpikes`;
search a ±7-day window for releases, events (`data/events.json`), weekly star-gain
z-score ≥ 1.5, and release windows. Rank by proximity and signal strength; copy must say
"possible contributor", never "caused by".

**Acceleration waterfall** (`src/metrics/waterfall.ts`)

```text
start = installsGained(previous 30d)
end   = installsGained(current 30d)
delta = end − start
marketplace = currentMarketplaceDelta − previousMarketplaceDelta     (measured)
openVsx     = currentOpenVsxDelta − previousOpenVsxDelta             (measured)
release     = change in installs gained during release windows       (attribution estimate)
github      = change in star-driven installs proxy                   (attribution estimate)
residual    = delta − (marketplace + openVsx + release + github)
```

- The waterfall always reconciles: contributors + residual = delta.
- If `|residual| > 50 %` of delta, show "Unexplained variance" plus a methodology note
  instead of overclaiming.
- Attribution estimates are labelled as estimates in the UI.

**Insight engine** (`src/metrics/insights.ts`) — returns `Insight[]` sorted by priority.
Initial rules and thresholds (config object, unit-tested per rule):

| Rule                                                   | Priority |
| ------------------------------------------------------ | -------- |
| Momentum crossed a band boundary (either direction)     | high     |
| 30-day growth changed by more than ±25 % vs prior 30 d  | high     |
| A release delivered > 2× the median release impact      | medium   |
| No release in 90+ days while momentum is declining      | high     |
| Star growth and install growth strongly correlated (r ≥ 0.7) or strongly divergent | medium |
| Install percentile below the category median            | medium   |
| Forecast goal unreachable within 24 months              | high     |
| Rating dropped ≥ 0.3 with ≥ 3 ratings                   | critical |
| Data stale (> 48 h) or a channel missing                | low      |

- `minInsightCount = 1`: when no rule fires, emit a single "nothing notable" insight with
  the strongest available signal, never an empty feed.
- `InsightProvider` interface (`RuleBasedInsightProvider` ships now; an
  `LlmInsightProvider` can be added later without changing the UI contract — the default
  build makes no external AI call).

### 5.11 Threshold configuration rule

Each module exports its thresholds as a named, frozen config object next to the pure
function (`HEALTH_WEIGHTS`, `INSIGHT_THRESHOLDS`, `SPIKE_THRESHOLDS`, …). Rules:

- No threshold literal may appear inside a component.
- Tests import the config and assert boundary values on both sides of every threshold.
- Changing a threshold is a one-line change plus its boundary test — never a copy edit
  across files.


---

## 6. P0-06 — Fixture plan (0 / 1 / N registries + benchmarks)

### 6.1 Registry-state fixtures

| User's tracked extensions | Fixture(s)                                                                       | Status          |
| ------------------------- | -------------------------------------------------------------------------------- | --------------- |
| **0**                     | `fixtures/data/extensions-empty.json` (`[]`)                                      | ✅ added in P0  |
| **1**                     | `fixtures/data/extensions-single.json`                                            | ⏳ create in P1 |
| **N**                     | `fixtures/data/extensions.json` (2 entries), `extensions-multi.json` (3 entries)   | existing        |
| Unknown id                | reuse any registry fixture and request an id it does not contain                  | existing        |

Rules (enforced from P1 onward):

- Every sidebar/portfolio/workspace test stubs the registry with **0, 1 and N**.
- Never assert an extension count derived from the shipped `data/extensions.json`.
- Never assert a display name, id, category, or publisher the test did not supply itself.
- These fixtures are illustrative data, not product assumptions.

### 6.2 Existing analysis fixtures and what they cover

| Fixture                                    | Covers                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| `Veverke.chatwizard.json`                  | Full time series → health, momentum, velocity, peaks, projections, forecasts     |
| `Veverke.chatwizard.single-point.json`     | Insufficient-history states (preliminary health, "not enough data")             |
| `Veverke.chatwizard.no-openvsx.json`       | Missing channel (null `openVsx`) → neutral components, single-channel funnel     |
| `Veverke.chatwizard.releases.json`         | Release impact, timeline, frequency, adoption curves                            |
| `Veverke.chatwizard.monthly.json`          | Monthly rollups / export                                                        |
| `Veverke.fast-grower.json`, `…slow-grower.json` | Portfolio ranking, Top Movers, health distribution                        |
| `events.json`                              | Event annotations and spike-cause lookups                                       |
| `marketplace-response.json`, `openvsx-response.json`, `github-repos-response.json`, `package.json-*.json` | Collector adapter parsing |
| `marketplace-category-response.json`       | Benchmark peer contract (§1.4)                                                  |

### 6.3 Fixtures still to add (owner phase)

| Fixture                                       | Owner | Contents                                                                       |
| --------------------------------------------- | ----- | ------------------------------------------------------------------------------ |
| `extensions-single.json`                       | P1    | Exactly one registry entry (single-extension shortcut, one-item switcher)        |
| `marketplace-response-no-rating.json`          | P2    | Statistics without `averagerating`/`ratingcount` (rating fallback + downgrade)   |
| `stale-series.json`                            | P2    | Latest point > 48 h before wall clock (stale banner, data-quality insight)       |
| `github-stats-response.json`                   | P6    | With and without `contributionsBreakdown`; one zero-variance series              |
| `releases-empty.json`                          | P4    | `[]` → "no releases" KPI/empty state                                            |
| `benchmarks/ai.json`, `benchmarks/index.json`  | P7    | Two snapshots ≥ 28 days apart, plus a single-snapshot category                   |
| `benchmarks-missing`                           | P7    | Not a fixture: covered by `useBenchmarks` `tolerate404` behaviour                |

### 6.4 Benchmark fixture rules

- At most 25 peers per snapshot (the production page size).
- Peer ids are `<publisher>.<extension>`; a peer that is also a tracked extension is
  deduplicated by id, never counted twice.
- Every category file carries `population` so percentile tests can assert the disclosed
  sample size is the category population, not the peer count.
- Fixtures are re-recorded only through `scripts/spike-marketplace-category.mjs`
  (unmodified output) so an API contract is never hand-edited.


---

## 7. P0-07 — Validation commands and PR gates

### 7.1 Local commands

| Command                                                                  | Validates                                                        |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `npm run lint`                                                           | ESLint over `src`, `collect`, `extension`, `tests`                |
| `npx tsc --noEmit`                                                       | Types for `src`, `tests`, `collect`                               |
| `npx tsc -p tsconfig.node.json --noEmit`                                 | Configs + collector scripts                                       |
| `npm run test`                                                           | Vitest unit/component suite                                       |
| `npm run test -- --coverage`                                             | Coverage gates: 90 % lines/functions/statements, 88.6 % branches  |
| `npm run build`                                                          | `tsc` → `vite build` → `scripts/copy-data.mjs`                    |
| `npm run test:e2e`                                                       | Playwright against the built `dist/` bundle                       |
| `node scripts/verify-data.mjs`                                            | Sanity check of a committed time-series file                      |
| `node scripts/spike-marketplace-category.mjs --probe`                     | Live Marketplace contract (needs network; never in CI)            |
| `npm run verify:marketplace`                                             | Alias of the probe above                                          |
| `npx vitest run collect/__tests__/marketplace-category-response.test.ts`  | Recorded fixture contract (§1.4)                                  |

### 7.2 PR gates

1. **Every PR:** `npm run lint`, both `tsc` runs, `npm run test`, `npm run build`.
2. **Routing/UI PRs:** the phase's E2E spec ships in the same PR (never a follow-up).
3. **Metric modules:** boundary tests on both sides of every threshold; coverage must not
   drop below the gates in `vitest.config.ts`.
4. **Collector PRs:** fixture-based tests only — CI never calls the live Marketplace or
   GitHub APIs.
5. **Fixture PRs:** produced by the spike script; the contract test must stay green.
6. **Docs-only PRs:** CI skips automatically (`paths-ignore` in `.github/workflows/ci.yml`).
7. **No new dependency** without a written justification (what it replaces, bundle cost,
   maintenance risk) in the PR description.

### 7.3 Phase-gate mapping (§14.8)

| Phase | Gate                                                                                          |
| ----- | --------------------------------------------------------------------------------------------- |
| P0    | `npx tsc --noEmit` + fixture contract test (**satisfied in this phase**)                        |
| P1    | `npm run test`, `npm run test:e2e -- shell workspaces`, `npm run build`                         |
| P2–P8 | `npm run test -- <phase modules>`, `npm run test:e2e -- workspaces`                             |
| P9    | `npm run test`, `npm run lint`, `npm run build`, `npm run test:e2e`, `npm run build:extension`  |

---

## 8. Decisions deferred to later phases

| Decision                                              | Owner | Why deferred                                                                      |
| ----------------------------------------------------- | ----- | --------------------------------------------------------------------------------- |
| Add optional `primaryCategory` to `ExtensionEntry`     | P7    | Additive schema change; ships with its only consumer (benchmarks)                  |
| Goal object versioning in `localStorage`               | P5    | No goals exist yet; add a `version` field with the first writer                    |
| Benchmark snapshot cadence (weekly vs daily)           | P7    | Workflow cost; 28-day growth windows tolerate weekly                               |
| Top-25 peers vs full category scan                     | P7    | Revisit only if measured percentile error exceeds 5 pp in acceptance review        |
| Insight dedup/weighting when many rules fire           | P8    | Needs the full rule set to calibrate; P2 ships only the top 3                      |
| Visual-regression tooling                              | P9    | Not part of CI today; decide during the docs/a11y pass                             |
| Stale-data threshold as a user setting                 | P2    | Ship the documented 48 h constant first; make it configurable only if requested    |


---

## 9. §0.6 development-rules compliance

| Rule                              | How this phase complies                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Engineering best practices first   | Contract-first: API verified, decisions recorded, types frozen before any UI work                            |
| S.O.L.I.D.                         | Collector (acquisition), metrics (pure computation) and components (presentation) are separated by contract; `InsightProvider` is the documented extension point for a future AI layer |
| Established patterns               | Adapter (gallery → snapshot), Repository (committed JSON), Strategy (forecast models), Provider (insights)   |
| Modularity / testability           | Every formula is a pure module with an injected `MetricClock`; thresholds are exported config objects        |
| Simplicity over fanciness          | No new dependency; the spike tool is one dependency-free Node script using built-in `fetch`/`parseArgs`      |
| No hardcoded extension assumptions | Fixture and contract tests assert shape, never the shipped registry's ids, names, counts or categories       |
| No destructive migration           | All planned schema additions are optional and additive (`primaryCategory`, new benchmark files)               |
| Validation at the boundary         | The spike recorded the HTTP 400 payload and the `results[0].resultMetadata` quirk so adapters validate       |
| Documentation                      | This record + plan status updates + README docs index entry                                                  |

No rule required a deviation; nothing is recorded as accepted technical debt in P0.

---

## 10. Manual test checklist — executed

| Item                                                  | Result                                                                                        |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Route map and workspace IDs reviewed                  | ✅ §3.1/§3.2 — 7 workspaces, plural `forecasts`, index redirect to `overview`                   |
| Health/momentum/forecast/benchmark formulas reviewed  | ✅ §5.2, §5.3, §5.7, §5.8 — weights sum to 1.0, grade bands, cone bands, percentile formula     |
| Benchmark API path or fallback explicitly accepted    | ✅ §1 + §2 — API verified live (7 probe checks) plus a documented fallback matrix               |
| 0/1/N registry states and fixture plan reviewed       | ✅ §6 — `extensions-empty.json` added; `extensions-single.json` scheduled for P1                |

Verification actually executed in this phase:

```text
node --use-system-ca scripts/spike-marketplace-category.mjs --probe
  → 7/7 checks PASS (flags, category filter, paging, page overlap, case-insensitivity, 400)
node --use-system-ca scripts/spike-marketplace-category.mjs --category AI --page-size 5
  → fixture written; 5 peers; category population 5,942
node --use-system-ca scripts/spike-marketplace-category.mjs --extension <3 tracked ids>
  → per-extension categories recorded (§1.3)
npx tsc --noEmit                                                        → clean
npx vitest run collect/__tests__/marketplace-category-response.test.ts   → 7/7 pass
npm run lint                                                            → clean
```

> Local note: this machine trusts a corporate root CA that Node does not, hence
> `--use-system-ca`. CI and publisher machines run the script without the flag.

---

## 11. Exit gate

- The team agrees on the route map and sidebar model → **§3**.
- Benchmark data acquisition has a verified path **and** a documented fallback → **§1, §2**.
- No UI code was written against an unverified API assumption → the only source files
  touched in P0 are `src/types/analytics.ts` (types only), the spike script, the fixture,
  and the contract test.

**P1 may start.** Carry-forward obligations: P1-01 implements `WORKSPACES` exactly as
frozen in §3.2 with a contract test; P2/P3/P5/P7/P8 implement the formulas in §5 against
the types in §4; P7 consumes the contract in §1.5 and the storage layout in §2.3.

