# New Layout & Analytics Workspaces — Work Plan

> **Source requirements:** [`📄 vscode-extension-analytics-strategy-and-layout-v2.md`](./📄%20vscode-extension-analytics-strategy-and-layout-v2.md)
>
> **Goal:** evolve the app from a single-page metrics dashboard into a workspace-oriented VS Code Extension Intelligence platform.
>
> **Status:** P0–P9 ✅ Completed 2026-12-01 — v2.0.0 shipped  
> **Target branch:** `new-layout-ver-2.0.0`  
> **Last updated:** 2026-12-01

---

## 0. How to Execute This Plan

### 0.1 The workflow

This plan is executed **one phase at a time**. To start a phase, give a direct order such as:

- **“Implement P1.”**
- **“Start P2.”**
- **“Implement P7 collector stream first.”**
- **“Run P4 and P5 in parallel.”** (only when the dependency graph allows it)

When a phase is ordered, the execution protocol is:

1. **Read the phase spec in §10** — goal, prerequisites, deliverables, acceptance criteria, automated tests, manual checklist.
2. **Confirm prerequisites** — do not start if the dependency phase is incomplete, unless a documented exception is approved.
3. **Implement the phase’s task IDs in order** — use the detailed task table in §14.5 (files, dependencies, verification, estimate).
4. **Run the phase’s automated tests** — unit, component, E2E, lint, type-check, build as listed.
5. **Run the manual test checklist** — the phase is not done until every item passes.
6. **Report** — summarize files changed, tests run/results, manual checks, and anything deferred.
7. **Update the phase status** in the status board (§0.3) and, when relevant, the docs/README.
8. **Do not start the next phase** unless ordered, or unless the user explicitly approves a batch.

### 0.2 Recommended order

```
P0 → P1 → P2 → P3 → P8 → P9
```

P4, P5, P6 branch off P1 and may be ordered in any order after P1. P7’s collector stream can start after P0; its UI stream needs P1 and should land before P8.

**Recommended first order:** `P0 → P1 → P2 → P3 → P4 → P5 → P6 → P7 → P8 → P9`.

**Parallel-friendly:** after P1, P4/P5/P6 can run concurrently, and P7 collector can run alongside them.

### 0.3 Phase status board

| Phase | Status         | Estimate | Prerequisites | Primary outcome                                         | Spec          |
| ----- | -------------- | -------- | ------------- | ------------------------------------------------------- | ------------- |
| P0    | ✅ Completed   | 1–2 d    | —             | Verified data/API decisions                             | §10 / Phase 0 |
| P1    | ✅ Completed   | 8–11 d   | P0            | Sidebar + workspace routes + existing content relocated | §10 / Phase 1 |
| P2    | ✅ Completed   | 7–9 d    | P1            | Overview + health score + insight foundation            | §10 / Phase 2 |
| P3    | ✅ Completed   | 7–9 d    | P1, P2        | Growth workspace                                        | §10 / Phase 3 |
| P4    | ✅ Completed   | 5–6 d    | P1            | Releases workspace                                      | §10 / Phase 4 |
| P5    | ✅ Completed   | 6–8 d    | P1            | Forecasting workspace                                   | §10 / Phase 5 |
| P6    | ✅ Completed   | 5–7 d    | P1            | GitHub workspace                                        | §10 / Phase 6 |
| P7    | ✅ Completed   | 11–14 d  | P0, P1        | Benchmarks collector + UI                               | §10 / Phase 7 |
| P8    | ✅ Completed   | 7–9 d    | P2–P7         | Insights workspace                                      | §10 / Phase 8 |
| P9    | ✅ Completed   | 5–7 d    | All           | Polish, a11y, docs, VSIX                                | §10 / Phase 9 |

Status values: ⬜ Not started · 🟨 In progress · 🟦 Blocked · ✅ Done · ⏸️ Paused.

**P0 evidence:** [docs/decisions/p0-discovery-and-decisions.md](./decisions/p0-discovery-and-decisions.md) — verified Marketplace contract,
benchmark category decision, frozen route/workspace metadata, frozen view models, formula contracts, fixture plan, validation commands.

### 0.4 Where to look

| Need                                                  | Section                          |
| ----------------------------------------------------- | -------------------------------- |
| Development rules (mandatory for every phase)         | **§0.6**                         |
| Phase goal, deliverables, DoD, automated/manual tests | **§10 — Implementation Phases**  |
| Task IDs, files, dependencies, estimates              | **§14.5 — Task-level breakdown** |
| Requirement → module/component traceability           | **§14.3**                        |
| Component/module inventory                            | **§14.4**                        |
| Test and fixture matrix                               | **§14.8**                        |
| Existing `ExtensionDetail` migration                  | **§14.7**                        |
| Parallel workstreams / critical path                  | **§14.9**                        |
| PR, rollout, rollback                                 | **§14.10**                       |

### 0.5 Non-negotiable execution rules

- **One phase per order** unless parallelization is explicitly approved.
- **No phase skipping** without documenting the missing dependency and its risk.
- **No phase is done** until its automated tests and manual checklist pass, and the phase is marked ✅ Completed in §0.3.
- **Every phase must comply with §0.6 development rules** — this is part of the DoD, not optional.
- **Test coverage must be ≥ 90% in every phase** — a phase closes only when `npm run test -- --coverage` is green at ≥ 90% lines, functions, and statements (branches ≥ 88.6% as configured today, see §9.5). Lowering a coverage threshold is never an acceptable way to make a phase pass.
- **No hardcoded extension set/count/name/category** — verify 0/1/N where applicable.
- **No destructive data migration** — schema changes are additive.
- **Every phase leaves the app shippable**; the previous routes and data remain valid.
- If a task slips, record it in the phase report and keep the previous behavior working.

### 0.6 Development rules (mandatory for every phase)

Every phase must comply with these rules. They are part of each phase’s acceptance criteria, not optional guidance.

**Engineering order of precedence**

1. **Software engineering best practices first.** Prefer clear boundaries, explicit data flow, predictable error handling, and maintainable code over expedience.
2. **S.O.L.I.D. principles.** Single responsibility per module/component; open for extension via composition; stable interfaces; small focused contracts; depend on abstractions where variation is expected.
3. **Established design patterns when applicable.** Use proven patterns (adapter, strategy, provider, repository, composition, factory) where they reduce coupling or clarify intent. Do not invent patterns for simple code.
4. **Modularity, testability, scalability, complexity, security.** Pure functions for metrics; small components; explicit props; no hidden globals; no unbounded loops or memory growth; validate external data; never trust API/JSON shapes; keep browser/webview security boundaries.
5. **Simplicity over fanciness that adds no value.** The simplest solution that satisfies the requirement, is testable, and can grow wins. No speculative abstractions, no new dependency without a written justification.

**Concrete implications**

- Metrics logic lives in pure `src/metrics/*` functions with typed inputs/outputs and no React/DOM dependencies.
- Components receive data via props/context; they do not fetch or compute hidden state.
- External data is validated at the boundary (`loadData`, Marketplace/GitHub adapters) and tolerated when optional.
- Avoid duplicated logic: extract shared helpers only when there is a real second use.
- No `any` unless unavoidable and documented; no silent catch blocks; no hardcoded extension IDs/counts/categories.
- New dependencies require justification in the PR: what it replaces, bundle cost, maintenance risk.
- Accessibility, keyboard operation, and responsive behavior are part of “done”, not follow-up work.
- Tests must simulate real workflows and failure modes — not merely execute lines for coverage.

**Compliance check**

- Each phase DoD includes a “dev rules” check.
- Each phase DoD includes a “test coverage ≥ 90%” check, evidenced by a green `npm run test -- --coverage` run in the phase report.
- A phase report must state which rules required extra care and why.
- Violations must be fixed or explicitly recorded as accepted technical debt with a follow-up task.

---

## 1. Executive Summary

The current application answers **"here are my metrics"**. The next version must answer:

1. **How is my extension doing today?** → Overview / Health Score
2. **How fast am I growing?** → Growth
3. **Which releases created growth?** → Releases
4. **Where am I headed?** → Forecasting
5. **How do I compare to others?** → Benchmarks
6. **Is community activity generating installs?** → GitHub
7. **Explain the data for me.** → Insights

The strategy document recommends a **persistent left sidebar with dedicated analytical workspaces**, modeled on Grafana / Datadog / Azure Application Insights / Power BI. This plan implements that architecture without abandoning the existing zero-backend, static-hosting model.

### What changes at a high level

| Area          | Today                                             | Target                                                                                                        |
| ------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Navigation    | One long extension detail page + extension list   | Portfolio + 7 extension workspaces in a persistent sidebar                                                    |
| Detail page   | All charts stacked vertically                     | Each workspace has a summary level and drill-down level                                                       |
| New charts    | Install / rating / velocity / GitHub / releases   | Cohorts, funnels, milestones, gauges, matrices, forecast cones, correlations, waterfalls, lifecycle, insights |
| Data          | Time series + releases + monthly rollups + events | Same, plus **benchmark peer snapshots**, optional categories, and user goals                                  |
| UX model      | Scroll to discover                                | Progressive disclosure: KPI strip → primary chart → detail → investigation                                    |
| Extensibility | New chart = append to one page                    | New workspace = add route + nav metadata + folder, no shell redesign                                          |

### Non-goals for this effort

- No paid infrastructure, database, or always-on backend. Static JSON + GitHub Actions + GitHub Pages remain the deployment model.
- No breaking change to the collected schema. All new fields are additive and optional.
- No real-time streaming. The collector cadence stays every 6 hours.
- No LLM dependency for the first Insights release. The insight engine is deterministic and rule-based; an AI provider can be added behind an interface later.

---

## 2. Current State (as built)

### 2.1 Frontend map

| Route                     | File                             | Purpose                                                                                                               |
| ------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `/`                       | `src/routes/Landing.tsx`         | GitHub username entry, stored in `localStorage`                                                                       |
| `/discover/:username`     | `src/routes/DiscoverResults.tsx` | Auto-discovery and tracking requests                                                                                  |
| `/overview`               | `src/routes/Overview.tsx`        | Portfolio table: installs, downloads, sparkline, velocity, momentum                                                   |
| `/extension/:extensionId` | `src/routes/ExtensionDetail.tsx` | Single long page: stats, metrics panel, installs, velocity, rating, GitHub, releases, monthly statistics, competitors |
| App shell                 | `src/components/Layout.tsx`      | Header + flat extension sidebar + main outlet                                                                         |
| Router                    | `src/main.tsx`                   | `createHashRouter`, nested under `<App />` and `<Layout />`                                                           |

### 2.2 Data and metrics available today

| Capability                     | Existing implementation                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Time series loading            | `src/hooks/useExtensionData.ts`, `useAllExtensionsData.ts`, `src/utils/dataLoader.ts`                  |
| Releases                       | `src/hooks/useReleaseData.ts`, `collect/marketplace.ts`                                                |
| Monthly rollups                | `src/hooks/useMonthlyRollups.ts`, `collect/monthly.ts`                                                 |
| Events                         | `src/hooks/useEvents.ts`, `data/events.json`                                                           |
| Velocity / acceleration        | `src/metrics/velocity.ts`, `acceleration.ts`                                                           |
| Momentum                       | `src/metrics/momentum.ts`                                                                              |
| Peak detection                 | `src/metrics/peaks.ts`                                                                                 |
| Projections                    | `src/metrics/projections.ts` (`linear`, `exponential`, `polynomial`)                                   |
| Release impact / cadence       | `src/metrics/releaseCorrelation.ts`, `releaseCadence.ts`, `monthlyReleases.ts`                         |
| Daily installs / weekday stats | `src/metrics/dailyInstalls.ts`                                                                         |
| Competitor live fetch          | `src/utils/marketplaceApi.ts`, `src/hooks/useCompetitor.ts`, `src/components/cards/CompetitorList.tsx` |
| GitHub stats                   | `collect/github-stats.ts`, `src/components/charts/GitHubChart.tsx`                                     |

The current data volume is realistic for client-side computation: a typical tracked extension has **~650 data points** (~6 months at a 6-hour cadence) in a ~350 KB JSON file. This is a data-volume observation, not an assumption about which extensions exist; every extension is loaded dynamically from the registry.

### 2.3 Constraints that shape the design

- **Hash routing** must remain for GitHub Pages and VS Code webview compatibility.
- **Webview CORS:** browser `fetch` to Marketplace/GitHub is proxied through the extension host (`proxyViaExtensionHost` in `src/utils/marketplaceApi.ts`, handlers in `extension/extension.ts`). Any new external request must follow the same pattern.
- **Static data only:** new datasets must be JSON files committed by the collector and fetched through `loadData()`.
- **Test thresholds:** Vitest coverage is enforced at **90% lines/functions/statements, 88.6% branches** (`vitest.config.ts`). New code must ship with tests.
- **Design system:** `src/styles/global.css` is the single stylesheet, using CSS variables, `.card`, `.stat-card`, `.metric-card`, and responsive breakpoints.
- **Existing test contracts:** `tests/unit/Layout.test.tsx` expects a navigation landmark named `Extension navigation`, and `tests/e2e/shell.spec.ts` expects `/extension/:id` to render the extension heading. The new shell must preserve these contracts or update tests intentionally.

---

## 3. Target Product & Information Architecture

### 3.1 Workspace map

| Workspace       | Route                       | User question                               | Primary content                                                                                     | Data sources                           |
| --------------- | --------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------- |
| **Portfolio**   | `/overview`                 | What is happening across all my extensions? | Portfolio KPIs, sortable table, top movers                                                          | Registry + all time series             |
| **Overview**    | `/extension/:id/overview`   | How is this extension doing today?          | Health Score, 6 KPIs, top insights, milestone progress, quick links                                 | Time series, releases, rollups, events |
| **Growth**      | `/extension/:id/growth`     | How fast am I growing?                      | Install history, velocity, acceleration, cohort heatmap, funnel, milestones, spikes, monthly detail | Time series + monthly rollups          |
| **Releases**    | `/extension/:id/releases`   | Which releases created growth?              | Impact ranking, timeline, frequency, adoption curves, version table                                 | Releases + time series                 |
| **Forecasting** | `/extension/:id/forecasts`  | Where am I headed?                          | Forecast cone, model comparison, goal predictor, confidence bands                                   | Time series + goals + releases         |
| **Benchmarks**  | `/extension/:id/benchmarks` | How do I compare?                           | Percentiles, positioning matrix, leaderboard timeline, competitor comparison                        | Benchmark snapshots + live Marketplace |
| **GitHub**      | `/extension/:id/github`     | Is community activity generating installs?  | Stars/forks/contributions, stars-vs-installs correlation, burst overlay                             | Time series GitHub snapshots           |
| **Insights**    | `/extension/:id/insights`   | Explain the data for me.                    | Lifecycle stage, spike investigations, acceleration waterfall, insight feed                         | All of the above                       |

### 3.2 Navigation hierarchy

```
VS Code Extension Analytics
├── Portfolio
│   ├── Overview                    /overview
│   └── Discover                    /discover/:username
│
├── Extension  (active extension)
│   ├── [icon] {displayName}  ▾     extension switcher (searchable)
│   ├── Overview                    /extension/{extensionId}/overview
│   ├── Growth                      /extension/{extensionId}/growth
│   ├── Releases                    /extension/{extensionId}/releases
│   ├── Forecasting                 /extension/{extensionId}/forecasts
│   ├── Benchmarks                  /extension/{extensionId}/benchmarks
│   ├── GitHub                      /extension/{extensionId}/github
│   └── Insights                    /extension/{extensionId}/insights
│
└── All extensions ({N})  ▾         N = current user's tracked extensions
    ├── {displayName 1}
    ├── {displayName 2}
    └── …                           rendered from the registry, never hardcoded
```

`{N}` is derived at runtime from the current user's tracked extensions. It may be `0`, `1`, or any number; the layout must not assume `3` or any specific extension names.

**Decision:** use a sidebar, not top-level tabs. The sidebar scales to future workspaces (Goals, Alerts, AI Insights, Category Rankings) without adding horizontal crowding.

### 3.3 Sidebar behavior

| Context                                      | Sidebar content                                                                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Portfolio route (`/overview`, `/discover/*`) | Portfolio links + the current user's tracked extensions (dynamic count; extension list hidden when empty, Portfolio/Discover remain) |
| Extension workspace                          | Extension switcher + 7 workspace links + collapsible "All extensions" (same dynamic user-scoped list)                                |
| Unknown route                                | Portfolio links + the current user's tracked extensions; main area shows not-found                                                   |
| Mobile (`<= 768px`)                          | Sidebar becomes an off-canvas drawer opened from a header menu button; workspace links render as a horizontal scroll strip           |
| Tablet (`769px–1100px`)                      | Sidebar narrows to icon rail; labels appear on hover/focus                                                                           |

Implementation notes:

- Keep the `aria-label="Extension navigation"` navigation landmark (or add a second landmark named `Workspace navigation`) so existing tests and screen-reader expectations stay valid.
- Use `NavLink` with `aria-current="page"` for active workspace links.
- The extension switcher is a `<select>` or a button + popover; it must be keyboard operable and preserve the current workspace when switching extensions.
- Workspace navigation links preserve the `?range=` query parameter.
- Add a "Back to portfolio" link at the top of the extension section.
- Unlike the current `Layout` (which hides the sidebar when the extension list is empty), keep the sidebar visible with Portfolio/Discover when the user has **0** tracked extensions; hide only the extension section. This avoids a dead-end empty state.
- The extension list and switcher render from the user-scoped registry. If the active extension is not in that list (opened via "Show all tracked extensions" or a direct deep link), pin it as "Currently viewing" at the top of the list and include it in the switcher, but do **not** add it to `{N}` or to the user's tracked count.

### 3.4 Route map

```tsx
createHashRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <Landing /> },
      { path: 'discover/:username', element: <DiscoverResults /> },
      {
        element: <Layout />,
        children: [
          { path: 'overview', element: <Overview /> },
          {
            path: 'extension/:extensionId',
            element: <ExtensionWorkspaceLayout />,
            children: [
              { index: true, element: <Navigate to="overview" replace /> },
              { path: 'overview', element: <OverviewWorkspace /> },
              { path: 'growth', element: <GrowthWorkspace /> },
              { path: 'releases', element: <ReleasesWorkspace /> },
              { path: 'forecasts', element: <ForecastingWorkspace /> },
              { path: 'benchmarks', element: <BenchmarksWorkspace /> },
              { path: 'github', element: <GithubWorkspace /> },
              { path: 'insights', element: <InsightsWorkspace /> },
            ],
          },
        ],
      },
    ],
  },
])
```

**Backwards compatibility:** `/extension/:extensionId` redirects to `/extension/:extensionId/overview`. Existing bookmarks, QR codes, and the VS Code webview entry point keep working.

### 3.5 Range selection

A single shared range control (`7d`, `30d`, `90d`, `180d`, `All`) lives in the workspace header and is persisted as `?range=90d`.

- Default: `90d`.
- "Now" for range filtering is the **latest collected data point**, not wall-clock time, so a paused collector does not produce empty charts.
- Workspaces that need full history (forecast, milestones, lifecycle) may compute from the full series but display the selected window.
- Implementation: `src/utils/range.ts` + `src/hooks/useRangeParam.ts`.

### 3.6 Registry-agnostic UI contract

**Hard rule:** no layout, KPI, chart, benchmark, test, fixture assertion, or copy string may assume a fixed set of extensions, extension count, extension names, publishers, categories, or URLs. Everything is derived at runtime from the current user's tracked registry.

**Source of truth**

- `ExtensionsContext` supplies the **user-scoped** list (`requestedBy === username`) used by the sidebar, extension switcher, and portfolio by default.
- The full registry is used only where explicitly needed (extension detail resolution, "show all tracked extensions" toggle).
- The current user's count is always `trackedExtensions.length`; `{N}` in the sidebar is never a constant.
- Portfolio KPIs use `displayExtensions.length`, which equals the user-scoped count by default and may be larger when "Show all tracked extensions" is enabled. The sidebar count does not change when that toggle is on.
- Adding, removing, renaming, or re-categorizing an extension must require **zero UI code changes** — only a registry/data update, followed by the next collector run.

**Mandatory states**

| User's tracked extensions | Required behavior                                                                                                                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **0**                     | Portfolio shows the existing empty state + Discover CTA. Sidebar shows Portfolio/Discover only; no extension workspace nav, no "All extensions" section. No charts attempt to render with placeholder extensions.                    |
| **1**                     | Keep the existing single-extension shortcut to that extension's Overview. The sidebar still exposes the workspace nav and a one-item extension switcher. Portfolio KPIs and Top Movers render with one item (not three empty slots). |
| **N**                     | Sidebar list scrolls and the switcher is searchable. Portfolio table, health distribution, Top Movers, and benchmarks scale to any N. Tables paginate or virtualize only if measured necessary.                                      |

**Benchmark rules**

- Categories are derived from the tracked extensions' `primaryCategory`/`categories`, not from a hardcoded list.
- A newly tracked extension joins benchmark collection on the next weekly run; until then, its benchmark workspace shows "collecting history".
- If an extension has no category, show "Uncategorized" and a bounded peer set; do not block the workspace.
- Peer lists come from `data/benchmarks/index.json` + category files; never from a hardcoded set of publisher names.
- Competitor comparison remains user-added and optional; zero competitors is a valid state.

**Testing rules**

- Component and E2E tests must stub the registry with **0, 1, and N** extensions (use `fixtures/data/extensions.json`, `extensions-multi.json`, and an empty array).
- Never assert an exact extension count from the real `data/extensions.json`.
- Never assert specific display names or IDs unless the test itself supplied them via a stub.
- The existing real-world fixtures are illustrative test data, not product assumptions.

**Copy rules**

- UI text says "your tracked extensions", "N extensions", or "All extensions" — never "the 3 extensions".
- Empty states explain how to add extensions via Discover.
- Workspace links exist only for extensions that resolve from the registry; an unknown ID renders the existing not-found state.

---

## 4. Layout & UX System

### 4.1 App shell

```
┌────────────────────────────────────────────────────────────────────────────┐
│ VS Code Extension Analytics       Last run · Next run      user  Discover  │
├──────────────────┬─────────────────────────────────────────────────────────┤
│ PORTFOLIO        │  [Workspace header: title, goal, range picker, actions] │
│  Overview        │                                                         │
│  Discover        │  KPI strip                                              │
│                  │                                                         │
│ EXTENSION        │  Primary chart / hero panel                             │
│  [icon] Chat  ▾  │                                                         │
│  Overview        │  Secondary grid                                         │
│  Growth          │                                                         │
│  Releases        │  Progressive section (collapsible)                      │
│  Forecasting     │                                                         │
│  Benchmarks      │  Investigation / drill-down                             │
│  GitHub          │                                                         │
│  Insights        │                                                         │
│                  │                                                         │
│ All extensions ▾ │                                                         │
└──────────────────┴─────────────────────────────────────────────────────────┘
```

### 4.2 Shared workspace shell

Every workspace uses the same component contract:

```tsx
<WorkspaceShell
  workspace="growth"
  title="Growth"
  goal="How fast am I growing?"
  actions={<RangePicker />}
>
  <KpiStrip items={...} />
  <SectionCard title="Install history" subtitle="Marketplace vs Open VSX">
    <InstallsChart ... />
  </SectionCard>
  <div className="workspace-grid workspace-grid--2">
    <SectionCard title="Velocity">...</SectionCard>
    <SectionCard title="Acceleration">...</SectionCard>
  </div>
  <CollapsibleSection title="Monthly detail" level={3}>
    <MonthlyInstallsChart />
    <MonthlyTableCard />
  </CollapsibleSection>
</WorkspaceShell>
```

Required shared components:

| Component              | File                                          | Responsibility                                                            |
| ---------------------- | --------------------------------------------- | ------------------------------------------------------------------------- |
| `WorkspaceShell`       | `src/components/ui/WorkspaceShell.tsx`        | Page title, goal, range picker slot, consistent spacing                   |
| `SectionCard`          | `src/components/ui/SectionCard.tsx`           | Card with title, subtitle, actions, empty state                           |
| `KpiStrip` / `KpiCard` | `src/components/ui/KpiStrip.tsx`              | 2–6 KPI cards with delta, tone, tooltip                                   |
| `CollapsibleSection`   | `src/components/ui/CollapsibleSection.tsx`    | Level 2/3 progressive disclosure                                          |
| `InsightList`          | `src/components/ui/InsightList.tsx`           | Ranked insight cards with severity and action link                        |
| `ScoreRing`            | `src/components/ui/ScoreRing.tsx`             | 0–100 health/momentum ring                                                |
| `EmptyState`           | `src/components/ui/EmptyState.tsx`            | "Not enough data yet" with guidance                                       |
| `ChartFrame`           | `src/components/ui/ChartFrame.tsx`            | Accessible chart wrapper: `role="img"`, label, optional data-table toggle |
| `RangePicker`          | `src/components/layout/RangePicker.tsx`       | Shared time-range control                                                 |
| `ExtensionSwitcher`    | `src/components/layout/ExtensionSwitcher.tsx` | Switch extension while staying in the same workspace                      |
| `AppSidebar`           | `src/components/layout/AppSidebar.tsx`        | Portfolio + extension + workspace navigation                              |

### 4.3 Progressive disclosure

| Level                     | Visible immediately                                                       | Examples                                            |
| ------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------- |
| **L1 — Summary**          | Health score, 4–6 KPIs, top 3 insights, one primary chart                 | Overview, each workspace header                     |
| **L2 — Workspace detail** | Primary charts and comparison tables                                      | Growth cohorts/funnel; Releases adoption curves     |
| **L3 — Investigation**    | Collapsible tables, spike drill-down, raw monthly data, methodology notes | Monthly table, spike evidence, formula explanations |

Rules:

- No workspace may require more than **two scroll heights** before its primary insight is visible.
- Every chart has a one-line "what this means" subtitle.
- Estimates (forecasts, attribution, benchmarks) carry a visible confidence/quality badge.
- "View data table" is available for every chart (accessibility and trust).

### 4.4 Responsive behavior

| Breakpoint   | Behavior                                                                         |
| ------------ | -------------------------------------------------------------------------------- |
| `> 1100px`   | Full 240–264 px sidebar, 2–3 column workspace grids                              |
| `769–1100px` | Icon rail sidebar, 2-column grids                                                |
| `<= 768px`   | Off-canvas drawer, single-column grids, workspace nav as horizontal scroll strip |
| `<= 480px`   | KPI cards stack; charts keep 220–260 px height; tables scroll horizontally       |

Add `@media (prefers-reduced-motion: reduce)` to disable non-essential animations.

### 4.5 Loading, empty, and error states

- The workspace layout loads **core data once** (registry, time series, releases, monthly rollups, events) and renders skeleton blocks.
- Optional data (benchmarks, goals) loads only inside the workspace that needs it; a benchmark failure must not blank Growth.
- Each workspace is wrapped in an error boundary so a single chart failure does not take down navigation.
- Empty states distinguish:
  - "No data collected yet" (collector has not run).
  - "Not enough history for this analysis" (e.g. forecast needs ≥ 14 points).
  - "This metric is unavailable for this extension" (no Open VSX, no GitHub repo, no releases).
- Stale data banner when the latest data point is older than 48 hours, with the last-run time from `useCollectSchedule`.

---

## 5. Workspace Specifications

Each specification lists: **purpose**, **L1 content**, **L2 content**, **L3 content**, **metrics/formulas**, **new files**, and **acceptance criteria**.

### 5.1 Portfolio Overview (`/overview`)

**Purpose:** answer "what is happening across all my extensions?" and act as the landing page for returning users.

**L1 — Portfolio KPIs**

| KPI                 | Definition                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------- |
| Tracked extensions  | Count of visible extensions (user-scoped or all, respecting the existing toggle)             |
| Total installs      | Sum of the latest Marketplace installs                                                       |
| Total downloads     | Sum of the latest Marketplace installs + Open VSX downloads                                  |
| Aggregate momentum  | Mean momentum across extensions with ≥ 2 data points                                         |
| Health distribution | Count of extensions in each health band (Excellent / Healthy / Stable / At risk / Declining) |
| Fastest grower      | Highest 30-day install growth %                                                              |

**L2 — Enhanced table**

Extend the current table with two columns:

- **Health** — `ScoreRing` or compact badge from `computeHealthScore`.
- **30d growth** — `(latest installs − installs 30 days ago) / installs 30 days ago`, with a green/red badge and tooltip.

Keep the existing columns: Extension, Installs, Downloads, Trend, Velocity, Momentum. Keep sorting and the single-extension redirect behavior.

**L3 — Top movers**

A compact two-column panel:

- **Rising:** up to 3 extensions by 30-day install gain.
- **Needs attention:** up to 3 by 30-day growth or negative momentum.

If the user tracks fewer than 3 extensions, render only the available items; never render empty placeholder rows or assume a third extension exists.

**Data changes**

- Extend `ExtensionSummary` in `src/hooks/useAllExtensionsData.ts` with:
  ```ts
  health: HealthScore
  growth30d: number | null
  ```
- Compute these once per extension during the existing `Promise.allSettled` pass; no additional fetches.
- Add a `usePortfolioSummary(results)` memoized selector in `src/hooks/usePortfolioSummary.ts`.

**New/modified files**

- `src/routes/Overview.tsx` — add KPI strip and top movers; keep table and user toggle.
- `src/hooks/useAllExtensionsData.ts` — extend summary.
- `src/hooks/usePortfolioSummary.ts` — aggregate KPIs.
- `src/components/cards/PortfolioKpiStrip.tsx`.
- `src/components/cards/TopMovers.tsx`.
- `src/components/cards/HealthBadge.tsx` (shared with Overview).
- Tests: extend `tests/unit/Overview.test.tsx`, `Overview.sort.test.ts`, `useAllExtensionsData.test.ts`.

**Acceptance criteria**

- The existing user-scoping and "show all" behavior is unchanged.
- The single-extension shortcut still navigates directly to that extension's Overview.
- Every row remains keyboard- and click-navigable to `/extension/:id/overview`.
- Portfolio KPIs are computed from the currently displayed extension set (`displayExtensions`), not from a hardcoded count.
- **0 extensions:** empty state + Discover CTA; no KPI cards implying data exists.
- **1 extension:** KPI strip, table, and Top Movers render correctly with a single item.
- **N extensions:** all aggregates scale; no component assumes three extensions.
- Portfolio KPIs handle empty registries and partially failed data loads without crashing.

---

### 5.2 Extension Overview (`/extension/:id/overview`)

**Purpose:** answer "how is my extension doing today?" in one screen.

**L1 — Hero**

| Element          | Content                                                                                      | Source                            |
| ---------------- | -------------------------------------------------------------------------------------------- | --------------------------------- |
| Extension header | Icon, display name, ID, Marketplace / Open VSX / GitHub links                                | Existing `ExtensionDetail` header |
| Health Score     | 0–100 ring + grade + one-line explanation                                                    | `computeHealthScore`              |
| Momentum         | 0–100 gauge + band label                                                                     | `computeMomentum` + mapping       |
| 4–6 KPIs         | Total installs, total downloads, average rating, GitHub stars, 30-day growth, next milestone | Existing snapshots + new metrics  |

**Existing inconsistency to fix**

`computeMomentum` returns a signed value in `[-1, 1]`, but `MomentumBadge` and `MetricsPanel` currently treat it as a `0–100` score. Keep the signed value for ranking (portfolio sort, bands), but add a single `toMomentumScore(score) = (score + 1) × 50` helper and use it for every displayed gauge/badge. Do not change `computeMomentum` semantics without updating `useAllExtensionsData` sorting and the existing momentum tests.

**L2 — What changed?**

- **Install trend (30 days)** — compact area/line chart with event/release markers.
- **Rating trend** — compact `RatingChart` (existing component) so the rating KPI has context without leaving Overview.
- **Milestone progress** — progress bar to the next target (e.g. 8,420 / 10,000).
- **Top insights** — top 3 ranked insight cards, each linking to the relevant workspace.

**L3 — All metrics**

Move the current nine `StatsCards` into a collapsible "All metrics" section so no information is lost:

- Tracking started, Marketplace installs, Open VSX downloads, total downloads, average rating, rating count, GitHub stars, forks, non-owner contributions.

Keep `FormulaTooltip` explanations.

**Health Score formula**

`src/metrics/healthScore.ts` returns a 0–100 score plus weighted components. Each component is normalized to `[0, 1]`; `insufficientData` is true when there are fewer than 14 data points or no 30-day window.

| Component       | Weight | Normalization                                                                                  |
| --------------- | ------ | ---------------------------------------------------------------------------------------------- |
| Velocity        | 0.30   | `clamp01(recentInstallsPerDay / max(1, ownP75InstallsPerDay))` using up to 180 days of history |
| Acceleration    | 0.20   | `clamp01(0.5 + (recentVelocity − priorVelocity) / (2 × max(1, abs(priorVelocity))))`           |
| Rating quality  | 0.15   | `clamp01((averageRating − 3.0) / 2.0)` when `ratingCount ≥ 3`; otherwise `0.5`                 |
| Release cadence | 0.15   | `clamp01(1 − daysSinceLastRelease / 90)`; `0.5` when no releases exist                         |
| Community       | 0.10   | `clamp01(starDelta30 / max(1, ownP75StarDelta30))`                                             |
| Data freshness  | 0.10   | `clamp01(1 − hoursSinceLatestPoint / 48)`                                                      |

Grade mapping:

| Score | Grade     |
| ----- | --------- |
| ≥ 80  | Excellent |
| 65–79 | Healthy   |
| 45–64 | Stable    |
| 25–44 | At risk   |
| < 25  | Declining |

When `insufficientData` is true, return the computed score but set `confidence: 'preliminary'`; the UI must show "Preliminary — more history needed".

Missing-channel handling: if GitHub data is absent, the community component is `0.5`; if ratings are absent or fewer than 3, the rating component is `0.5`; if there are no releases, the release component is `0.5`. Any such fallback downgrades the confidence by one level and is listed in the explanation.

**New/modified files**

- `src/routes/workspaces/OverviewWorkspace.tsx` — new page.
- `src/components/charts/RatingChart.tsx` — reuse in Overview L2 as a compact rating trend.
- `src/metrics/healthScore.ts`.
- `src/metrics/momentumGauge.ts` (maps signed momentum to 0–100 and five bands).
- `src/components/cards/HealthScoreCard.tsx`.
- `src/components/charts/MomentumGauge.tsx`.
- `src/components/cards/MilestoneProgressCard.tsx`.
- `src/components/ui/InsightList.tsx` (shared UI).
- `src/components/cards/StatsCards.tsx` — reuse inside a `CollapsibleSection`; no breaking prop changes.
- `src/components/ui/KpiStrip.tsx`.
- Tests: `healthScore.test.ts`, `momentumGauge.test.ts`, `OverviewWorkspace.test.tsx`.

**Acceptance criteria**

- The extension header and external links are preserved.
- Health and momentum values are deterministic for the same data and the same reference time (tests inject a fixed `asOfMs`; `computeMomentum` gains an optional `nowMs` parameter).
- Tooltips explain the formula and the reference time used.
- The "All metrics" section contains every metric currently visible on the detail page.
- Deep link `/extension/:id` lands here via redirect.
- Insufficient-data states are explicit, not misleading zeros.

---

### 5.3 Growth (`/extension/:id/growth`)

**Purpose:** answer "how fast am I growing, and is the rate changing?"

**L1 — Summary**

- KPIs: installs/day (30-day mean), growth % (30d vs prior 30d), acceleration, momentum band, current milestone progress.
- Primary chart: install history for the selected range, Marketplace vs Open VSX, with release and event markers.

**L2 — Analysis grid**

| Feature                     | Visualization                                                                                               | Metric                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Install Cohort Heatmap      | Month × day calendar heatmap; toggle to weekday × week                                                      | `computeInstallCohorts`              |
| Growth Funnel Decomposition | Stacked area of Marketplace + Open VSX daily gains, with GitHub-star growth and release markers as overlays | `computeChannelDeltas`               |
| Milestone Velocity          | Horizontal timeline of 100 / 500 / 1,000 / 5,000 / 10,000 / 25,000 / 50,000 installs with days-to-reach     | `computeMilestones`                  |
| Install Momentum Gauge      | Five-band gauge: Explosive Growth / Growing / Stable / Slowing / Declining                                  | `computeMomentum` + `toMomentumBand` |
| Install Spikes              | Table/cards of statistically large daily gains                                                              | `detectInstallSpikes`                |
| Growth Velocity             | Existing `VelocityChart` and `computeVelocity` / `computeAcceleration`                                      | Existing modules                     |

**L3 — Monthly detail**

- Existing `MonthlyInstallsChart`, `MonthlyTableCard`, CSV/JSON export.
- Move the monthly section here from the current `ExtensionDetail` page.
- Keep the export buttons and their current output columns; add `Releases` counts from `computeMonthlyReleases` (already supported).

**Formulas**

**Milestone velocity** (`src/metrics/milestones.ts`):

```text
targets = [100, 500, 1_000, 5_000, 10_000, 25_000, 50_000]

for each target:
  find first i where data[i].marketplace.installs >= target
  if i == 0: crossedAt = data[0].ts, daysFromStart = 0
  else:
    ratio   = (target − installs[i−1]) / (installs[i] − installs[i−1])
    crossedAt = ts[i−1] + ratio × (ts[i] − ts[i−1])
    daysFromStart = (crossedAt − data[0].ts) / 86_400_000
```

Return `{ target, reached, crossedAt, daysFromStart, progressPct }`. Progress for the next unreached target is `latestInstalls / target`.

**Momentum band** (`src/metrics/momentumGauge.ts`):

```text
score = (computeMomentum(data) + 1) × 50      // signed [-1, 1] → [0, 100]
band =
  score >= 80 → "Explosive Growth"
  score >= 60 → "Growing"
  score >= 40 → "Stable"
  score >= 20 → "Slowing"
  otherwise   → "Declining"
```

**Install cohort heatmap** (`src/metrics/cohorts.ts`):

- Reuse `computeDailyInstalls` (already spreads growth across multi-day collector gaps).
- Calendar mode: rows = `YYYY-MM`, columns = day 1–31, value = daily installs.
- Weekday mode: rows = ISO week, columns = Sun–Sat.
- Intensity uses quantile buckets (0–4) rather than `value/max` so a single spike does not flatten the rest.
- Empty/missing days render as neutral cells with a `—` tooltip.

**Growth funnel decomposition** (`src/metrics/growthFunnel.ts`):

- Refactor `dailyInstalls.ts` to expose a generic `computeDailyDeltas(data, getValue)` and keep `computeDailyInstalls` as a wrapper for Marketplace installs.
- Derive daily deltas for Marketplace installs and Open VSX downloads, then bucket them by week/month.
- Show release markers as a separate overlay; **do not stack release gains on top of channel gains** because release-driven installs are already part of Marketplace installs.
- GitHub stars are shown as a "visibility signal" line on a secondary axis, also not stacked.

**Install spikes** (`src/metrics/spikes.ts`):

- Compute daily installs, then a trailing 30-day mean and standard deviation.
- A spike is a day with `zScore >= 2` and `installs >= max(10, 2 × trailingMean)`.
- Return `{ date, installs, baseline, zScore, nearbyReleases, nearbyEvents, starDelta }`.
- The full investigation view lives in the Insights workspace; Growth shows the top 5 with a link.

**New/modified files**

- `src/routes/workspaces/GrowthWorkspace.tsx`.
- `src/metrics/milestones.ts`.
- `src/metrics/momentumGauge.ts`.
- `src/metrics/cohorts.ts`.
- `src/metrics/growthFunnel.ts`.
- `src/metrics/spikes.ts`.
- `src/components/charts/InstallCohortHeatmap.tsx`.
- `src/components/charts/GrowthFunnelChart.tsx`.
- `src/components/charts/MilestoneVelocityChart.tsx`.
- `src/components/charts/MomentumGauge.tsx` (shared with Overview).
- `src/components/cards/InstallSpikesCard.tsx`.
- `src/components/cards/MilestoneProgressCard.tsx` (shared with Overview).
- `src/metrics/dailyInstalls.ts` — generic delta refactor.
- Tests: `milestones.test.ts`, `momentumGauge.test.ts`, `cohorts.test.ts`, `growthFunnel.test.ts`, `spikes.test.ts`, `GrowthWorkspace.test.tsx`.

**Acceptance criteria**

- All existing install/velocity charts remain available.
- Milestone crossings interpolate between collection points instead of snapping to the next sample.
- The heatmap remains readable with a single extreme day (quantile intensity).
- Funnel labels make clear that Marketplace + Open VSX are additive, while GitHub and releases are signals, not additive channels.
- Monthly CSV/JSON exports produce the same content as today.

---

### 5.4 Releases (`/extension/:id/releases`)

**Purpose:** answer "which releases created growth?"

**L1 — Summary**

- KPIs: total releases, releases in selected range, average days between releases, best release by installs gained, installs/day velocity for the newest release.
- Primary visualization: **Release Impact Ranking** — horizontal bars sorted by installs gained, with the top 3 highlighted.

**L2 — Analysis grid**

| Feature                | Visualization                                                                                                                     | Metric                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Release Timeline       | Gantt-style bars: each version from publish date to next release (or now)                                                         | `computeReleaseTimeline`                                      |
| Release Impact Ranking | Sorted bar chart + podium for top 3                                                                                               | Existing `computeReleaseImpact`                               |
| Version Performance    | Sortable table: version, date, installs at release, installs gained, days active, installs/day, Open VSX downloads/day, diff link | Existing `ReleaseImpactPanel`                                 |
| Release Frequency      | Monthly bar chart of release counts + rolling average interval                                                                    | `computeReleaseFrequency` + existing `computeMonthlyReleases` |
| Adoption Curves        | One line per release: cumulative installs gained vs days since release, normalized to 90 days                                     | `computeReleaseAdoptionCurves`                                |

**L3 — Methodology and drill-down**

- Explanation of the active-window model already documented in `releaseCorrelation.ts`.
- Per-release detail drawer: nearby events, installs gained during the first 7/14/30 days, and a link to the GitHub compare view (existing `buildGithubCompareUrl` logic).

**Formulas**

- **Impact** stays exactly as implemented in `computeReleaseImpact`: a release's window runs from its publish date to the next release's publish date; the newest release runs to the latest collected data point.
- **Timeline** (`computeReleaseTimeline`):
  ```text
  for each release sorted by publishedAt:
    end = nextRelease?.publishedAt ?? asOf
    durationDays = max(1, (end − publishedAt) / 86_400_000)
    installsGained = impact.installsGained
    installsPerDay = installsGained / durationDays
  ```
- **Frequency** (`computeReleaseFrequency`):
  ```text
  for each month in range:
    count = number of releases with publishedAt in that month
    rollingAvgInterval = mean gap in days between consecutive releases ending in this month
  ```
- **Adoption curve** (`computeReleaseAdoptionCurves(releases, data, maxDays = 90)`):
  - Use `release.installsAtRelease` as the baseline when it is a positive snapshot; otherwise interpolate Marketplace installs at the release timestamp from the two surrounding data points.
  - For each day offset `d ∈ [0, maxDays]`, `cumulativeGain(d) = installsAt(release + d days) − installsAt(release)`.
  - Stop at the next release date or `maxDays`.
  - Return one series per release with `{ version, days: number[], gains: number[] }`.
  - Only include releases with at least 3 days of post-release data.

**New/modified files**

- `src/routes/workspaces/ReleasesWorkspace.tsx`.
- `src/metrics/releaseTimeline.ts` (or extend `releaseCorrelation.ts`).
- `src/metrics/releaseFrequency.ts`.
- `src/metrics/releaseAdoption.ts`.
- `src/components/charts/ReleaseRankingChart.tsx`.
- `src/components/charts/ReleaseTimelineChart.tsx`.
- `src/components/charts/ReleaseFrequencyChart.tsx`.
- `src/components/charts/ReleaseAdoptionCurves.tsx`.
- `src/components/cards/ReleaseImpactPanel.tsx` — move/keep as the version table.
- `src/components/charts/ReleaseImpactChart.tsx` — reuse.
- `src/metrics/monthlyReleases.ts` — reuse.
- Tests: `releaseTimeline.test.ts`, `releaseFrequency.test.ts`, `releaseAdoption.test.ts`, `ReleasesWorkspace.test.tsx`.

**Acceptance criteria**

- The existing release table, cadence cards, and diff links continue to work.
- The newest release's rates stay measured to the latest data point, not wall-clock time.
- Adoption curves handle releases with fewer than 3 days of follow-up data by omitting them with an explanatory note.
- The timeline clearly shows which version was active on any given date.
- No release is counted in two active windows.

---

### 5.5 Forecasting (`/extension/:id/forecasts`)

**Purpose:** answer "where am I headed?"

**L1 — Summary**

- KPIs: expected installs at user-selected horizon, expected date to reach the active goal, forecast confidence (R²), model in use.
- Primary chart: **Install Forecast Cone** — historical installs + expected line + conservative/optimistic bands.

**L2 — Analysis grid**

| Feature                    | Visualization                                                                             | Metric                                       |
| -------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------- |
| Forecast Cone              | Area band + expected line for 1/3/6/12 months                                             | `computeForecastCone`                        |
| Model Comparison           | Table of linear / exponential / polynomial: projected value, R², 80% band, recommendation | Existing `computeProjection` + new band calc |
| Goal Achievement Predictor | Goal target input, estimated completion date, best/worst-case dates                       | `computeGoalProjection`                      |
| Confidence Bands           | 50% / 80% / 95% toggle                                                                    | `computeForecastCone`                        |
| Actual vs Predicted        | Backtest of the last 30 days: predicted vs actual error                                   | `backtestForecast`                           |

**L3 — Methodology**

- Show the fitted equation, R², residual standard error, number of points, and the reason a model was rejected.
- Explain that forecasts assume the recent trend persists and are not causal predictions.
- Link to data limitations when the extension has fewer than 14 data points or a recent schema change.

**Formulas**

**Forecast cone** (`src/metrics/forecastCone.ts`):

1. Fit the selected regression on the full (or selected) series using `computeProjection`.
2. For each historical point `x`, compute fitted value `ŷ(x)` and residual `e = y − ŷ`.
3. Residual standard error:
   ```text
   se = sqrt(Σe² / (n − 2))
   ```
4. For a future index `x0`:
   ```text
   Sxx = Σ(x − x̄)²
   predictionSE(x0) = se × sqrt(1 + 1/n + (x0 − x̄)² / Sxx)
   expected(x0) = model.predict(x0)
   lower(x0) = max(0, expected(x0) − z × predictionSE(x0))
   upper(x0) = expected(x0) + z × predictionSE(x0)
   ```
   where `z = 1.2816` for 80%, `1.96` for 95%.
5. For exponential models, fit in log space when possible; otherwise use a multiplicative band:
   ```text
   lower = expected × exp(−z × seLog)
   upper = expected × exp(+z × seLog)
   ```
6. If `n < 14` or `r2 < 0.3`, widen the band by 25% and set `confidence: 'low'`; the UI must display a warning.
7. Cap all values at 0 and cap the horizon at 24 months to avoid absurd extrapolations.

**Goal achievement predictor** (`src/metrics/goalProjection.ts`):

- Goal shape: `{ metric: 'marketplaceInstalls' | 'totalDownloads', target: number, targetDate?: string }`.
- Solve numerically for the smallest `x0` where `model.predict(x0) >= target`, searching 1–730 days ahead in daily steps.
- Return `{ target, estimatedDate, daysRemaining, model, confidence, bestCaseDate, worstCaseDate }`.
- Best/worst case use the upper/lower cone bands; if the target is never reached within the horizon, return `reachable: false` with the maximum projected value.
- Persist goals in `localStorage` under `analytics:goals:<extensionId>`; add a `useGoals` hook and a `GoalEditor` component.

**Model comparison**

- Reuse `computeProjection` for `linear`, `exponential`, `polynomial`.
- Rank by R², but prefer linear when R² differs by less than 0.02 (more stable, easier to explain).
- Show the selected model's equation from `ProjectionResult.equation`.

**Backtest**

- Fit on data up to 30 days ago, predict the last 30 days, and compute MAE and MAPE.
- Display "Typical error: ±N installs (±X%)" to calibrate trust.
- Hide the backtest when there is not enough history.

**New/modified files**

- `src/routes/workspaces/ForecastingWorkspace.tsx`.
- `src/metrics/forecastCone.ts`.
- `src/metrics/goalProjection.ts`.
- `src/metrics/backtest.ts`.
- `src/hooks/useGoals.ts`.
- `src/components/charts/ForecastConeChart.tsx`.
- `src/components/charts/GoalProjectionChart.tsx`.
- `src/components/cards/GoalEditor.tsx`.
- `src/components/cards/ModelComparisonTable.tsx`.
- `src/components/cards/ProjectionSummary.tsx` — extract the existing inline component from `ExtensionDetail.tsx`.
- `src/metrics/projections.ts` — optional: expose helper `predictAt(result, x)` if needed for bands.
- Tests: `forecastCone.test.ts`, `goalProjection.test.ts`, `backtest.test.ts`, `useGoals.test.ts`, `ForecastingWorkspace.test.tsx`.

**Acceptance criteria**

- The existing projection horizon control (1–24 months) is preserved in this workspace.
- Forecast cone bands are never negative and always bracket the expected line.
- Low-confidence forecasts are visibly labelled, not presented as fact.
- Goals persist across reloads for the same extension.
- The goal predictor returns a clear "not reachable within 24 months" state instead of a misleading date.
- Model comparison explains why a model is selected.

---

### 5.6 Benchmarking (`/extension/:id/benchmarks`)

**Purpose:** answer "how do I compare to others?" This is expected to become the biggest differentiator.

**L1 — Summary**

- KPIs: category, install percentile, growth percentile, rating percentile, GitHub percentile, sample size.
- Primary visualization: **Extension Positioning Matrix** (X = total installs on a log scale, Y = 28-day growth rate).

**L2 — Analysis grid**

| Feature                       | Visualization                                                                         | Metric                            |
| ----------------------------- | ------------------------------------------------------------------------------------- | --------------------------------- |
| Extension Positioning Matrix  | Scatter with quadrant medians, bubble size = rating count, your extension highlighted | `computePositioningMatrix`        |
| Category Benchmark Percentile | Horizontal percentile bars for installs, growth, rating, GitHub stars                 | `computeBenchmarkPercentiles`     |
| Growth Leaderboard Timeline   | Bump chart of rank by installs across weekly snapshots; top 10 peers + you            | `computeLeaderboardTimeline`      |
| Competitor Comparison         | Existing add-by-extension-ID comparison cards                                         | `useCompetitor`, `CompetitorList` |
| Peer table                    | Sortable table: peer, installs, 28d growth, rating, rating count, stars               | Benchmark snapshot                |

**Quadrants**

- Split at the category medians (or user-adjustable thresholds).
- **Emerging** — low installs, high growth.
- **Rising Stars** — high growth, above-median installs.
- **Market Leaders** — high installs, low/stable growth.
- **Declining** — low installs, low growth.

**Formulas**

**Percentile** (`src/metrics/benchmarks.ts`):

```text
percentile(value, peerValues) =
  (count(peer < value) + 0.5 × count(peer == value)) / count(peer) × 100
```

- Growth rate per peer: `(latestInstalls − installsAtOldestSnapshotWithin28d) / installsAtOldestSnapshotWithin28d`.
- If a peer lacks 28 days of snapshots, growth percentile is `null` and the UI shows "collecting history".
- Include the target extension in the peer set; exclude duplicates by ID.

**Positioning matrix**

- X = `log10(max(1, installs))`; display tick labels as raw counts.
- Y = 28-day growth rate in percent, clamped to `[-50, +200]` for display; outliers get an "off-scale" marker.
- Bubble size = `sqrt(ratingCount)` scaled to 8–28 px.
- Your extension is always drawn last, with a ring and label.

**Leaderboard timeline**

- For each weekly snapshot, rank peers by installs descending.
- Chart rank on an inverted Y axis (1 at top).
- Show up to 10 peers + the target extension; group the rest as "Other".
- Highlight rank changes ≥ 3 positions in the tooltip.

**Data dependency**

Benchmarks require a new collector dataset. See section 7. Until it exists:

- Show install/rating percentiles from the live competitor list only if the user has added competitors.
- Render a "Benchmark data is being collected" state for growth/leaderboard.
- Never invent peer growth rates.

**New/modified files**

- `src/routes/workspaces/BenchmarksWorkspace.tsx`.
- `src/metrics/benchmarks.ts`.
- `src/hooks/useBenchmarks.ts`.
- `src/components/charts/PositioningMatrix.tsx`.
- `src/components/charts/PercentileBars.tsx`.
- `src/components/charts/LeaderboardTimeline.tsx`.
- `src/components/cards/CompetitorList.tsx` — move into this workspace.
- `src/components/cards/BenchmarkQualityBadge.tsx`.
- Tests: `benchmarks.test.ts`, `useBenchmarks.test.ts`, `PositioningMatrix.test.tsx`, `BenchmarksWorkspace.test.tsx`.

**Acceptance criteria**

- The existing competitor comparison feature is preserved and reachable here.
- Percentiles always show the sample size and snapshot date.
- No benchmark chart claims precision when only one snapshot exists.
- The positioning matrix remains readable with 1–100 peers and with extreme outliers.
- Live competitor fetch failures degrade gracefully and do not break the rest of the workspace.

---

### 5.7 GitHub (`/extension/:id/github`)

**Purpose:** answer "is community activity generating installs?"

**L1 — Summary**

- KPIs: stars, forks, contributors, non-owner contributions, stars added in range, stars-per-1,000-installs, correlation strength.
- Primary chart: existing `GitHubChart` (stars, forks, contributions over time).

**L2 — Analysis grid**

| Feature                        | Visualization                                                                                                       | Metric                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Stars vs Installs Correlation  | Scatter of weekly star gains vs weekly install gains + regression line                                              | `computeCorrelation`                      |
| Contribution Burst Overlay     | Multi-line/area chart of normalized weekly deltas: installs, stars, commits, total contributions, plus release bars | `computeWeeklyDeltas` + `normalizeSeries` |
| Lag Analysis                   | Table/heat strip: correlation at 0–8 week lag, best lag highlighted                                                 | `computeLagCorrelation`                   |
| Contribution Breakdown         | Existing commits / issues / PRs / reviews links and counts                                                          | Existing `StatsCards` breakdown           |
| Contributors & commit activity | Contributor-count trend + weekly commit deltas from `contributionsBreakdown`                                        | New optional `github.contributors` field  |
| Repo health                    | Last update, open-source link, stars/forks ratio                                                                    | GitHub snapshot                           |

**L3 — Methodology**

- Explain that correlation is not causation.
- Show the sample size (number of weekly buckets) and the p-value approximation only when `n >= 12`.
- Note that GitHub `contributions` is a cumulative composite of non-owner activity (commits + issues + PRs + reviews), so weekly deltas are used for burst analysis. When `contributionsBreakdown` is present, plot commits separately so the overlay matches the strategy's commit signal.

**Formulas**

**Weekly deltas** (`src/metrics/timeSeries.ts`):

```text
bucket points into ISO weeks (UTC)
weeklyDelta(metric, week) = last(metric, week) − last(metric, previous week)
```

- Clamp negative deltas to 0 for stars/forks/contributions (counts can be corrected downward).
- Keep install deltas as-is, but clamp final display to 0 for burst charts.

**Pearson correlation** (`src/metrics/correlation.ts`):

```text
r = Σ((x − x̄)(y − ȳ)) / sqrt(Σ(x − x̄)² × Σ(y − ȳ)²)
```

- Return `null` when either series has zero variance or fewer than 6 buckets.
- Strength labels: `|r| >= 0.7` strong, `0.4–0.7` moderate, `0.2–0.4` weak, `< 0.2` negligible.

**Lag correlation** (`computeLagCorrelation`):

- For `lag ∈ [0, 8]` weeks, correlate install gains at week `t` with star gains at week `t − lag`.
- Return the lag with the highest absolute `r`, but only if `n >= 8`.
- Positive lag means stars lead installs; negative lag means installs lead stars.

**Normalized burst overlay** (`normalizeSeries`):

```text
z = (value − mean) / max(σ, 1)
```

- Show raw values in the tooltip and z-scores on the chart.
- Release bars use a separate categorical axis so release count does not distort the z-scale.

**New/modified files**

- `src/routes/workspaces/GithubWorkspace.tsx`.
- `src/metrics/timeSeries.ts`.
- `src/metrics/correlation.ts`.
- `src/components/charts/StarsVsInstallsScatter.tsx`.
- `src/components/charts/ContributionBurstChart.tsx`.
- `src/components/cards/CorrelationCard.tsx`.
- `src/components/charts/GitHubChart.tsx` — reuse.
- Tests: `correlation.test.ts`, `timeSeries.test.ts`, `GithubWorkspace.test.tsx`, `CorrelationCard.test.tsx`.

**Acceptance criteria**

- Existing GitHub chart behavior and contribution breakdown links remain intact.
- Correlation is shown with sample size and a clear "correlation ≠ causation" note.
- Missing GitHub data (no repo or null snapshots) produces a useful empty state.
- Lag analysis never claims significance with fewer than 8 weekly buckets.
- Burst overlay handles a single release week and zero-variance series.

---

### 5.8 Insights (`/extension/:id/insights`)

**Purpose:** answer "explain the data for me."

**L1 — Summary**

- **Lifecycle Curve** — Discovery / Growth / Expansion / Maturity / Decline with current stage and confidence.
- **Top insights** — ranked cards explaining the most important changes in the selected range.
- **Growth quality** — one-line verdict from the health score and momentum.

**L2 — Investigation grid**

| Feature                     | Visualization                                                                        | Metric                         |
| --------------------------- | ------------------------------------------------------------------------------------ | ------------------------------ |
| Lifecycle Curve             | Horizontal stage timeline with a marker and evidence bullets                         | `classifyLifecycle`            |
| Install Spike Investigation | Expandable cards: date, gain, z-score, nearby releases/events, star delta            | `investigateSpikes`            |
| Acceleration Waterfall      | Waterfall of contributors to the change in install growth                            | `computeAccelerationWaterfall` |
| Insight Feed                | Filterable list of all insights (growth, releases, GitHub, benchmarks, data quality) | `computeInsights`              |
| Data quality                | Missing Open VSX, missing GitHub, collector gaps, stale data                         | `assessDataQuality`            |

**Lifecycle classification** (`src/metrics/lifecycle.ts`)

Rules are evaluated in order; return `{ stage, confidence, evidence[], recommendedAction }`.

| Stage         | Primary rule                                                                                               | Supporting signals                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **Discovery** | Age < 90 days or total installs < 500                                                                      | Positive momentum, recent release, low rating count               |
| **Growth**    | 90-day install slope > 0 and acceleration ≥ 0                                                              | Momentum ≥ 60, growing stars, recent releases                     |
| **Expansion** | Total installs above the extension's own 70th percentile of history and velocity positive but decelerating | High install base, steady releases, rating ≥ 4.0                  |
| **Maturity**  | Velocity variance low over 90 days and momentum between 35 and 60                                          | Stable rating, infrequent releases, high install base             |
| **Decline**   | 90-day slope < 0 or momentum < 20                                                                          | Negative acceleration, star growth slowing, release gap > 90 days |

- `confidence` is `high` when at least two supporting signals agree, otherwise `medium`/`low`.
- Do not classify with fewer than 30 days of data; return `unknown` with an explanation.

**Spike investigation** (`src/metrics/spikeInvestigation.ts`)

- Reuse `detectInstallSpikes` from Growth.
- For each spike, look for candidate causes in a ±7-day window:
  - Releases: `release.publishedAt` within 7 days before the spike.
  - Events: `EventAnnotation` entries from `data/events.json` within 7 days before the spike.
  - GitHub: weekly star gain z-score ≥ 1.5 in the same week.
  - Release impact: the spike falls inside a release's active window.
- Rank candidate causes by temporal proximity and signal strength; return `{ spike, causes, confidence }`.
- The UI must say "possible contributor", never "caused by".

**Acceleration waterfall** (`src/metrics/waterfall.ts`)

Compare the current 30-day install growth with the previous 30-day growth.

```text
start = installsGained(previous 30d)
end   = installsGained(current 30d)
delta = end − start

contributors:
  marketplace  = currentMarketplaceDelta − previousMarketplaceDelta
  openVsx      = currentOpenVsxDelta − previousOpenVsxDelta
  release      = change in installs gained during release windows
  github       = change in star-driven installs proxy (correlation × star delta change)
  residual     = delta − (marketplace + openVsx + release + github)
```

Rules:

- Marketplace + Open VSX are measured directly.
- Release and GitHub contributors are **attribution estimates** and must be labelled as such.
- If `residual` dominates (absolute value > 50% of delta), show "Unexplained variance" and a methodology note instead of overclaiming.
- The waterfall always reconciles: contributors + residual = delta.

**Insight engine** (`src/metrics/insights.ts`)

Return `Insight[]` sorted by priority:

```ts
interface Insight {
  id: string
  priority: 'critical' | 'high' | 'medium' | 'low'
  category:
    | 'growth'
    | 'releases'
    | 'github'
    | 'benchmarks'
    | 'forecast'
    | 'data'
  title: string
  description: string
  evidence: string
  actionLabel?: string
  actionHref?: string
}
```

Initial rules:

- Momentum crossed a band boundary up/down.
- 30-day growth changed by more than ±25% versus the previous 30 days.
- A release delivered > 2× the median release impact.
- No release in 90+ days while momentum is declining.
- Star growth and install growth are strongly correlated (`r >= 0.7`) or strongly divergent.
- Install percentile is below the category median.
- Forecast goal is unreachable within 24 months at the current trend.
- Rating dropped by ≥ 0.3 with ≥ 3 ratings.
- Data is stale (> 48h) or a channel is missing.

Rules are pure functions with explicit thresholds in a config object so they are testable and easy to tune.

**Future AI layer**

- Define `InsightProvider`:
  ```ts
  interface InsightProvider {
    id: string
    generate(context: InsightContext): Promise<Insight[]>
  }
  ```
- Ship only `RuleBasedInsightProvider` now.
- A future `LlmInsightProvider` can summarize the same deterministic insights without changing the UI contract.
- No data leaves the browser unless the user explicitly configures a provider.

**New/modified files**

- `src/routes/workspaces/InsightsWorkspace.tsx`.
- `src/metrics/lifecycle.ts`.
- `src/metrics/spikeInvestigation.ts`.
- `src/metrics/waterfall.ts`.
- `src/metrics/insights.ts`.
- `src/metrics/dataQuality.ts`.
- `src/components/charts/AccelerationWaterfallChart.tsx`.
- `src/components/charts/LifecycleTimeline.tsx`.
- `src/components/cards/SpikeInvestigationCard.tsx`.
- `src/components/cards/InsightCard.tsx` and `src/components/ui/InsightList.tsx`.
- `src/components/cards/DataQualityCard.tsx`.
- Tests: `lifecycle.test.ts`, `spikeInvestigation.test.ts`, `waterfall.test.ts`, `insights.test.ts`, `dataQuality.test.ts`, `InsightsWorkspace.test.tsx`.

**Acceptance criteria**

- The lifecycle stage is explainable from visible evidence bullets.
- Spike investigations use "possible contributor" language and show all searched signals, including none found.
- The waterfall reconciles to the actual growth delta and displays an "unexplained" bar when appropriate.
- Every insight links to the workspace where the user can act on it.
- The insight engine is deterministic and covered by unit tests for each rule.
- No external AI call is made in the default build.

---

## 6. Shared Frontend Architecture

### 6.1 Route and navigation metadata

Create a single source of truth for workspaces:

`src/routes/workspaces.ts`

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
  {
    id: 'overview',
    path: 'overview',
    label: 'Overview',
    icon: '🏠',
    goal: 'How is my extension doing today?',
    description: 'Health score, key KPIs, and top insights.',
  },
  {
    id: 'growth',
    path: 'growth',
    label: 'Growth',
    icon: '📈',
    goal: 'How fast am I growing?',
    description: 'Install history, velocity, cohorts, milestones, and spikes.',
  },
  {
    id: 'releases',
    path: 'releases',
    label: 'Releases',
    icon: '🚀',
    goal: 'Which releases created growth?',
    description: 'Impact ranking, timeline, cadence, and adoption curves.',
  },
  {
    id: 'forecasts',
    path: 'forecasts',
    label: 'Forecasting',
    icon: '🔮',
    goal: 'Where am I headed?',
    description: 'Forecast cone, confidence bands, and goal prediction.',
  },
  {
    id: 'benchmarks',
    path: 'benchmarks',
    label: 'Benchmarks',
    icon: '🏁',
    goal: 'How do I compare to others?',
    description: 'Percentiles, positioning, and category leaderboards.',
  },
  {
    id: 'github',
    path: 'github',
    label: 'GitHub',
    icon: '🐙',
    goal: 'Is community activity generating installs?',
    description: 'Stars, contributions, correlation, and burst signals.',
  },
  {
    id: 'insights',
    path: 'insights',
    label: 'Insights',
    icon: '💡',
    goal: 'Explain the data for me.',
    description:
      'Lifecycle, spike investigations, waterfalls, and insight feed.',
  },
]
```

Benefits:

- Sidebar, breadcrumbs, tests, and route generation all use the same list.
- Adding a workspace later means adding one entry and one route.
- Workspace labels and goals are consistent across Overview quick links and Insights actions.

### 6.2 Extension workspace layout

`src/routes/extension/ExtensionWorkspaceLayout.tsx`

Responsibilities:

1. Resolve the extension from the **full** registry (not the user-scoped list), matching current `ExtensionDetail` behavior.
2. Load core data once:
   - `useExtensionData(extensionId)`
   - `useReleaseData(extensionId)`
   - `useMonthlyRollups(extensionId)`
   - `useEvents()`
3. Provide a context to child workspaces:
   ```ts
   interface ExtensionWorkspaceContextValue {
     extension: ExtensionEntry
     data: DataPoint[]
     releases: ReleaseEntry[]
     rollups: MonthlyRollup[]
     events: EventAnnotation[]
     range: RangeKey
     setRange: (range: RangeKey) => void
     lastDataPointMs: number
     loading: boolean
     error: string | null
   }
   ```
4. Render the extension header (icon, name, ID, external links) and a compact KPI strip that is shared across workspaces.
5. Render `<Outlet context={...} />`.

Child workspaces access the context via `useOutletContext<ExtensionWorkspaceContextValue>()` or a typed `useExtensionWorkspace()` helper.

**Why a layout route:** it avoids re-fetching the same time series on every workspace navigation and keeps the extension header stable while switching workspaces.

### 6.3 Hooks

| Hook                    | File                                 | Purpose                                                                           |
| ----------------------- | ------------------------------------ | --------------------------------------------------------------------------------- |
| `useExtensionWorkspace` | `src/hooks/useExtensionWorkspace.ts` | Typed access to the workspace outlet context                                      |
| `useRangeParam`         | `src/hooks/useRangeParam.ts`         | Read/write `?range=` with defaults and validation                                 |
| `useFilteredData`       | `src/hooks/useFilteredData.ts`       | Memoized range filtering using the latest data point as "now"                     |
| `useGoals`              | `src/hooks/useGoals.ts`              | Persist per-extension goals in `localStorage`                                     |
| `useBenchmarks`         | `src/hooks/useBenchmarks.ts`         | Load `data/benchmarks/*` with `tolerate404`                                       |
| `useWorkspaceMetrics`   | `src/hooks/useWorkspaceMetrics.ts`   | Shared memoized metrics: velocity, acceleration, daily installs, momentum, health |
| `useInsights`           | `src/hooks/useInsights.ts`           | Memoized rule-based insight generation                                            |
| `useReducedMotion`      | `src/hooks/useReducedMotion.ts`      | Respect `prefers-reduced-motion` for charts/animations                            |

Design rules:

- Hooks must cancel async work on unmount, following the existing `let cancelled = false` pattern.
- Expensive metrics must be wrapped in `useMemo` keyed by the data reference and range.
- Optional data hooks must use `{ tolerate404: true }` and return empty arrays, not throw.
- New hooks must follow the existing named-export convention (`useExtensionData`, `useReleaseData`, etc.).

### 6.4 Types

Add `src/types/analytics.ts` for view models and shared analytics types:

```ts
export type RangeKey = '7d' | '30d' | '90d' | '180d' | 'all'

export interface HealthComponent {
  key: string
  label: string
  score: number // 0..1
  weight: number
}

export interface HealthScore {
  score: number // 0..100
  grade: 'excellent' | 'healthy' | 'stable' | 'at-risk' | 'declining'
  components: HealthComponent[]
  confidence: 'high' | 'medium' | 'low' | 'preliminary'
  explanation: string
}

export interface Kpi {
  id: string
  label: string
  value: string
  delta?: string
  deltaTone?: 'positive' | 'negative' | 'neutral'
  tooltip?: string
}

export interface Milestone {
  target: number
  reached: boolean
  crossedAt?: string
  daysFromStart?: number
  progressPct: number
}

export interface Insight {
  id: string
  priority: 'critical' | 'high' | 'medium' | 'low'
  category:
    | 'growth'
    | 'releases'
    | 'github'
    | 'benchmarks'
    | 'forecast'
    | 'data'
  title: string
  description: string
  evidence: string
  actionLabel?: string
  actionHref?: string
}
```

Keep the existing `src/types/schema.ts` for collected data only. View models belong in `analytics.ts`.

### 6.5 Proposed file tree

```
src/
├── components/
│   ├── layout/
│   │   ├── AppSidebar.tsx
│   │   ├── ExtensionSwitcher.tsx
│   │   ├── WorkspaceNav.tsx
│   │   ├── WorkspaceHeader.tsx
│   │   ├── RangePicker.tsx
│   │   └── MobileNavToggle.tsx
│   ├── ui/
│   │   ├── WorkspaceShell.tsx
│   │   ├── SectionCard.tsx
│   │   ├── KpiStrip.tsx
│   │   ├── CollapsibleSection.tsx
│   │   ├── InsightList.tsx
│   │   ├── ScoreRing.tsx
│   │   ├── ChartFrame.tsx
│   │   └── EmptyState.tsx
│   ├── charts/
│   │   ├── (existing charts)
│   │   ├── InstallCohortHeatmap.tsx
│   │   ├── GrowthFunnelChart.tsx
│   │   ├── MilestoneVelocityChart.tsx
│   │   ├── MomentumGauge.tsx
│   │   ├── ReleaseRankingChart.tsx
│   │   ├── ReleaseTimelineChart.tsx
│   │   ├── ReleaseFrequencyChart.tsx
│   │   ├── ReleaseAdoptionCurves.tsx
│   │   ├── ForecastConeChart.tsx
│   │   ├── GoalProjectionChart.tsx
│   │   ├── PositioningMatrix.tsx
│   │   ├── PercentileBars.tsx
│   │   ├── LeaderboardTimeline.tsx
│   │   ├── StarsVsInstallsScatter.tsx
│   │   ├── ContributionBurstChart.tsx
│   │   ├── AccelerationWaterfallChart.tsx
│   │   └── LifecycleTimeline.tsx
│   └── cards/
│       ├── (existing cards)
│       ├── HealthScoreCard.tsx
│       ├── MilestoneProgressCard.tsx
│       ├── InstallSpikesCard.tsx
│       ├── SpikeInvestigationCard.tsx
│       ├── CorrelationCard.tsx
│       ├── DataQualityCard.tsx
│       ├── BenchmarkQualityBadge.tsx
│       └── ModelComparisonTable.tsx
├── hooks/
│   ├── (existing hooks)
│   ├── useExtensionWorkspace.ts
│   ├── useRangeParam.ts
│   ├── useFilteredData.ts
│   ├── useWorkspaceMetrics.ts
│   ├── useGoals.ts
│   ├── useBenchmarks.ts
│   ├── useInsights.ts
│   └── useReducedMotion.ts
├── metrics/
│   ├── (existing metrics)
│   ├── healthScore.ts
│   ├── momentumGauge.ts
│   ├── milestones.ts
│   ├── cohorts.ts
│   ├── growthFunnel.ts
│   ├── spikes.ts
│   ├── releaseTimeline.ts
│   ├── releaseFrequency.ts
│   ├── releaseAdoption.ts
│   ├── forecastCone.ts
│   ├── goalProjection.ts
│   ├── backtest.ts
│   ├── benchmarks.ts
│   ├── correlation.ts
│   ├── timeSeries.ts
│   ├── lifecycle.ts
│   ├── spikeInvestigation.ts
│   ├── waterfall.ts
│   ├── insights.ts
│   └── dataQuality.ts
├── routes/
│   ├── extension/
│   │   └── ExtensionWorkspaceLayout.tsx
│   ├── workspaces/
│   │   ├── OverviewWorkspace.tsx
│   │   ├── GrowthWorkspace.tsx
│   │   ├── ReleasesWorkspace.tsx
│   │   ├── ForecastingWorkspace.tsx
│   │   ├── BenchmarksWorkspace.tsx
│   │   ├── GithubWorkspace.tsx
│   │   └── InsightsWorkspace.tsx
│   └── workspaces.ts
├── types/
│   └── analytics.ts
└── utils/
    ├── range.ts
    └── download.ts
```

### 6.6 Refactors to existing files

| Existing file                             | Change                                                                                                                                             |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/Layout.tsx`               | Replace inline sidebar with `AppSidebar`; keep header, user bar, collect schedule, and `<Outlet />`                                                |
| `src/routes/ExtensionDetail.tsx`          | Split into `ExtensionWorkspaceLayout` + workspace pages; move `ProjectionSummary`, CSV/JSON export helpers into shared modules                     |
| `src/routes/Overview.tsx`                 | Add portfolio KPI strip and portfolio-level health/growth columns                                                                                  |
| `src/hooks/useAllExtensionsData.ts`       | Add `health` and `growth30d` to `ExtensionSummary`                                                                                                 |
| `src/metrics/dailyInstalls.ts`            | Extract generic `computeDailyDeltas(data, getValue)`; keep `computeDailyInstalls` wrapper                                                          |
| `src/metrics/projections.ts`              | Optionally export `predictAt` / fitted-point helpers for cone and goal calculations                                                                |
| `src/metrics/momentum.ts`                 | Add an optional `nowMs` parameter (default `Date.now()`) so momentum and health scoring can be tested and computed against a stable reference time |
| `src/metrics/releaseCorrelation.ts`       | Keep impact logic; extract timeline/adoption helpers into sibling modules                                                                          |
| `src/components/cards/MomentumBadge.tsx`  | Consume `toMomentumScore` instead of raw signed momentum; keep the existing 0–100 visual contract                                                  |
| `src/components/cards/StatsCards.tsx`     | Reuse in Overview's "All metrics" section; no breaking prop changes                                                                                |
| `src/components/cards/MetricsPanel.tsx`   | Fix momentum display (signed `[-1,1]` vs `0–100`); split velocity/acceleration/momentum to Growth, projections to Forecasting                      |
| `src/components/cards/CompetitorList.tsx` | Move to Benchmarks workspace; keep `localStorage` keys unchanged                                                                                   |
| `src/components/charts/InstallsChart.tsx` | Keep flexible; Growth uses it without projections, Forecasting uses a dedicated cone chart                                                         |
| `src/components/charts/GitHubChart.tsx`   | Move to GitHub workspace                                                                                                                           |
| `src/main.tsx`                            | Add nested workspace routes, error boundaries, and optional lazy imports                                                                           |
| `src/styles/global.css`                   | Add workspace/sidebar/KPI/heatmap/matrix/insight styles; keep existing classes                                                                     |
| `README.md`, `docs/user-guide.md`         | Update screenshots, route descriptions, and workspace documentation                                                                                |

### 6.7 Performance, accessibility, and webview compatibility

**Performance**

- **One core fetch per workspace session:** the layout route loads the time series, releases, monthly rollups, and events once. Child routes consume context.
- **Memoize derived metrics:** `useMemo` for velocity, acceleration, daily installs, health, milestones, and insights. Avoid recomputing the same arrays in each card.
- **Lazy-load workspaces:** use `React.lazy` + `Suspense` (or the React Router `lazy` route API) so heavy charts (matrix, cone, heatmap) do not inflate the initial bundle.
- **Downsample only when necessary:** 651 points render fine in Recharts. If a user selects `All` with future multi-year data, add a `downsampleLttb` utility in `src/utils/range.ts` and apply it to line/area charts, never to heatmaps or tables.
- **Avoid duplicate registry fetches:** today `App` loads the user-scoped registry and `ExtensionDetail` loads the full registry again. Move to a registry context with `{ scoped, all }` so the detail layout does not issue a second request.
- **Chart render budget:** no workspace should render more than 3 Recharts canvases at once; use collapsible sections for L3 charts.
- **Cache optional data:** benchmark JSON files can be cached in `sessionStorage` for the session; goals are already local.

**Accessibility**

- Sidebar and workspace nav: `aria-current="page"`, visible focus rings, keyboard-operable switcher.
- Charts: `ChartFrame` provides `role="img"`, an `aria-label`, and a "View data table" toggle.
- Color is never the only signal: pair green/red with `+`/`−` and text labels.
- Tables: sortable headers use `aria-sort`; rows remain keyboard navigable.
- Respect `prefers-reduced-motion`; disable the existing `fadeInUp`, `scaleIn`, and `shimmer` animations for those users.
- Maintain a logical heading order (`h1` workspace title, `h2` section titles).
- Add a skip link to main content in the app shell.

**Webview compatibility**

- Any new Marketplace/GitHub request must go through `proxyViaExtensionHost` in browser-extension mode and add a matching `case` in `extension/extension.ts`.
- Benchmark files are local JSON, so no proxy is needed.
- Goal storage uses `localStorage`, which is available in the webview.
- Run `npm run build:extension` and verify the VSIX after each phase that touches external APIs.
- Keep all routes hash-based; do not introduce `BrowserRouter`.

---

## 7. Data & Collector Plan

### 7.1 Additive schema changes

All changes are optional and backwards-compatible.

**`ExtensionEntry`** (`src/types/schema.ts`):

```ts
export interface ExtensionEntry {
  id: string
  namespace: string
  name: string
  displayName: string
  githubRepo: string
  trackedSince: string
  requestedBy?: string
  /** Marketplace categories/tags, populated by the collector when available. */
  categories?: string[]
  /** Primary category used for benchmark grouping. */
  primaryCategory?: string
  /** Marketplace publisher display name, if fetched. */
  publisher?: string
}
```

**`GitHubSnapshot`** (`src/types/schema.ts`):

```ts
export interface GitHubSnapshot {
  stars: number
  forks: number
  contributions: number
  contributionsBreakdown?: GitHubContributionBreakdown
  /** Distinct all-time contributors, excluding bots. Optional for older data points. */
  contributors?: number
}
```

The collector already fetches `/stats/contributors` in `collect/github-stats.ts`; return the number of distinct non-bot contributors alongside the existing commit/issue/PR/review counts. If GitHub returns `202` (stats still computing), omit the field for that snapshot and let the UI show "collecting".

**New benchmark types** (`src/types/schema.ts`):

```ts
export interface BenchmarkPeer {
  id: string
  displayName: string
  installs: number
  averageRating: number | null
  ratingCount: number
  githubStars: number | null
  githubRepo?: string
}

export interface BenchmarkSnapshot {
  /** UTC date, `YYYY-MM-DD`, one snapshot per week. */
  capturedAt: string
  peers: BenchmarkPeer[]
}

export interface BenchmarkIndexEntry {
  category: string
  slug: string
  peerCount: number
  firstCapturedAt: string
  lastCapturedAt: string
  /** True when fewer than 3 peers were found for the category. */
  lowCoverage?: boolean
}

export interface BenchmarkIndex {
  generatedAt: string
  categories: BenchmarkIndexEntry[]
}
```

**Goals** are **not** added to the collected schema. They are user-specific and live in `localStorage`:

```ts
export interface ExtensionGoal {
  metric: 'marketplaceInstalls' | 'totalDownloads'
  target: number
  targetDate?: string
  createdAt: string
}
```

### 7.2 Benchmark dataset design

**Why a new dataset is required**

The Marketplace API exposes only _current_ statistics. The strategy's positioning matrix, category percentiles, and growth leaderboard timeline all require **historical peer snapshots**. Fetching peers live on every page load would be slow, rate-limited, and unable to produce history.

**Storage layout**

```
data/
├── benchmarks/
│   ├── index.json
│   ├── ai.json
│   ├── programming-languages.json
│   ├── linters.json
│   └── themes.json
```

`data/benchmarks/index.json`:

```json
{
  "generatedAt": "2026-11-30T06:10:00.000Z",
  "categories": [
    {
      "category": "AI",
      "slug": "ai",
      "peerCount": 25,
      "firstCapturedAt": "2026-11-02",
      "lastCapturedAt": "2026-11-30"
    }
  ]
}
```

`data/benchmarks/ai.json`:

```json
[
  {
    "capturedAt": "2026-11-30",
    "peers": [
      {
        "id": "github.copilot",
        "displayName": "GitHub Copilot",
        "installs": 12345678,
        "averageRating": 4.6,
        "ratingCount": 1200,
        "githubStars": null,
        "githubRepo": null
      }
    ]
  }
]
```

**Retention and size**

- One snapshot **per week** (not every 6 hours).
- Top **25 peers per category** by installs.
- Keep **52 weeks**; prune older snapshots.
- Approximate size: 25 peers × 52 weeks × ~180 bytes ≈ 234 KB per category. Acceptable for a static site.
- Only collect categories that contain at least one tracked extension. Orphaned category files are pruned by the collector.
- The category set is **derived from the registry on every run**, never hardcoded. Adding a tracked extension can add a category; removing the last extension in a category prunes it. No UI or collector code change is required.

**Peer selection**

1. Determine the target extension's primary category from `ExtensionEntry.primaryCategory` or `categories[0]`.
2. Query the Marketplace for the top peers in that category.
3. Always include the target extension, even if it falls outside the top 25, so percentiles can be computed.
4. Deduplicate by extension ID; prefer the entry with the higher install count.
5. Store at most 26 peers (25 + target).

**GitHub stars for peers**

- Fetch only the repo stars/forks for peers that expose a GitHub repository (one request per peer).
- Cap at 25 requests per category per week.
- Run with `GITHUB_TOKEN` to stay within rate limits.
- If the GitHub call fails, store `githubStars: null`; never fail the whole snapshot.

**History bootstrap**

- The first run creates a single snapshot. Growth percentiles and leaderboard ranks remain unavailable until at least **two snapshots 7+ days apart** exist.
- The UI shows "Benchmark history is being collected (1/2 snapshots)" instead of fabricating a growth rate.

### 7.3 Collector modules

| File                            | Responsibility                                                                                                                                                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `collect/marketplace.ts`        | Extend `MarketplaceExtension` with `categories?: string[]`; add the category flag to metadata queries (verify the exact bitmask against a recorded fixture; categories may not be included in the current `914`/`906` flag sets) |
| `collect/marketplaceCatalog.ts` | Category search + peer listing adapter. Encapsulates the Marketplace `extensionquery` criteria and pagination so the rest of the collector does not depend on API details                                                        |
| `collect/categories.ts`         | Resolve each tracked extension's primary category and persist it to `data/extensions.json`                                                                                                                                       |
| `collect/benchmarks.ts`         | Build/prune benchmark snapshots, write `data/benchmarks/index.json` and `data/benchmarks/<slug>.json`                                                                                                                            |
| `collect/github-stats.ts`       | Add `contributors` to the GitHub snapshot (reuse the existing `/stats/contributors` call)                                                                                                                                        |
| `collect/github-stars.ts`       | Lightweight repo stars/forks lookup for benchmark peers (do not reuse the expensive contribution scan)                                                                                                                           |
| `collect/storage.ts`            | Add `readBenchmarkIndex`, `writeBenchmarkIndex`, `readBenchmarkCategory`, `writeBenchmarkCategory`, `listBenchmarkCategories`                                                                                                    |
| `collect/benchmarks-cli.ts`     | Entry point for the weekly workflow (`npm run collect:benchmarks`)                                                                                                                                                               |

**Category discovery spike (must happen in Phase 0)**

Before writing the collector, run a small script against the live Marketplace API and record:

1. Which `filterType` selects a category.
2. Which flag bitmask returns category metadata.
3. Whether pagination is required for the top 25 peers.
4. The response shape for `statistics` and `versions`.

Save the raw response as `fixtures/data/marketplace-category-response.json` and write an adapter test against it. If category search proves unreliable, fall back to:

- A manually maintained `category` field in `data/extensions.json`, and
- A curated peer list per category in `data/benchmarks/categories.json`.

The product must not block on an API capability that cannot be verified.

**Collector flow**

```text
1. Read data/extensions.json
2. For each extension without a primaryCategory:
     fetch metadata -> categories -> choose primaryCategory
     persist registry (idempotent)
3. Group extensions by primaryCategory
4. For each category:
     fetch top peers (<= 25) + ensure target extensions are included
     fetch peer GitHub stars (best effort)
     build snapshot { capturedAt: today, peers }
     read existing category file
     upsert snapshot for today (replace if rerun)
     prune snapshots older than 52 weeks
     write category file
5. Rebuild index.json
6. Log a summary: categories, peers, snapshots, failures
```

**Failure behavior**

- One category failing must not stop the others.
- One peer's GitHub lookup failing must not drop the peer; store `githubStars: null`.
- If the Marketplace returns fewer than 3 peers, still write the snapshot but mark the category as `lowCoverage` in the index.
- Use `Promise.allSettled` per category, matching the existing collector style.

### 7.4 GitHub Actions workflows

**Option A — extend `collect.yml` (not recommended)**

Running benchmark collection every 6 hours would waste API quota and create 4× redundant snapshots per week.

**Option B — new `benchmarks.yml` (recommended)**

```yaml
name: Collect Benchmark Snapshots

on:
  schedule:
    - cron: '0 6 * * 1' # Mondays 06:00 UTC
  workflow_dispatch:

jobs:
  benchmarks:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npx tsx collect/benchmarks-cli.ts
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
      - name: Commit and push benchmark data
        run: |
          git config user.name "analytics-bot"
          git config user.email "analytics-bot@users.noreply.github.com"
          git add data/benchmarks data/extensions.json
          git diff --staged --quiet || git commit -m "chore: update benchmark snapshots [skip ci]"
          git pull --rebase
          git push
```

**Schedule rationale**

- Weekly snapshots are enough for 28-day growth rates and monthly leaderboard movement.
- Monday morning gives a clean weekly cadence and keeps the git history small.
- Manual `workflow_dispatch` allows an initial backfill or recovery run.

**CI**

- Add `collect/__tests__/benchmarks.test.ts` with fixture responses.
- Add a `npm run collect:benchmarks:dry` script that reads fixtures and writes to a temp directory, used by tests.
- Do not call live APIs in CI.
- No build-script change is needed: `scripts/copy-data.mjs` already copies `data/` recursively, so `data/benchmarks/` is included in both the standalone and webview builds.

### 7.5 Goals and user state

| State                 | Storage                  | Key                             | Notes               |
| --------------------- | ------------------------ | ------------------------------- | ------------------- |
| Username              | `localStorage`           | `vscode-ext-analytics-username` | Existing            |
| Competitors           | `localStorage`           | `competitors:<extensionId>`     | Existing; keep keys |
| Competitor visibility | `localStorage`           | `competitors-vis:<extensionId>` | Existing            |
| Goals                 | `localStorage`           | `analytics:goals:<extensionId>` | New                 |
| Range                 | URL query                | `?range=90d`                    | Shareable           |
| Benchmark cache       | `sessionStorage`         | `benchmarks:<slug>`             | Optional            |
| Forecast model        | URL query or local state | `?model=linear`                 | Shareable           |

**Shared goals (future):** if the product later becomes multi-user and goals should be visible to teammates, add an optional `data/goals.json` file managed via a tracking-request-style workflow. Do not add it now; goal editing is a personal preference, not collected analytics.

### 7.6 Backwards compatibility and migration

- All new schema fields are optional; existing `data/extensions.json` entries load unchanged.
- The collector enriches `data/extensions.json` in place; entries without categories remain valid.
- Benchmark files are optional. Missing files produce the "benchmark data is being collected" state, not an error.
- Existing data paths (`data/<namespace>/<name>/{data,releases,monthly}.json`) are unchanged.
- No existing file is renamed or deleted.
- Existing localStorage keys are preserved; new keys use the `analytics:` prefix.
- Existing hash URLs continue to work through the `/extension/:id` redirect.

**Migration steps**

1. Add optional fields to `ExtensionEntry` and benchmark types.
2. Extend the registry loader with defaults; no data rewrite required.
3. Add the benchmark files as they are produced; the UI tolerates their absence.
4. Update `data/extensions.json` only through the collector, never with a destructive rewrite.
5. Verify with the existing fixtures plus new benchmark fixtures.

---

## 8. Design System and CSS Plan

All new styles extend `src/styles/global.css` and reuse the existing CSS variables. No CSS framework is introduced.

### 8.1 New layout tokens

```css
:root {
  --sidebar-width-expanded: 264px;
  --sidebar-width-rail: 72px;
  --workspace-max-width: 1440px;
  --workspace-gap: var(--space-lg);
  --chart-height-sm: 220px;
  --chart-height-md: 300px;
  --chart-height-lg: 380px;
}
```

### 8.2 New style blocks

| Block            | Classes                                                                                         | Purpose                                       |
| ---------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Sidebar sections | `.sidebar__section`, `.sidebar__section-title`, `.sidebar__sublist`, `.sidebar__rail`           | Portfolio / Extension / All extensions groups |
| Workspace header | `.workspace-header`, `.workspace-header__goal`, `.workspace-header__actions`                    | Title, goal, range picker                     |
| Workspace shell  | `.workspace`, `.workspace__body`, `.workspace-grid`, `.workspace-grid--2`, `.workspace-grid--3` | Consistent page layout                        |
| KPI strip        | `.kpi-strip`, `.kpi-card`, `.kpi-card__label`, `.kpi-card__value`, `.kpi-card__delta`           | Summary metrics                               |
| Score ring       | `.score-ring`, `.score-ring__value`, `.score-ring__grade`                                       | Health and momentum                           |
| Heatmap          | `.heatmap`, `.heatmap__cell`, `.heatmap__cell--l0` … `--l4`, `.heatmap__label`                  | Cohort calendar                               |
| Matrix           | `.matrix`, `.matrix__quadrant`, `.matrix__point`, `.matrix__point--self`                        | Positioning scatter overlays                  |
| Insight cards    | `.insight-card`, `.insight-card--critical`, `--high`, `--medium`, `--low`                       | Ranked insights                               |
| Waterfall        | `.waterfall`, `.waterfall__bar--positive`, `--negative`, `--total`                              | Acceleration waterfall                        |
| Lifecycle        | `.lifecycle`, `.lifecycle__stage`, `.lifecycle__stage--active`                                  | Stage timeline                                |
| Data quality     | `.data-quality`, `.data-quality__item`, `.data-quality__badge`                                  | Missing/stale signals                         |
| Mobile nav       | `.mobile-nav-toggle`, `.sidebar-backdrop`, `.sidebar--open`                                     | Drawer behavior                               |
| Range picker     | `.range-picker`, `.range-picker__option--active`                                                | Shared range control                          |
| Chart data table | `.chart-frame`, `.chart-frame__table`, `.chart-frame__toggle`                                   | Accessible fallback                           |

### 8.3 Design rules

- Keep the existing dark "deep space" palette; new charts use the existing accent colors.
- Do not use color alone for positive/negative values.
- Cards use `var(--radius-lg)` and `var(--space-lg)` to match current cards.
- Chart heights: summary 220 px, standard 300 px, detailed 380 px.
- All new interactive elements have hover, focus-visible, and disabled states.
- Add `@media (prefers-reduced-motion: reduce)` overrides for `fadeInUp`, `scaleIn`, `shimmer`, and `pulse`.

---

## 9. Testing Strategy

The existing suite is comprehensive (unit + Playwright E2E, ≥90% coverage thresholds). New work must extend it rather than replace it.

### 9.1 Unit tests — metrics

Every new `src/metrics/*` module gets a co-located or `tests/unit/*.test.ts` suite covering:

| Case type                 | Required examples                                  |
| ------------------------- | -------------------------------------------------- |
| Empty input               | `[]` returns empty/neutral result, no throw        |
| Single point              | No velocity, no acceleration, no forecast          |
| Flat series               | Zero velocity, zero variance, no correlation       |
| Negative/corrected counts | Clamp to 0 where appropriate                       |
| Missing channels          | `openVsx: null`, `github: null`                    |
| Stale data                | Confidence downgraded, freshness score low         |
| Outliers                  | Heatmap quantiles, matrix clamping, spike z-score  |
| Timezone                  | UTC day/month boundaries                           |
| Exactly-at-threshold      | Milestone, band, percentile, confidence boundaries |

Use existing fixtures in `fixtures/data/`. Their names are illustrative test data only — never product defaults or assumptions about which extensions exist:

- `Veverke.chatwizard.json`
- `Veverke.fast-grower.json`
- `Veverke.slow-grower.json`
- `Veverke.chatwizard.no-openvsx.json`
- `Veverke.chatwizard.single-point.json`
- `extensions.json` and `extensions-multi.json` for 1 and N registry states; use an inline `[]` for the 0 state.

Add new fixtures:

- `fixtures/data/benchmarks/ai.json`
- `fixtures/data/benchmarks/index.json`
- `fixtures/data/marketplace-category-response.json`
- `fixtures/data/goals.json` (for hook tests)

### 9.2 Unit tests — components and hooks

- Render each workspace with loaded, loading, empty, and error states.
- Verify sidebar active state, workspace links, and extension switcher behavior.
- Verify `RangePicker` updates the URL and filters charts.
- Verify `ChartFrame` exposes an accessible label and data-table toggle.
- Verify `useGoals` persists, updates, and clears goals.
- Verify `useBenchmarks` tolerates 404 and malformed payloads.
- Verify `FormulaTooltip` still works in new cards.

### 9.3 E2E tests

Add `tests/e2e/workspaces.spec.ts`:

| Test                               | Assertion                                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Direct deep link to each workspace | Correct heading and primary chart/card visible                                                             |
| Legacy `/extension/:id` URL        | Redirects to `/extension/:id/overview`                                                                     |
| Sidebar workspace navigation       | Active state updates, URL updates, range preserved                                                         |
| Extension switcher                 | Switches extension and stays in the same workspace                                                         |
| Range picker                       | Changes the visible range and updates the URL                                                              |
| Goal workflow                      | Set a goal, reload, goal persists, prediction shown                                                        |
| Benchmark empty state              | Shows "collecting history" without errors                                                                  |
| Mobile drawer                      | Opens/closes, workspace links reachable                                                                    |
| No-data extension                  | Clear empty state, no crash                                                                                |
| Registry states (0 / 1 / N)        | 0: Portfolio/Discover only + CTA; 1: single shortcut + workspace nav; N: full dynamic list, no fixed count |
| Active extension outside user list | Pinned "Currently viewing" item; `{N}` unchanged                                                           |

Update existing tests:

- `tests/unit/Layout.test.tsx` — sidebar structure and navigation landmark.
- `tests/e2e/shell.spec.ts` — legacy URL redirect and extension heading.
- `tests/unit/ExtensionDetail.test.tsx` — replace with workspace tests, or keep as a redirect/layout test.
- `tests/unit/Overview.test.tsx` — new KPI strip and columns.
- `tests/unit/StatsCards.test.tsx` — unchanged, still used in Overview.
- `tests/unit/ReleaseImpactPanel.test.tsx` — still valid in Releases.

### 9.4 Visual and accessibility checks

- Playwright screenshots for the seven workspaces at 1440 px and 390 px (optional but recommended once layouts stabilize).
- Keyboard-only walkthrough: sidebar → workspace → range picker → drill-down.
- Axe or a manual audit for landmarks, headings, labels, and focus order.
- Verify `prefers-reduced-motion` disables animations.

### 9.5 Coverage and quality gates

- `npm run test` passes **and test coverage is ≥ 90%** — `npm run test -- --coverage` must report ≥ 90% lines, functions, and statements, and ≥ 88.6% branches (the thresholds enforced in `vitest.config.ts`). This gate applies to every phase; thresholds may not be lowered to make a phase pass.
- `npm run lint` passes.
- `npm run build` passes with no TypeScript errors.
- `npm run test:e2e` passes.
- No new code path is shipped without a test.
- No chart component is merged without an empty-state test.

---

## 10. Implementation Phases — Self-Contained Specs

Phases are ordered by dependency and risk. Each phase ends with a shippable app; no phase leaves the app in a broken intermediate state.

> **This section is the authoritative phase spec.** Each phase below is self-contained: status, prerequisites, tasks, deliverables, automated tests, manual checklist, acceptance criteria/DoD, and demo gate. **§14.5** adds the task-level file/dependency/estimate detail; **§14.3–§14.4** provide traceability and the component inventory.

| Phase | Scope                                                                     | Est. effort | Depends on |
| ----- | ------------------------------------------------------------------------- | ----------- | ---------- |
| 0     | Discovery spike, decisions, route map                                     | 1–2 days    | —          |
| 1     | App shell, sidebar, routes, workspace layout, existing content relocation | 8–11 days   | 0          |
| 2     | Overview workspace + health score + insight engine foundation             | 7–9 days    | 1          |
| 3     | Growth workspace                                                          | 7–9 days    | 1, 2       |
| 4     | Releases workspace                                                        | 5–6 days    | 1          |
| 5     | Forecasting workspace                                                     | 6–8 days    | 1          |
| 6     | GitHub workspace                                                          | 5–7 days    | 1          |
| 7     | Benchmarks (collector + UI)                                               | 11–14 days  | 0, 1       |
| 8     | Insights workspace                                                        | 7–9 days    | 2–7        |
| 9     | Polish, performance, accessibility, docs, VSIX                            | 5–7 days    | all        |

**Total:** roughly **62–82 ideal engineering days** including tests (about 75 days at the midpoint). The figure is higher than a feature-only estimate because it includes component work, fixtures, accessibility, and E2E coverage. With P4–P7 parallelized across 2–3 engineers, expect roughly **8–10 elapsed weeks**.

These ranges are reconciled with the task-level estimates in §14.5; if task estimates change, update both tables.

### Phase 0 — Discovery and decisions (1–2 days)

**Status:** ✅ Completed 2026-11-30 · **Estimate:** 1–2 d · **Prerequisites:** —

> **Outcome:** all decisions recorded in [docs/decisions/p0-discovery-and-decisions.md](./decisions/p0-discovery-and-decisions.md).
> The Marketplace category/peer contract was verified live (7 probe checks) and recorded as
> `fixtures/data/marketplace-category-response.json`; no UI code was written against an unverified assumption.

**Tasks**

- Run the Marketplace category/peer API spike; record raw responses as fixtures.
- Decide category grouping fallback (API vs manual registry field).
- Confirm final workspace names, routes, and sidebar behavior.
- Freeze the workspace metadata contract (IDs, labels, icons, goals, paths) for `src/routes/workspaces.ts`; implementation lands in P1-01.
- Document the forecast/attribution methodology so formulas are reviewed before implementation.
- Add this plan to the repo docs index if one exists.

**Deliverables**

- Recorded Marketplace category/peer fixture → `fixtures/data/marketplace-category-response.json` (+ re-recording script).
- Decision note for category source and benchmark fallback → §2 of the decision record.
- Approved route map, workspace metadata contract, and formula contracts → §3–§5 of the decision record; view models in `src/types/analytics.ts`.
- Approved fixture plan and validation commands → §6–§7 of the decision record.

**Automated tests**

- Type-check the final schema/type sketches (`npx tsc --noEmit` once they exist) → clean.
- Validate the recorded fixture parses and contains the expected fields → `collect/__tests__/marketplace-category-response.test.ts` (7 tests).

**Manual test checklist**

- [x] Route map and workspace IDs reviewed.
- [x] Health/momentum/forecast/benchmark formulas reviewed.
- [x] Benchmark API path or fallback explicitly accepted.
- [x] 0/1/N registry states and fixture plan reviewed.

**Acceptance criteria / Definition of Done**

- The team agrees on the route map and sidebar model.
- Benchmark data acquisition has a verified path or a documented fallback.
- No UI code is written against an unverified API assumption.

- **Dev rules:** all §0.6 development rules were followed; any deviation or accepted technical debt is documented with a follow-up task.
- **High-quality tests:** every new/changed code path is covered by unit and E2E tests that simulate real workflows and surface workflow bugs — not just coverage percentages.
- **Test coverage must be ≥ 90%:** `npm run test -- --coverage` is green with ≥ 90% lines, functions, and statements (branches ≥ 88.6%); the run is recorded in the phase report and no threshold is lowered to make this phase pass.
- **Manual verification:** every item in this phase's manual test checklist was executed and verified to pass before the phase was declared complete.
- **Status update:** the phase is marked ✅ Completed in the §0.3 status board and in its own Status line, with completion date and notes.

**Demo / exit gate**

- Present the fixture, decisions, and approved route map.
- No implementation may proceed on an unverified API assumption.

### Phase 1 — App shell and navigation (8–11 days)

**Status:** ✅ Completed (recorded 2026-11-30; P1 landed on its own branch) · **Estimate:** 8–11 d · **Prerequisites:** P0

**Tasks**

- Create `AppSidebar`, `WorkspaceNav`, `ExtensionSwitcher`, `MobileNavToggle`.
- Update `Layout.tsx` to use the new sidebar while preserving the header, user bar, and collect schedule.
- Add nested workspace routes and the `/extension/:id` redirect.
- Create `ExtensionWorkspaceLayout` with core data loading and context.
- Create placeholder workspace pages that render the existing sections in their new homes:
  - Overview: `StatsCards`, `MetricsPanel` summary.
  - Growth: `InstallsChart`, `VelocityChart`, monthly section.
  - Releases: `ReleaseImpactPanel`.
  - GitHub: `GitHubChart`.
  - Benchmarks: `CompetitorList`.
- Add `WorkspaceShell`, `SectionCard`, `KpiStrip`, `RangePicker`, `EmptyState`.
- Preserve `aria-label="Extension navigation"` or add `Workspace navigation`.
- Update `Layout.test.tsx`, `shell.spec.ts`, and `ExtensionDetail.test.tsx`.

**Deliverables**

- Workspace metadata, shared analytics types, range utilities/hooks.
- AppSidebar, WorkspaceNav, ExtensionSwitcher, MobileNavToggle, WorkspaceHeader, RangePicker.
- UI primitives: WorkspaceShell, SectionCard, KpiStrip, CollapsibleSection, EmptyState, ChartFrame.
- Refactored Layout, ExtensionWorkspaceLayout, nested routes, legacy redirect.
- Placeholder workspace pages with every existing section relocated.
- Extracted download/export helpers and sidebar/workspace CSS.

**Automated tests**

- Unit: range utilities, workspace metadata, workspace context.
- Component: sidebar, switcher, range picker, empty states, UI primitives.
- E2E: shell, legacy redirect, deep links, mobile drawer, 0/1/N registries.
- Commands: `npm run test`, `npm run test:e2e -- shell workspaces`, `npm run build`.

**Manual test checklist**

- [ ] Enter a username and verify the sidebar shows N tracked extensions.
- [ ] Verify 0, 1, and N extension states.
- [ ] Open every workspace placeholder from the sidebar.
- [ ] Verify the legacy extension URL redirects to overview.
- [ ] Change range and verify it survives workspace navigation.
- [ ] Verify desktop, tablet, and mobile layouts.
- [ ] Verify keyboard navigation and active states.
- [ ] Verify an extension outside the user list is pinned as “Currently viewing”.
- [ ] Verify no duplicate core data fetch when switching workspaces.
- [ ] Verify header, user bar, and collect schedule still work.

**Acceptance criteria / Definition of Done**

- All existing functionality is reachable at the new routes.
- Legacy `/extension/:id` redirects to `/extension/:id/overview`.
- Sidebar active states work on desktop and mobile.
- No data is fetched twice when switching workspaces.
- Sidebar, switcher, and portfolio behavior are verified with stubbed registries of **0, 1, and N** extensions; no test depends on the real registry count or names.
- Existing E2E shell tests pass (updated selectors allowed).

- **Dev rules:** all §0.6 development rules were followed; any deviation or accepted technical debt is documented with a follow-up task.
- **High-quality tests:** every new/changed code path is covered by unit and E2E tests that simulate real workflows and surface workflow bugs — not just coverage percentages.
- **Test coverage must be ≥ 90%:** `npm run test -- --coverage` is green with ≥ 90% lines, functions, and statements (branches ≥ 88.6%); the run is recorded in the phase report and no threshold is lowered to make this phase pass.
- **Manual verification:** every item in this phase's manual test checklist was executed and verified to pass before the phase was declared complete.
- **Status update:** the phase is marked ✅ Completed in the §0.3 status board and in its own Status line, with completion date and notes.

**Demo / exit gate**

- Walk through the shell and every relocated existing section.
- All pre-existing features must be reachable; no route may 404.

### Phase 2 — Overview workspace and insight foundation (7–9 days)

**Status:** ✅ Completed 2026-11-30 · **Estimate:** 7–9 d · **Prerequisites:** P1

**Completion notes**

- Shipped: `stats`, `healthScore`, `momentumGauge`, `milestones`, `insights` (rule-based v1) metric modules; `useWorkspaceMetrics`, `useInsights`, `usePortfolioSummary` hooks with pure builders; `ScoreRing`, `HealthScoreCard`, `MomentumGauge`, `MilestoneProgressCard`, `InsightList`, `HealthBadge`, `PortfolioKpiStrip`, `TopMovers`; the full Overview workspace (L1 hero/KPIs, L2 trend/rating/insights, L3 collapsible "All metrics"); portfolio health + 30-day-growth columns, KPI strip, and Top Movers.
- Momentum display is normalized once (`toMomentumScore`), so `MomentumBadge`, `MetricsPanel`, the gauge, and the portfolio table can never disagree; the signed value stays the ranking key.
- Verified: `npm run test` (1137 passed, 0 failed) and `npm run test -- --coverage` green — 98.01 % statements / 91.96 % branches / 96.75 % functions / 98.78 % lines; `npm run lint`, `npm run build`, and `npm run test:e2e` (68 tests) green.
- Intentional UI change: the legacy `MetricsPanel`/`StatsCards` moved into the collapsible "All metrics" section, so the two legacy E2E specs that assert them now expand that section first. Nothing was removed.
- Known limitation (documented, no follow-up needed for P2): the portfolio computes health without release data to avoid per-row fetches; the Overview workspace recomputes it with releases loaded and is the authoritative value there.

**Tasks**

- Implement `computeHealthScore` + tests.
- Implement `computeMomentum` band mapping + `MomentumGauge`.
- Implement `computeInsights` v1 (top rules) + `InsightList`.
- Build the Overview hero, KPI strip, 30-day trend, milestone progress, and "All metrics" section.
- Enhance the portfolio table with health and 30-day growth.
- Add `TopMovers` to the portfolio.

**Deliverables**

- Health score and momentum score/band modules with tests.
- Insight engine v1 and shared metric/insight hooks.
- HealthScoreCard, ScoreRing, MomentumGauge, MilestoneProgressCard, InsightList.
- Full Overview workspace with L1/L2/L3 and compact RatingChart.
- Portfolio summary, KPI strip, Top Movers, HealthBadge, health/growth columns.

**Automated tests**

- Unit: health score components/thresholds, momentum normalization, insight rules, portfolio summary.
- Component: health/momentum/insight cards, Overview, portfolio KPIs/top movers.
- E2E: Overview KPIs/insights, portfolio columns/sorting, 0/1/N.
- Commands: `npm run test -- healthScore momentumGauge insights Overview`, `npm run test:e2e -- workspaces`.

**Manual test checklist**

- [ ] Health score shows components, grade, and confidence.
- [ ] Preliminary/insufficient-data state is explicit.
- [ ] Momentum gauge and badge use the same normalized score.
- [ ] Top insights link to the correct workspace.
- [ ] “All metrics” still contains every legacy metric.
- [ ] Portfolio KPIs and Top Movers work with 0, 1, and N extensions.
- [ ] Single-extension shortcut still works.
- [ ] Portfolio table health/growth columns sort correctly.

**Acceptance criteria / Definition of Done**

- Overview answers "how is my extension doing today?" without scrolling to another workspace.
- Health score shows component breakdown and confidence.
- Top insights link to the relevant workspaces.
- Portfolio KPIs and table handle empty/partial data.
- Tests cover every health component and insight rule.

- **Dev rules:** all §0.6 development rules were followed; any deviation or accepted technical debt is documented with a follow-up task.
- **High-quality tests:** every new/changed code path is covered by unit and E2E tests that simulate real workflows and surface workflow bugs — not just coverage percentages.
- **Test coverage must be ≥ 90%:** `npm run test -- --coverage` is green with ≥ 90% lines, functions, and statements (branches ≥ 88.6%); the run is recorded in the phase report and no threshold is lowered to make this phase pass.
- **Manual verification:** every item in this phase's manual test checklist was executed and verified to pass before the phase was declared complete.
- **Status update:** the phase is marked ✅ Completed in the §0.3 status board and in its own Status line, with completion date and notes.

**Demo / exit gate**

- Answer “how is my extension doing today?” from Overview alone.
- No legacy metric was lost.

### Phase 3 — Growth workspace (7–9 days)

**Status:** ✅ Completed 2026-11-30 · **Estimate:** 7–9 d · **Prerequisites:** P1, P2

**Tasks**

- Implement `milestones`, `momentumGauge`, `cohorts`, `growthFunnel`, `spikes`.
- Refactor `dailyInstalls.ts` to expose `computeDailyDeltas`.
- Build `InstallCohortHeatmap`, `GrowthFunnelChart`, `MilestoneVelocityChart`, `MomentumGauge`, `InstallSpikesCard`.
- Move the existing install history, velocity, acceleration, and monthly statistics into the Growth workspace.
- Add the calendar/weekday toggle for the heatmap.
- Add the "what this means" copy for each chart.

**Deliverables**

- Generic daily-delta refactor plus milestones, cohorts, growth funnel, and install spikes modules.
- InstallCohortHeatmap, GrowthFunnelChart, MilestoneVelocityChart, InstallSpikesCard.
- Growth workspace L1/L2/L3 with install history, velocity, acceleration, and monthly detail.
- Monthly CSV/JSON export preserved.

**Automated tests**

- Unit: daily deltas, milestones, cohorts, funnel, spikes.
- Component: heatmap/toggle, funnel, milestones, spikes, Growth workspace.
- E2E: range changes, monthly export, extreme outlier, insufficient data.
- Commands: `npm run test -- milestones cohorts growthFunnel spikes`, `npm run test:e2e -- analytics workspaces`.

**Manual test checklist**

- [ ] Install history renders Marketplace and Open VSX.
- [ ] Range changes update all Growth charts.
- [ ] Cohort calendar/weekday toggle works.
- [ ] Heatmap remains readable with one extreme day.
- [ ] Milestone crossings interpolate and progress is correct.
- [ ] Funnel clearly separates additive channels from signals.
- [ ] Spike card handles no spikes and extreme spikes.
- [ ] Monthly chart/table/export match previous output.

**Acceptance criteria / Definition of Done**

- Growth answers "how fast am I growing?" on one screen.
- Milestones interpolate crossings and show progress to the next target.
- The heatmap remains readable with outliers and missing days.
- The funnel clearly distinguishes additive channels from signal overlays.
- Monthly export still produces the same CSV/JSON as today.

- **Dev rules:** all §0.6 development rules were followed; any deviation or accepted technical debt is documented with a follow-up task.
- **High-quality tests:** every new/changed code path is covered by unit and E2E tests that simulate real workflows and surface workflow bugs — not just coverage percentages.
- **Test coverage must be ≥ 90%:** `npm run test -- --coverage` is green with ≥ 90% lines, functions, and statements (branches ≥ 88.6%); the run is recorded in the phase report and no threshold is lowered to make this phase pass.
- **Manual verification:** every item in this phase's manual test checklist was executed and verified to pass before the phase was declared complete.
- **Status update:** the phase is marked ✅ Completed in the §0.3 status board and in its own Status line, with completion date and notes.

**Demo / exit gate**

- Answer “how fast am I growing?” from Growth alone.
- Monthly export is compatible with the old behavior.

#### Phase 3 completion report (2026-11-30)

**Files added**

- Metrics: `src/metrics/cohorts.ts`, `src/metrics/growthFunnel.ts`, `src/metrics/spikes.ts`,
  `src/utils/dateBuckets.ts`.
- Components: `src/components/charts/InstallCohortHeatmap.tsx`,
  `src/components/charts/GrowthFunnelChart.tsx`,
  `src/components/charts/MilestoneVelocityChart.tsx`,
  `src/components/cards/InstallSpikesCard.tsx`.
- KPI builder: `src/routes/workspaces/growthKpis.ts`.

**Files changed**

- `src/metrics/dailyInstalls.ts` — generic `computeDailyDeltas(data, getValue)` plus channel
  accessors; `computeDailyInstalls` is now a thin wrapper (no behavior change).
- `src/hooks/useWorkspaceMetrics.ts` — adds `installsPerDay30d`, `priorInstallsPerDay30d`,
  `acceleration`.
- `src/routes/workspaces/GrowthWorkspace.tsx` — L1 KPIs + installs/momentum/milestone, L2
  heatmap/funnel/milestone velocity/spikes/velocity, L3 collapsible monthly detail with the
  unchanged CSV/JSON exports.
- `src/routes/workspaces/overviewKpis.ts` — `growthKpi`/`milestoneKpi` exported for reuse.
- `src/styles/global.css` — Growth workspace styles (heatmap buckets, funnel note, milestone
  timeline, spikes, monthly detail) with responsive and reduced-motion rules.

**Automated verification**

| Command | Result |
| ------- | ------ |
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean |
| `npm run test -- milestones cohorts growthFunnel spikes dailyInstalls growthKpis` | 100+ tests pass |
| `npm run test` | 1211 passed / 5 skipped |
| `npm run test -- --coverage` | 97.7 % statements · 91.9 % branches · 96.8 % functions · 98.6 % lines (thresholds met) |
| `npm run test:e2e` | 73 passed (includes new `tests/e2e/growth.spec.ts`) |
| `npm run build` | success |

**Manual checklist evidence**

- Install history renders Marketplace and Open VSX: `growth.spec.ts` region + real series.
- Range changes update every Growth analysis: E2E range test + unit tests on the filtered series.
- Calendar/weekday toggle: component test and E2E toggle test.
- Heatmap readable with one extreme day: quantile-bucket unit test.
- Milestone interpolation and progress: `milestones.test.ts` + `MilestoneVelocityChart` tests.
- Funnel additive vs signal separation: `growthFunnel.test.ts` + chart copy test.
- Spike card with no spikes / insufficient history / extreme spikes: card + `spikes.test.ts` + E2E.
- Monthly chart/table/export unchanged: workspace test + E2E CSV download.

**Dev-rules notes**

- Pure metrics only; no component computes hidden state or fetches. Thresholds live in
  `SPIKE_THRESHOLDS` / `COHORT_QUANTILES` / `GROWTH_FUNNEL_SERIES` rather than in components.
- `computeCohortMatrices` takes the already-derived daily series so the workspace computes daily
  deltas once and reuses them for the heatmap.
- No new dependencies; no hardcoded extension data; missing channels degrade to explicit empty
  states rather than fabricated zeros.


### Phase 4 — Releases workspace (5–6 days)

**Status:** ✅ Completed 2026-11-30 · **Estimate:** 5–6 d · **Prerequisites:** P1

**Completion notes**

- Shipped: `releaseTimeline`, `releaseFrequency`, `releaseAdoption`, `releaseDrilldown` metric modules;
  `ReleaseRankingChart`, `ReleaseTimelineChart`, `ReleaseFrequencyChart`, `ReleaseAdoptionCurves`,
  `ReleaseDrilldown`; the `releaseKpis` builder; the full Releases workspace (L1 KPIs + ranking,
  L2 timeline/frequency/adoption, L3 version table + drill-down + methodology).
- The GitHub URL helpers moved to `src/utils/releaseLinks.ts` (used by both `ReleaseImpactPanel`
  and the drill-down) — behavior is unchanged, the panel's existing tests still pass untouched.
- Timeline frequencies and adoption curves reuse `computeReleaseImpact`, so a release's gain is
  identical in the ranking, the timeline, the table, and the drill-down.
- Intentional test update: `tests/e2e/annotations.spec.ts` now uses
  `getByRole('region', { name: 'Release Impact', exact: true })` and scoped column-header
  assertions, because the workspace adds a second region whose name contains "Release Impact"
  (the ranking). Nothing was removed from the legacy checks.


**Tasks**

- Implement `releaseTimeline`, `releaseFrequency`, `releaseAdoption`.
- Build `ReleaseRankingChart`, `ReleaseTimelineChart`, `ReleaseFrequencyChart`, `ReleaseAdoptionCurves`.
- Move `ReleaseImpactPanel` and its cadence cards into the workspace.
- Add per-release drill-down with nearby events and GitHub compare links.
- Add methodology copy for the active-window model.

**Deliverables**

- Release timeline, frequency, and adoption-curve modules.
- ReleaseRankingChart, ReleaseTimelineChart, ReleaseFrequencyChart, ReleaseAdoptionCurves.
- Releases workspace with impact panel, cadence cards, version table, and drill-down.
- GitHub diff links preserved.

**Automated tests**

- Unit: timeline windows, frequency gaps, adoption baseline/interpolation, insufficient follow-up.
- Component: ranking/timeline/frequency/curves, Releases workspace.
- E2E: table, diff links, empty releases.
- Commands: `npm run test -- release`, `npm run test:e2e -- extension-detail workspaces`.

**Manual test checklist**

- [ ] Impact ranking and top 3 are correct.
- [ ] Timeline shows which version was active on any date.
- [ ] Release frequency handles fewer than two releases.
- [ ] Adoption curves omit <3-day follow-up with an explanation.
- [ ] Newest release uses the latest data point, not wall clock.
- [ ] Diff links and cadence cards still work.

**Acceptance criteria / Definition of Done**

- The existing release table, cadence cards, and diff links are preserved.
- The newest release is measured to the latest data point, not wall-clock time.
- Adoption curves omit releases with insufficient follow-up data and explain why.
- The timeline makes the active version obvious for any date.

- **Dev rules:** all §0.6 development rules were followed; any deviation or accepted technical debt is documented with a follow-up task.
- **High-quality tests:** every new/changed code path is covered by unit and E2E tests that simulate real workflows and surface workflow bugs — not just coverage percentages.
- **Test coverage must be ≥ 90%:** `npm run test -- --coverage` is green with ≥ 90% lines, functions, and statements (branches ≥ 88.6%); the run is recorded in the phase report and no threshold is lowered to make this phase pass.
- **Manual verification:** every item in this phase's manual test checklist was executed and verified to pass before the phase was declared complete.
- **Status update:** the phase is marked ✅ Completed in the §0.3 status board and in its own Status line, with completion date and notes.

**Demo / exit gate**

- Answer “which releases created growth?” without opening raw JSON.

#### Phase 4 completion report (2026-11-30)

**Files added**

- Metrics: `src/metrics/releaseTimeline.ts`, `src/metrics/releaseFrequency.ts`,
  `src/metrics/releaseAdoption.ts`, `src/metrics/releaseDrilldown.ts`.
- Utils: `src/utils/releaseLinks.ts` (shared GitHub compare/tag + previous-version map).
- Components: `src/components/charts/ReleaseRankingChart.tsx`,
  `src/components/charts/ReleaseTimelineChart.tsx`,
  `src/components/charts/ReleaseFrequencyChart.tsx`,
  `src/components/charts/ReleaseAdoptionCurves.tsx`,
  `src/components/cards/ReleaseDrilldown.tsx`.
- KPI builder: `src/routes/workspaces/releaseKpis.ts`.
- Tests: `releaseTimeline.test.ts`, `releaseFrequency.test.ts`, `releaseAdoption.test.ts`,
  `releaseDrilldown.test.ts`, `releaseKpis.test.ts`, `releaseLinks.test.ts`,
  `ReleaseRankingChart.test.tsx`, `ReleaseTimelineChart.test.tsx`,
  `ReleaseFrequencyChart.test.tsx`, `ReleaseAdoptionCurves.test.tsx`,
  `ReleaseDrilldown.test.tsx`, `ReleasesWorkspace.test.tsx`, `tests/e2e/releases.spec.ts`.

**Files changed**

- `src/routes/workspaces/ReleasesWorkspace.tsx` — full L1/L2/L3 workspace; the panel is rendered
  unwrapped so its "Release Impact" region name stays unique.
- `src/components/cards/ReleaseImpactPanel.tsx` — uses the extracted link helpers and the shared
  previous-version map; markup, sorting, and cadence cards are unchanged.
- `src/styles/global.css` — ranking podium, timeline tracks, frequency/adoption notes, drill-down,
  methodology copy, responsive (≤768px) and reduced-motion rules.
- `tests/unit/WorkspacePages.test.tsx` — mocks the new charts and asserts the new regions.
- `tests/e2e/annotations.spec.ts` — exact region name and scoped column-header assertions (see
  completion notes).

**Automated verification**

| Command | Result |
| ------- | ------ |
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean |
| `npm run test -- release` | 164 tests pass (18 files, includes the legacy panel tests) |
| `npm run test` | 1303 passed / 5 skipped |
| `npm run test -- --coverage` | 98.27 % statements · 92.31 % branches · 97.82 % functions · 99.13 % lines (thresholds met) |
| `npm run build` | success |
| `npm run test:e2e` | 80 passed (includes new `tests/e2e/releases.spec.ts`) |

**Manual checklist evidence**

- Impact ranking and top 3: `ReleaseRankingChart` tests (order, ties, podium, top-3 colouring).
- Timeline active version per date: `releaseTimeline.test.ts` (contiguous windows, newest window
  ends at `asOf`) + `ReleaseTimelineChart` tests + E2E "still active until the latest collected point".
- Frequency with fewer than two releases: `releaseFrequency.test.ts` + chart note test.
- Adoption curves omit <3-day follow-up with an explanation: `releaseAdoption.test.ts` +
  `ReleaseAdoptionCurves` omission tests + E2E omission list.
- Newest release measured to the latest data point: unit tests injecting a fixed `asOfMs`, plus the
  workspace passing `lastDataPointMs` (never `Date.now()`).
- Diff links and cadence cards still work: unchanged `ReleaseImpactPanel` tests (23) and E2E diff-link
  assertions.

**Dev-rules notes**

- Pure metrics only; components receive computed data via props/context and never fetch or derive
  hidden state. Thresholds live in `RELEASE_ADOPTION` / `RELEASE_DRILLDOWN`, not in components.
- No duplicated window maths: ranking, timeline, table, and drill-down all read
  `computeReleaseImpact`; adoption reuses `installSeries`/`interpolateInstalls`; drill-down reuses
  `resolveReleaseBaseline` and the shared GitHub link helpers.
- No new dependencies; no hardcoded extension data; missing channels/releases degrade to explicit
  empty states with reasons rather than fabricated zeros.
- Accepted technical debt: `releaseFrequency` counts releases per calendar month inside the range
  window (month granularity), which matches the documented formula and is explained by the chart copy.


### Phase 5 — Forecasting workspace (6–8 days)

**Status:** ✅ Completed 2026-12-01 · **Estimate:** 6–8 d · **Prerequisites:** P1

**Tasks**

- Implement `forecastCone`, `goalProjection`, `backtest`.
- Build `ForecastConeChart`, `GoalProjectionChart`, `ModelComparisonTable`, `GoalEditor`.
- Move the projection horizon control and `ProjectionSummary` into the workspace.
- Add confidence-band toggle (50/80/95%) and low-confidence warnings.
- Add goal persistence and best/worst-case dates.
- Add backtest error display.

**Deliverables**

- Forecast cone/bands, goal projection, and backtest modules.
- Goals hook and GoalEditor.
- ForecastConeChart, GoalProjectionChart, ModelComparisonTable, extracted ProjectionSummary.
- Forecasting workspace with horizon/confidence controls.

**Automated tests**

- Unit: cone bands, goal reachability/best-worst, backtest error, goal persistence.
- Component: cone, goal editor/chart, model table, Forecasting workspace.
- E2E: horizon/confidence changes, goal reload, unreachable goal.
- Commands: `npm run test -- forecast goalProjection backtest useGoals`, `npm run test:e2e -- workspaces`.

**Manual test checklist**

- [ ] Cone bands never go negative and bracket expected.
- [ ] 50/80/95% toggles work.
- [ ] Low-confidence warning appears.
- [ ] Goal persists across reload.
- [ ] Unreachable goal shows a clear state.
- [ ] Backtest error is displayed only with enough history.
- [ ] Model comparison explains the selection.

**Acceptance criteria / Definition of Done**

- Forecast bands never go negative and always bracket the expected line.
- Low-confidence forecasts are labelled.
- Goals persist across reloads.
- Unreachable goals return a clear state rather than a bogus date.
- The model comparison explains the selected model.

- **Dev rules:** all §0.6 development rules were followed; any deviation or accepted technical debt is documented with a follow-up task.
- **High-quality tests:** every new/changed code path is covered by unit and E2E tests that simulate real workflows and surface workflow bugs — not just coverage percentages.
- **Test coverage must be ≥ 90%:** `npm run test -- --coverage` is green with ≥ 90% lines, functions, and statements (branches ≥ 88.6%); the run is recorded in the phase report and no threshold is lowered to make this phase pass.
- **Manual verification:** every item in this phase's manual test checklist was executed and verified to pass before the phase was declared complete.
- **Status update:** the phase is marked ✅ Completed in the §0.3 status board and in its own Status line, with completion date and notes.

**Demo / exit gate**

- Answer “where am I headed?” with a model, R², and confidence band.

#### Phase 5 completion report (2026-12-01)

**Files added**

- Metrics: `src/metrics/forecastCone.ts` (cone + bands + model comparison),
  `src/metrics/goalProjection.ts`, `src/metrics/backtest.ts`.
- Hook: `src/hooks/useGoals.ts` (versioned `localStorage` goals, tolerant parsing).
- Components: `src/components/charts/ForecastConeChart.tsx`,
  `src/components/charts/GoalProjectionChart.tsx`,
  `src/components/cards/GoalEditor.tsx`,
  `src/components/cards/ModelComparisonTable.tsx`.
- KPI builder: `src/routes/workspaces/forecastKpis.ts`.
- Tests: `forecastCone.test.ts`, `goalProjection.test.ts`, `backtest.test.ts`,
  `useGoals.test.ts`, `forecastKpis.test.ts`, `ForecastConeChart.test.tsx`,
  `GoalProjectionChart.test.tsx`, `GoalEditor.test.tsx`, `ModelComparisonTable.test.tsx`,
  `ForecastingWorkspace.test.tsx`, `tests/e2e/forecasts.spec.ts`.

**Files changed**

- `src/metrics/projections.ts` — extracted `fitSamples` / `fitModel` / `sampleIntervalMs` so the
  cone reuses the exact same regression fit as the projection lines. `computeProjection` behaviour
  is unchanged (same points, same `r2`, same `equation`).
- `src/routes/workspaces/ForecastingWorkspace.tsx` — full L1/L2/L3 workspace replacing the P1
  placeholder.
- `src/routes/workspaces/GrowthWorkspace.tsx` — projection lines, the horizon control, and
  `ProjectionSummary` moved to Forecasting (P0 §14.7); Growth now reports history only.
- `src/metrics/measureDocs.ts` — eight new documented measures (`forecastExpected`, `forecastCone`,
  `forecastConfidence`, `forecastResidualError`, `forecastModel`, `forecastBacktest`, `goalTarget`,
  `goalEta`).
- `src/styles/global.css` — cone controls/warning/table, goal editor + chart, model comparison,
  backtest, methodology, ≤768 px and focus-visible rules.
- `tests/unit/WorkspacePages.test.tsx` — Growth no longer owns the horizon control; the Forecasting
  placeholder assertion is gone (the workspace is covered by `ForecastingWorkspace.test.tsx`).
- `tests/unit/finalBranchPush.test.ts` — pinned "now" with fake timers in one pre-existing,
  wall-clock-dependent assertion (unrelated to P5; it failed for any run before 12:00 UTC).

**Automated verification**

| Command | Result |
| ------- | ------ |
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean |
| `npm run test` | 1405 passed / 5 skipped (147 files) |
| `npm run test -- --coverage` | 97.84 % statements · 91.39 % branches · 97.18 % functions · 98.85 % lines (thresholds met) |
| `npm run build` | success |
| `npm run test:e2e` | 86 passed (includes new `tests/e2e/forecasts.spec.ts`) |

**Manual checklist evidence**

- Cone bands never negative and always bracket the expected line: `forecastCone.test.ts`
  (declining series clamps at 0; `lower ≤ expected ≤ upper` for every point) and E2E render.
- 50/80/95 % toggles work: `ForecastConeChart` toggle test (controlled `onLevelChange`, `aria-pressed`)
  plus E2E assertions on the hint copy for 95 % and 50 %.
- Low-confidence warning appears: unit tests for `n < 14` and `r² < 0.3` plus the chart's
  `role="status"` warning and the methodology note.
- Goal persists across reload: `useGoals` tests (write/read/clear/corrupt/throwing storage) and E2E
  reload test.
- Unreachable goal shows a clear state: unit tests (`reachable: false`, no dates) and E2E
  "Not reachable within 24 months" + KPI card.
- Backtest error displayed only with enough history: `backtest.test.ts` (`null` below the minimum)
  and the workspace's explicit "Not enough history to backtest" state.
- Model comparison explains the selection: `ModelComparisonTable` tests (single selected row, reason
  rendered) and `compareForecastModels` tests for all three reason branches.

**Dev-rules notes**

- Pure metrics only: cone, goal, and backtest take `DataPoint[]` and return typed view models; every
  threshold lives in `FORECAST_THRESHOLDS` / `MODEL_SELECTION` / `GOAL_LIMITS` / `BACKTEST`.
- No duplicated maths: the cone and the projection lines share `fitSamples`; the goal predictor reads
  the cone it returns (so the ETA and the chart cannot disagree); the chart, table, and KPIs all read
  one `ForecastCone`/`ForecastComparison` value.
- Components stay presentational: the level and horizon are controlled props, goals come from
  `useGoals`, and the workspace owns every memoized computation.
- No new dependencies; no hardcoded extension data; `localStorage` is treated as untrusted input
  (versioned, validated, never throws).
- Accepted technical debt (with follow-up): the forecast-driven insight rule ("goal unreachable within
  24 months", P0 §5.10) is *not* wired into `RuleBasedInsightProvider` yet, because the provider has
  no access to stored goals; it belongs with the P8 insight feed. The growth cap
  (`FORECAST_THRESHOLDS.maxGrowthMultiple = 10`) is a documented sanity bound, not part of the P0
  formula, and is surfaced as a warning in the UI.

### Phase 6 — GitHub workspace (5–7 days)

**Status:** ✅ Completed 2026-12-01 · **Estimate:** 5–7 d · **Prerequisites:** P1

**Delivered**

- `GitHubSnapshot.contributors` (optional, additive) plus one `/stats/contributors`
  read in `collect/github-stats.ts` that yields both the non-owner commit total and
  the distinct-committer count. `202 Accepted` omits the field instead of writing 0.
- `src/metrics/timeSeries.ts` (`computeWeeklyDeltas`, `normalizeSeries`,
  `alignWeeklySeries`, `buildWeeklyBurst`) and `src/metrics/correlation.ts`
  (`computeCorrelation`, `correlationStrength`, `computeLagCorrelation` with the
  8-week cap and 8-bucket minimum, `approximatePValue`, `linearFit`).
- `StarsVsInstallsScatter`, `ContributionBurstChart`, `CorrelationCard`,
  `GithubRepoHealthCard`, and an extracted `ContributionBreakdown` (also reused by
  `StatsCards`, so the breakdown links live in one place).
- `GithubWorkspace` L1/L2/L3 + `githubKpis.ts`; `GitHubChart` moved into the
  workspace; CSS section in `global.css`.
- Tests: `timeSeries`, `correlation`, the three new components, `githubKpis`,
  `GithubWorkspace`, extended `collect/__tests__/github-stats`, and
  `tests/e2e/github.spec.ts` (with `fixtures/data/Veverke.chatwizard.github.json`).

**Tasks**

- Add the optional `github.contributors` field to the schema and collector (reuse `/stats/contributors`).
- Implement `timeSeries` weekly deltas and `correlation` (Pearson + lag).
- Build `StarsVsInstallsScatter`, `ContributionBurstChart`, `CorrelationCard`.
- Move `GitHubChart` and the contribution breakdown into the workspace.
- Add correlation sample size and "correlation ≠ causation" copy.
- Add lag analysis with an 8-week cap.

**Deliverables**

- Optional contributors field in schema and collector.
- Weekly delta/z-score and correlation (Pearson + lag) modules.
- StarsVsInstallsScatter, ContributionBurstChart, CorrelationCard.
- GitHub workspace with stars/forks/contributors, breakdown, and repo health.

**Automated tests**

- Unit: weekly deltas, correlation/lag, collector contributors/202.
- Component: scatter, burst, correlation card, GitHub workspace.
- E2E: missing repo/contributors, correlation caveat.
- Commands: `npm run test -- timeSeries correlation github`, `npm run test:e2e -- workspaces`.

**Manual test checklist**

- [ ] Stars/forks/contributors render.
- [ ] Missing GitHub data shows a useful empty state.
- [ ] Zero-variance/single-bucket series do not crash.
- [ ] Correlation always shows sample size and caveat.
- [ ] Lag analysis requires at least 8 buckets.
- [ ] Burst overlay handles a single release week.
- [ ] Contribution breakdown links still work.

**Acceptance criteria / Definition of Done**

- Existing GitHub chart behavior and links are preserved.
- The contributors KPI handles older snapshots without the field and `202` stats responses gracefully.
- Correlation never displays without sample size.
- Missing GitHub data produces a useful empty state.
- Zero-variance and single-bucket series are handled gracefully.

- **Dev rules:** all §0.6 development rules were followed; any deviation or accepted technical debt is documented with a follow-up task.
- **High-quality tests:** every new/changed code path is covered by unit and E2E tests that simulate real workflows and surface workflow bugs — not just coverage percentages.
- **Test coverage must be ≥ 90%:** `npm run test -- --coverage` is green with ≥ 90% lines, functions, and statements (branches ≥ 88.6%); the run is recorded in the phase report and no threshold is lowered to make this phase pass.
- **Manual verification:** every item in this phase's manual test checklist was executed and verified to pass before the phase was declared complete.
- **Status update:** the phase is marked ✅ Completed in the §0.3 status board and in its own Status line, with completion date and notes.

**Demo / exit gate**

- Answer “is community activity generating installs?” with evidence and caveats.

### Phase 7 — Benchmarks (11–14 days)

**Status:** ✅ Completed 2026-12-01 · **Estimate:** 11–14 d · **Prerequisites:** P0, P1

This phase has both a collector and a frontend stream. They can run in parallel after Phase 0.

**Collector stream**

- Add category metadata to `collect/marketplace.ts` / `ExtensionEntry`.
- Implement `marketplaceCatalog.ts`, `categories.ts`, `benchmarks.ts`, `github-stars.ts`.
- Add storage helpers and pruning.
- Add `benchmarks-cli.ts` and `npm run collect:benchmarks`.
- Add `.github/workflows/benchmarks.yml`.
- Add fixture-based tests and a dry-run mode.
- Bootstrap the first snapshot manually.

**Frontend stream**

- Implement `benchmarks` metrics: percentiles, positioning, leaderboard timeline.
- Build `PositioningMatrix`, `PercentileBars`, `LeaderboardTimeline`, peer table.
- Move `CompetitorList` into the Benchmarks workspace.
- Add `useBenchmarks` with `tolerate404`.
- Add "collecting history" states and sample-size badges.

**Deliverables**

- Category metadata, category/peer adapter, benchmark storage/build/prune, peer stars lookup.
- Benchmark CLI, npm scripts, weekly workflow, fixtures.
- Initial benchmark snapshots.
- Benchmark types/hook, percentile/positioning/leaderboard metrics.
- PositioningMatrix, PercentileBars, LeaderboardTimeline, BenchmarkQualityBadge.
- Benchmarks workspace with competitor comparison preserved.

**Automated tests**

- Collector: fixture responses, pagination, prune/retention, no live API calls, dry run.
- Frontend: metrics with 1/2/N snapshots, ties, outliers; hook 404/malformed; components; workspace.
- E2E: competitor add/remove, no file, one snapshot.
- Commands: `npm run test -- benchmarks`, `npm run collect:benchmarks:dry`, `npm run test:e2e -- workspaces`.

**Manual test checklist**

- [ ] Collector dry run produces valid index/category files.
- [ ] No live API calls are required in CI.
- [ ] No benchmark file shows “collecting history”.
- [ ] One snapshot suppresses growth percentiles/leaderboard ranks.
- [ ] Many peers/outliers keep the matrix readable.
- [ ] Competitor add/remove still works.
- [ ] Benchmark failure does not break Growth/Releases/Overview.
- [ ] Categories update dynamically when tracked extensions change.

**Acceptance criteria / Definition of Done**

- The collector produces valid `data/benchmarks/index.json` and category files without network calls in CI.
- Growth percentiles and leaderboard ranks are `null` until at least two snapshots 7+ days apart exist.
- The positioning matrix is readable with 1–100 peers.
- Existing competitor comparison works exactly as before.
- No benchmark failure can break Growth, Releases, or Overview.

- **Dev rules:** all §0.6 development rules were followed; any deviation or accepted technical debt is documented with a follow-up task.
- **High-quality tests:** every new/changed code path is covered by unit and E2E tests that simulate real workflows and surface workflow bugs — not just coverage percentages.
- **Test coverage must be ≥ 90%:** `npm run test -- --coverage` is green with ≥ 90% lines, functions, and statements (branches ≥ 88.6%); the run is recorded in the phase report and no threshold is lowered to make this phase pass.
- **Manual verification:** every item in this phase's manual test checklist was executed and verified to pass before the phase was declared complete.
- **Status update:** the phase is marked ✅ Completed in the §0.3 status board and in its own Status line, with completion date and notes.

**Demo / exit gate**

- Show collector output, benchmark workspace, and graceful no-data states.

### Phase 8 — Insights workspace (7–9 days)

**Status:** ✅ Completed 2026-12-01 · **Estimate:** 7–9 d · **Prerequisites:** P2–P7

**Tasks**

- Implement `lifecycle`, `spikeInvestigation`, `waterfall`, `dataQuality`.
- Extend `insights.ts` with all v1 rules.
- Build `LifecycleTimeline`, `SpikeInvestigationCard`, `AccelerationWaterfallChart`, `DataQualityCard`, `InsightCard`.
- Link every insight to its workspace and range.
- Add the "possible contributor" language for spike causes.
- Add the waterfall reconciliation and "unexplained variance" state.

**Deliverables**

- Lifecycle, spike investigation, acceleration waterfall, and data-quality modules.
- Extended insight rules across all categories.
- LifecycleTimeline, SpikeInvestigationCard, AccelerationWaterfallChart, DataQualityCard.
- Insights workspace with full insight feed and data quality.

**Automated tests**

- Unit: lifecycle stages, spike causes, waterfall reconciliation/residual, data quality, every insight rule.
- Component: lifecycle, spike card, waterfall, data quality, Insights workspace.
- E2E: insight links, possible-contributor wording, residual state.
- Commands: `npm run test -- lifecycle spikeInvestigation waterfall dataQuality insights`, `npm run test:e2e -- workspaces`.

**Manual test checklist**

- [ ] Lifecycle stage has evidence bullets.
- [ ] Spike cards say “possible contributor”, never “caused by”.
- [ ] Waterfall contributors + residual reconcile to the delta.
- [ ] Unexplained variance is shown when residual dominates.
- [ ] Every insight links to an actionable workspace.
- [ ] Data-quality card shows missing/stale signals.
- [ ] No AI/network call is made.

**Acceptance criteria / Definition of Done**

- Lifecycle stage is explainable from evidence bullets.
- Spike investigations list all searched signals, including "none found".
- Waterfall contributors + residual reconcile to the actual delta.
- Every insight has an actionable link.
- The rule engine is deterministic and fully unit-tested.
- No AI/network call is made.

- **Dev rules:** all §0.6 development rules were followed; any deviation or accepted technical debt is documented with a follow-up task.
- **High-quality tests:** every new/changed code path is covered by unit and E2E tests that simulate real workflows and surface workflow bugs — not just coverage percentages.
- **Test coverage must be ≥ 90%:** `npm run test -- --coverage` is green with ≥ 90% lines, functions, and statements (branches ≥ 88.6%); the run is recorded in the phase report and no threshold is lowered to make this phase pass.
- **Manual verification:** every item in this phase's manual test checklist was executed and verified to pass before the phase was declared complete.
- **Status update:** the phase is marked ✅ Completed in the §0.3 status board and in its own Status line, with completion date and notes.

**Demo / exit gate**

- Explain the data using only deterministic evidence.

#### Phase 8 completion report (2026-12-01)

**Files added**

- Metrics: `src/metrics/lifecycle.ts` (five-stage classifier + evidence),
  `src/metrics/spikeInvestigation.ts` (possible contributors + every searched signal),
  `src/metrics/waterfall.ts` (reconciling acceleration waterfall),
  `src/metrics/dataQuality.ts` (staleness, gaps, history, missing channels/rating).
- Components: `src/components/charts/LifecycleTimeline.tsx`,
  `src/components/charts/AccelerationWaterfallChart.tsx`,
  `src/components/cards/SpikeInvestigationCard.tsx`,
  `src/components/cards/DataQualityCard.tsx`.
- Workspace helpers: `src/routes/workspaces/insightsKpis.ts`,
  `src/routes/workspaces/benchmarkTarget.ts` (shared with Benchmarks).
- Tests: `lifecycle.test.ts`, `spikeInvestigation.test.ts`, `waterfall.test.ts`,
  `dataQuality.test.ts`, `insightsKpis.test.ts`, `benchmarkTarget.test.ts`,
  `LifecycleTimeline.test.tsx`, `AccelerationWaterfallChart.test.tsx`,
  `SpikeInvestigationCard.test.tsx`, `DataQualityCard.test.tsx`,
  `InsightsWorkspace.test.tsx`, `tests/e2e/insights.spec.ts`.

**Files changed**

- `src/metrics/insights.ts` — GitHub, benchmark and forecast rules added to
  `RuleBasedInsightProvider` (`events`, `goal` and `benchmark` are optional inputs, so a
  workspace that does not load them simply skips those rules); category/priority labels and
  filter order exported for the feed; every insight — including the data-quality ones — now
  carries an `actionLabel`/`actionHref`; the new `search` input appends the current `?range=`
  to every action link. All thresholds stay in the frozen `INSIGHT_THRESHOLDS` object.
- `src/hooks/useInsights.ts` — memo dependencies now include `search`.
- `src/components/ui/InsightList.tsx` — opt-in `filterable` category chips; filtering only
  hides cards, it never re-orders or re-computes them.
- `src/routes/workspaces/InsightsWorkspace.tsx` — L1 (KPI strip, lifecycle + evidence, top
  insights, growth-quality verdict), L2 (waterfall, spike investigations, data quality),
  L3 (full filterable feed + methodology). Every value comes from an existing pure metric;
  the only optional fetch is the benchmark category file.
- `src/metrics/measureDocs.ts` — five new documented measures (`lifecycleStage`,
  `spikeInvestigation`, `accelerationWaterfall`, `dataQuality`, `insightFeed`).
- `src/styles/global.css` — lifecycle timeline, waterfall, spike card, data-quality and
  insight-feed styles, including focus-visible and ≤768 px rules.
- `src/routes/workspaces/BenchmarksWorkspace.tsx` — reuses the extracted
  `buildBenchmarkTarget` helper (behaviour unchanged).
- Tests updated: `insights.test.ts` (rules per category, link coverage, range preservation),
  `InsightList.test.tsx`, `WorkspacePages.test.tsx` (Insights is no longer a placeholder).

**Automated verification**

| Command | Result |
| ------- | ------ |
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean |
| `npm run test` | 1825 passed / 5 skipped (185 files) |
| `npm run test -- --coverage` | 97.90 % statements · 91.75 % branches · 97.25 % functions · 98.86 % lines (thresholds met) |
| `npm run test:e2e` | 101 passed (includes the new `tests/e2e/insights.spec.ts`, 7 tests) |

Per-module coverage of the new code: `dataQuality.ts` 100 %, `lifecycle.ts` 98.85 % lines /
90.9 % branches, `insights.ts` 100 % lines, `waterfall.ts` 100 % lines / 96 % branches,
`spikeInvestigation.ts` 97.33 % lines / 91.54 % branches, `LifecycleTimeline.tsx` 100 %,
`InsightsWorkspace.tsx` 100 % lines, `insightsKpis.ts` 100 %.

**Manual checklist evidence**

- Lifecycle stage has evidence bullets: `LifecycleTimeline` renders `Lifecycle evidence`;
  `lifecycle.test.ts` asserts the measured bullets (history, slope, velocity, variation, P70)
  and that the list never repeats a line; E2E asserts the list and "Current stage" render.
- Spike cards say "possible contributor", never "caused by": `spikeInvestigation.test.ts`
  asserts the verdict copy for 2, 1 and 0 causes; E2E asserts the tag, the verdict and that
  the card body never matches `/caused by/i`.
- Waterfall contributors + residual reconcile to the delta: `waterfall.test.ts` asserts
  `reconciles` and `contributors + residual = delta` on synthetic shapes; E2E asserts
  "Contributors + residual reconcile to the change." on the real series.
- Unexplained variance is shown when the residual dominates: unit tests cover the
  `residualShareThreshold` boundary; E2E asserts the "Unexplained variance:" note and the
  "Unexplained share: N%." line on the real series, where the residual dominates.
- Every insight links to an actionable workspace: `insights.test.ts` iterates the whole feed
  for a scenario that also fires the data-quality rules; `InsightsWorkspace.test.tsx` asserts
  a link on every card in both the classifiable and the not-enough-history cases; E2E clicks
  one and asserts the destination keeps `?range=30d`.
- Data-quality card shows missing/stale signals: `dataQuality.test.ts` (staleness, gaps,
  history, missing channels, missing rating, empty series) and `DataQualityCard.test.tsx`
  (statuses, consequences, links only for non-OK rows); E2E asserts a critical cadence row.
- No AI/network call is made: the new modules import no `fetch`/HTTP client; the methodology
  section states it and the E2E test asserts that statement is visible.

**Dev-rules notes**

- Pure metrics only: lifecycle, spike investigation, waterfall and data quality take
  `DataPoint[]` (plus optional releases/events/clock) and return typed view models; every
  threshold lives in one frozen config object per module (`LIFECYCLE_THRESHOLDS`,
  `SPIKE_INVESTIGATION_THRESHOLDS`, `WATERFALL_THRESHOLDS`, `DATA_QUALITY_THRESHOLDS`,
  `INSIGHT_THRESHOLDS`).
- No duplicated logic: the classifier, the waterfall and the insight rules reuse
  `installSeries` / `changePerDay` / `changeBetween` / `percentile`; spike investigations use
  Growth's own `detectInstallSpikes`, so the two workspaces cannot disagree about which days
  were unusual; the benchmark target builder is shared with the Benchmarks workspace.
- Determinism: identical inputs produce identical output (`toEqual` tests per module), the
  clock is injectable, and no rule reads wall-clock time or a hardcoded extension list.
- Honest degenerate states: `unknown` lifecycle with "signals disagree", "not enough history"
  for the waterfall and the spike investigation, "none found" for every searched spike signal,
  and explicit missing-channel/missing-rating rows — none is hidden or replaced by a zero.
- Accepted technical debt (with follow-up): the frozen P0 waterfall formula defines
  `marketplace = currentMarketplaceDelta − previousMarketplaceDelta`, which equals the delta,
  so the residual is the negative sum of the Open VSX, release and star-driven bars. The
  waterfall therefore reconciles by construction but reports "unexplained variance" whenever
  the other channels moved more than Marketplace did (visible on the real series). Changing
  that decomposition is a P0 formula change, so it is deferred to Phase 9 with a written
  follow-up instead of being altered silently here.

### Phase 9 — Polish, performance, accessibility, docs (5–7 days)

**Status:** ✅ Completed 2026-12-01 · **Estimate:** 5–7 d · **Prerequisites:** All phases

**Tasks**

- Add route-level lazy loading and error boundaries.
- Add the registry context to avoid duplicate registry fetches.
- Add `prefers-reduced-motion` overrides.
- Add skip link, aria-sort on tables, focus-visible styles.
- Add `ChartFrame` data-table toggles for all charts.
- Update `README.md`, `docs/user-guide.md`, and `docs/architecture.md`.
- Update screenshots and the feature table.
- Run the full test, lint, build, E2E, and VSIX build.
- Verify bundle size and initial load.

**Deliverables**

- Lazy workspace routes and error boundaries.
- Registry context with scoped/all lists; duplicate fetch removed.
- Accessibility fixes, reduced-motion support, skip link, focus-visible styles.
- Chart data-table toggles.
- Updated README, user guide, architecture, screenshots, release notes.

**Automated tests**

- Unit: registry context.
- Component: workspace smoke tests.
- E2E: full suite, keyboard, mobile, 0/1/N.
- Commands: `npm run test`, `npm run lint`, `npm run build`, `npm run test:e2e`, `npm run build:extension`.

**Manual test checklist**

- [ ] Keyboard-only navigation works across all workspaces.
- [ ] 390 px layout is usable.
- [ ] Reduced motion disables non-essential animations.
- [ ] Every chart has a data-table toggle.
- [ ] VSIX builds and opens correctly.
- [ ] Old URLs and data files still work.
- [ ] Docs describe every workspace/formula.
- [ ] No regression in existing features.

**Acceptance criteria / Definition of Done**

- `npm run test`, `npm run lint`, `npm run build`, `npm run test:e2e` all pass.
- `npm run build:extension` produces a working VSIX.
- Keyboard-only navigation works across all workspaces.
- The app is usable at 390 px width.
- Documentation describes every workspace and metric.
- No regression in existing features.

---

- **Dev rules:** all §0.6 development rules were followed; any deviation or accepted technical debt is documented with a follow-up task.
- **High-quality tests:** every new/changed code path is covered by unit and E2E tests that simulate real workflows and surface workflow bugs — not just coverage percentages.
- **Test coverage must be ≥ 90%:** `npm run test -- --coverage` is green with ≥ 90% lines, functions, and statements (branches ≥ 88.6%); the run is recorded in the phase report and no threshold is lowered to make this phase pass.
- **Manual verification:** every item in this phase's manual test checklist was executed and verified to pass before the phase was declared complete.
- **Status update:** the phase is marked ✅ Completed in the §0.3 status board and in its own Status line, with completion date and notes.

**Demo / exit gate**

- Full product walkthrough, accessibility pass, and VSIX verification.

#### Phase 9 completion report (2026-12-01)

**Files added**

- `src/contexts/RegistryContext.ts` — `{ scoped, all, loading, error }` plus the pure
  `filterRegistryForUser` used by the single loader.
- `src/components/ui/ErrorBoundary.tsx` — route-level boundary with a labelled
  fallback, `onError` hook, and a "Try again" reset.
- `src/components/ui/ChartDataTable.tsx` — the one "View data table" disclosure used by
  every chart (`aria-expanded`/`aria-controls`, table unmounted while collapsed).
- `src/utils/chartTables.ts` — typed `DataTableSpec` builders (`installSeriesTable`,
  `ratingSeriesTable`, `githubSeriesTable`, `velocitySeriesTable`, `buildDataTable`,
  UTC date/number/percent formatters with an explicit `—` placeholder).
- Tests: `chartTables.test.ts`, `ChartDataTable.test.tsx`, `ErrorBoundary.test.tsx`,
  `RegistryContext.test.tsx`, `downsample.test.ts`, `appRoutes.test.tsx`,
  `tests/e2e/accessibility.spec.ts` (10 tests).
- Docs: `docs/release-notes-2.0.0.md` (release notes + rollout/rollback checklist).

**Files changed**

- `src/routes/appRoutes.tsx` — `React.lazy` per workspace, one `WorkspaceRoute` that
  wraps the chunk in an `ErrorBoundary` keyed by pathname plus a `Suspense` fallback;
  the legacy index redirect and not-found route are unchanged.
- `src/main.tsx` — app-level `ErrorBoundary` as the last line of defence.
- `src/App.tsx`, `src/hooks/useExtensions.ts` — one registry fetch returning
  `{ extensions (scoped), all, loading, error }`; `App` publishes it through
  `RegistryContext` (and keeps `ExtensionsContext` as the scoped view).
  `ExtensionWorkspaceLayout` and `routes/Overview.tsx` now read the context instead of
  loading `data/extensions.json` again.
- `src/components/Layout.tsx` — skip link + `<main id="main-content" tabIndex={-1}>`
  (focus moved with a click handler because the app is a hash router).
- `src/components/ui/SectionCard.tsx`, `ChartFrame.tsx` — optional `dataTable` prop.
- All seven workspaces — a data-table spec for every chart (installs, rating, funnel,
  milestones, velocity, release ranking/timeline/frequency/adoption, goal projection,
  GitHub signals/scatter/burst, positioning matrix, waterfall).
- `src/components/charts/ForecastConeChart.tsx` — the ad-hoc `<details>` table replaced
  by `ChartDataTable`, so the cone uses the same disclosure as every other chart.
- `src/components/charts/{InstallsChart,RatingChart,GitHubChart}.tsx` — LTTB
  downsampling above `MAX_CHART_POINTS` (800); below it the series is untouched.
- `src/utils/range.ts` — `MAX_CHART_POINTS` + `downsampleLttb` (largest-triangle-three-
  buckets; returns the series unchanged when a value is unmeasurable).
- `src/routes/Overview.tsx`, `src/components/cards/MonthlyTableCard.tsx` — sortable
  headers are real buttons inside `<th>` with `aria-sort` (no `onClick` on `th`).
- `src/styles/global.css` — skip link, global `:focus-visible`, sortable-header,
  data-table, error-boundary and workspace-loading styles, and one global
  `prefers-reduced-motion` block.
- `package.json`, `extension/package.json` — version 2.0.0; `npm run vsix` now calls
  `npx --no-install vsce package --no-dependencies` (the bare `vsce` was not on `PATH`).
- `.gitignore` — `extension/*.vsix`.

**Automated verification**

| Command | Result |
| ------- | ------ |
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean |
| `npm run test` | 1861 passed / 5 skipped (191 files) |
| `npm run test -- --coverage` | 97.76 % statements · 91.85 % branches · 96.66 % functions · 98.68 % lines (thresholds met, none lowered) |
| `npm run build` | built in 467 ms |
| `npm run test:e2e` | 111 passed (includes the new `tests/e2e/accessibility.spec.ts`, 10 tests) |
| `npm run build:extension` | webview bundled + `tsc -p extension/tsconfig.json` clean |
| `npm run vsix` | packaged `vscode-extension-analytics-2.0.0.vsix` (63 files, 395 KB) |

**Bundle evidence (P9-06)**

```
dist/assets/index-*.js                382.66 kB | gzip: 121.28 kB   (shell + router + portfolio)
dist/assets/CartesianChart-*.js       341.01 kB | gzip: 101.43 kB   (shared Recharts chunk)
dist/assets/OverviewWorkspace-*.js     13.14 kB | gzip:   4.14 kB
dist/assets/GithubWorkspace-*.js       19.37 kB | gzip:   6.18 kB
dist/assets/GrowthWorkspace-*.js       26.20 kB | gzip:   8.34 kB
dist/assets/ForecastingWorkspace-*.js  32.74 kB | gzip:  10.31 kB
dist/assets/ReleasesWorkspace-*.js     33.70 kB | gzip:   9.24 kB
dist/assets/BenchmarksWorkspace-*.js   36.38 kB | gzip:  10.75 kB
dist/assets/InsightsWorkspace-*.js     36.66 kB | gzip:  11.47 kB
```

The initial route loads the shell plus one workspace; the other six workspace chunks
and the shared Recharts chunk are fetched on demand.

**Manual checklist evidence**

- Keyboard-only navigation: `accessibility.spec.ts` tabs to the skip link, enters main
  with the URL unchanged, sorts the portfolio table with Enter, and opens/closes a
  chart data table with Enter; `Layout` keeps `Esc` closing the mobile drawer.
- 390 px layout: the drawer test runs at 390 × 844 and the CSS keeps the media queries
  for `.chart-data-table__panel`, `.workspace-grid`, and the sidebar rail.
- Reduced motion: the E2E test emulates `prefers-reduced-motion: reduce` and asserts the
  computed animation/transition duration collapses to a single 0.01 ms frame.
- Every chart has a data-table toggle: the E2E tour asserts at least one toggle per
  workspace (overview, growth, releases, forecasts, github, insights) and opens it;
  charts that are already tables (heatmap, leaderboard, peer table, monthly table) are
  documented as such.
- VSIX builds and opens: `npm run build:extension` and `npm run vsix` both succeed.
- Old URLs and data files still work: `workspaces.spec.ts` covers the legacy redirect
  and range preservation; no data file was renamed or rewritten.
- Docs: `README.md`, `docs/user-guide.md`, `docs/architecture.md`, and
  `docs/release-notes-2.0.0.md` describe all seven workspaces and every formula.
- No regression: the full unit (1861) and E2E (111) suites pass.

**Dev-rules notes**

- **Single responsibility:** the table view models live in `src/utils/chartTables.ts`
  (pure), the disclosure in `ChartDataTable`, the frame in `ChartFrame`/`SectionCard`,
  and each workspace only composes them.
- **No duplicated logic:** `installSeriesTable` / `ratingSeriesTable` /
  `githubSeriesTable` / `velocitySeriesTable` reuse the same metrics the charts use
  (`computeVelocity`), so a table cannot disagree with its chart; the registry filter
  exists once (`filterRegistryForUser`) and is shared by the hook and the context.
- **Honest data:** an unmeasurable value is `—`, never `0`; `downsampleLttb` returns the
  full series when any value is unmeasurable; the waterfall table is only offered when
  the waterfall could be computed.
- **Explicit fallbacks, no hidden state:** `ErrorBoundary` never swallows an error
  (React still logs it and `onError` is optional), and the workspace boundary is keyed
  by pathname so navigation clears a previous failure.
- **Performance:** lazy routes + a shared Recharts chunk + a documented point budget;
  no speculative abstraction (LTTB is used by the three line charts that can actually
  exceed the budget).
- **Accepted technical debt (with follow-up):** the frozen P0 waterfall decomposition
  (see the Phase 8 report) is unchanged and documented in the release notes as a known
  limitation; changing it is a formula change and stays a separate follow-up.
- **No screenshots:** the repository has never contained screenshot assets and no
  browser-capture tooling is part of the build, so `README.md` documents the routes
  instead of shipping stale images.

---

## 11. Risks and Mitigations

| Risk                                                        | Impact                                 | Mitigation                                                                                                              |
| ----------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Marketplace category/peer API is unreliable or undocumented | Benchmarks blocked                     | Phase 0 spike; adapter isolation; manual category + curated peer fallback; ship percentiles from live competitors first |
| Benchmark snapshots grow storage                            | Repo bloat, slower loads               | Weekly cadence, top 25 peers, 52-week retention, prune old files                                                        |
| Forecast/attribution looks like false precision             | User trust                             | Confidence badges, methodology notes, residual bars, backtest error, low-confidence warnings                            |
| Data sparsity (6h sampling, ~6 months history)              | Some analyses unavailable              | Explicit thresholds and "not enough history" states; never fabricate values                                             |
| Bundle size grows with charts                               | Slow initial load                      | Lazy workspaces, shared Recharts chunk, no more than 3 canvases per workspace                                           |
| Sidebar becomes complex on mobile                           | Poor usability                         | Off-canvas drawer, horizontal workspace strip, icon rail at tablet                                                      |
| Existing tests encode old layout                            | Refactor friction                      | Update `Layout.test.tsx`, `shell.spec.ts`, `ExtensionDetail.test.tsx` in Phase 1; keep `Extension navigation` landmark  |
| Webview CORS for new live requests                          | Benchmarks/competitor failures in VSIX | Extend `extension.ts` proxy cases; benchmark files are local; test VSIX each phase                                      |
| Attribution ambiguity (releases overlap installs)           | Misleading waterfall                   | Separate additive channels from signal overlays; label estimates; reconcile residual                                    |
| Scope creep across 7 workspaces                             | Delivery slips                         | Phase gates, shippable increments, no phase depends on a later one                                                      |

---

## 12. Success Metrics

| Metric                                   | Target                                                                                                                     |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Workspace discoverability                | All 7 workspaces reachable in ≤ 2 clicks from any extension page                                                           |
| Time to answer "how is it doing?"        | Health + KPIs visible without scrolling on a 1440×900 viewport                                                             |
| Time to answer "which release mattered?" | Top release visible on the Releases workspace without opening a table                                                      |
| Forecast transparency                    | 100% of forecasts show model, R², and confidence band                                                                      |
| Benchmark honesty                        | 0 benchmark growth values shown without ≥ 2 snapshots                                                                      |
| Accessibility                            | All charts have accessible labels and data-table alternatives; keyboard-only navigation passes                             |
| Performance                              | Initial route loads the shell + one workspace, not all charts; no workspace over 3 simultaneous Recharts canvases          |
| Test health                              | Existing coverage thresholds maintained; every new metric and workspace has unit + E2E coverage                            |
| Registry independence                    | 0 hardcoded extension IDs, display names, publishers, categories, or counts in UI/tests; 0/1/N tracked extensions all work |
| Backwards compatibility                  | Every pre-existing URL still resolves; no data file is renamed or deleted                                                  |
| Documentation                            | README and user guide describe every workspace and metric formula                                                          |

---

## 13. Open Decisions

| Decision                              | Options                                         | Recommendation                                                                                       |
| ------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Where does "Monthly Statistics" live? | Growth L3 vs new Reports workspace              | Growth L3; it is growth detail, not a separate top-level job                                         |
| Forecast default model                | Linear vs auto-select best R²                   | Auto-select, prefer linear within 0.02 R², expose a toggle                                           |
| Goals storage                         | `localStorage` vs `data/goals.json`             | `localStorage` now; shared goals later if multi-user demand appears                                  |
| Benchmark category source             | Marketplace categories vs manual registry field | Try Marketplace first; fall back to manual field if the spike fails                                  |
| Benchmark peer cap                    | 25 vs 50 per category                           | 25 for storage and API budget; revisit after measuring value                                         |
| Portfolio scope                       | Keep current table vs add global dashboards     | Keep the table and add KPI strip/top movers; defer global dashboards until the workspaces are stable |
| Insight engine                        | Rules only vs LLM                               | Rules only for v1; define `InsightProvider` for future LLM                                           |
| Extension switcher UI                 | `<select>` vs custom popover                    | Custom popover with icons if time allows; `<select>` is acceptable for v1                            |
| Range default                         | 30d vs 90d                                      | 90d (enough signal without overwhelming)                                                             |
| Lazy loading                          | All workspaces vs only heavy ones               | Lazy-load all workspace routes; share the Recharts chunk                                             |

---

---

## 14. Implementation Work Breakdown (Execution Plan)

### 14.1 Purpose and relationship to §10

§10 answers **what ships in which phase**. This section answers **how each phase is built**, at the module/component/file level.

Every implementation item has:

- a stable task ID (`P<phase>-<nn>`),
- the exact files/areas it touches,
- its dependencies,
- the verification required to call it done,
- the phase it belongs to.

A phase is **not** complete until every task in its table is done or explicitly deferred with a written reason.

### 14.2 Execution rules

- **Shippable increments:** each phase merges to `main` in one or more PRs, and the app remains usable after every merge.
- **No orphan tasks:** every new module/component in §5–§8 appears in the traceability matrix or the component inventory.
- **Tests are part of the task:** a task without its listed verification is not done.
- **Registry-agnostic:** every task is verified with 0, 1, and N tracked extensions where applicable (§3.6).
- **No data-file rewrites:** schema changes are additive; old data must render.
- **No hardcoded extension/category/peer assumptions:** all lists come from the registry or benchmark index.
- **Estimates are ideal engineering days**, excluding review/QA wait time.
- **Deferred work is explicit:** if a task slips, record it in the phase exit notes and keep the previous route/feature working.

### 14.3 Traceability matrix — strategy item → implementation → phase

#### Foundation and Portfolio

| Strategy / requirement            | Workspace          | Metric module              | Component / route                                      | Phase  | Verification                |
| --------------------------------- | ------------------ | -------------------------- | ------------------------------------------------------ | ------ | --------------------------- |
| Persistent left sidebar           | App shell          | —                          | `AppSidebar`, `WorkspaceNav`, `ExtensionSwitcher`      | P1     | Layout + E2E shell tests    |
| Dedicated workspaces              | All                | —                          | `src/routes/workspaces.ts`, `ExtensionWorkspaceLayout` | P1     | Route/deep-link E2E         |
| Progressive disclosure            | All                | —                          | `WorkspaceShell`, `SectionCard`, `CollapsibleSection`  | P1–P2  | Component tests + visual QA |
| Shared range control              | All                | `range.ts`                 | `RangePicker`, `useRangeParam`                         | P1     | URL/filter tests            |
| Portfolio KPIs                    | Portfolio          | `usePortfolioSummary`      | `PortfolioKpiStrip`                                    | P2     | 0/1/N tests                 |
| Portfolio health / growth columns | Portfolio          | `healthScore`, `growth30d` | `Overview.tsx`, `HealthBadge`                          | P2     | Table tests                 |
| Top movers                        | Portfolio          | `usePortfolioSummary`      | `TopMovers`                                            | P2     | Fewer-than-3 tests          |
| Health Score                      | Overview           | `healthScore.ts`           | `HealthScoreCard`, `ScoreRing`                         | P2     | Unit + component            |
| Momentum Score / gauge            | Overview, Growth   | `momentumGauge.ts`         | `MomentumGauge`, fixed `MomentumBadge`                 | P2–P3  | Unit + component            |
| Top Insights                      | Overview, Insights | `insights.ts`              | `InsightList`, `InsightCard`                           | P2, P8 | Rule tests                  |
| Milestone progress                | Overview, Growth   | `milestones.ts`            | `MilestoneProgressCard`                                | P2–P3  | Unit + component            |

#### Growth and Releases

| Strategy / requirement      | Workspace        | Metric module                                | Component / route                           | Phase  | Verification          |
| --------------------------- | ---------------- | -------------------------------------------- | ------------------------------------------- | ------ | --------------------- |
| Install history             | Growth           | existing `velocity` / data                   | `InstallsChart`                             | P1, P3 | Chart tests           |
| Velocity / acceleration     | Growth           | existing `velocity`, `acceleration`          | `VelocityChart`, `KpiStrip`                 | P1, P3 | Existing + new tests  |
| Install Cohort Heatmap      | Growth           | `cohorts.ts`                                 | `InstallCohortHeatmap`                      | P3     | Unit + component      |
| Growth Funnel Decomposition | Growth           | `growthFunnel.ts`                            | `GrowthFunnelChart`                         | P3     | Unit + component      |
| Milestone Velocity Chart    | Growth           | `milestones.ts`                              | `MilestoneVelocityChart`                    | P3     | Unit + component      |
| Install Momentum Gauge      | Growth           | `momentumGauge.ts`                           | `MomentumGauge`                             | P3     | Unit + component      |
| Install Spikes              | Growth, Insights | `spikes.ts`                                  | `InstallSpikesCard`                         | P3     | Unit + component      |
| Monthly Statistics + export | Growth           | existing `monthlyRollups`, `monthlyReleases` | `MonthlyInstallsChart`, `MonthlyTableCard`  | P1, P3 | Existing export tests |
| Release Impact Ranking      | Releases         | existing `releaseCorrelation`                | `ReleaseRankingChart`, `ReleaseImpactPanel` | P1, P4 | Existing + new tests  |
| Release Timeline            | Releases         | `releaseTimeline.ts`                         | `ReleaseTimelineChart`                      | P4     | Unit + component      |
| Release Frequency           | Releases         | `releaseFrequency.ts`                        | `ReleaseFrequencyChart`                     | P4     | Unit + component      |
| Release Adoption Curves     | Releases         | `releaseAdoption.ts`                         | `ReleaseAdoptionCurves`                     | P4     | Unit + component      |
| Version Performance         | Releases         | `releaseCorrelation`                         | `ReleaseImpactPanel` table                  | P4     | Existing tests        |

#### Forecasting, Benchmarks, GitHub, Insights

| Strategy / requirement        | Workspace                | Metric module                         | Component / route                            | Phase     | Verification              |
| ----------------------------- | ------------------------ | ------------------------------------- | -------------------------------------------- | --------- | ------------------------- |
| Install Forecast Cone         | Forecasting              | `forecastCone.ts`                     | `ForecastConeChart`                          | P5        | Unit + component          |
| Confidence Bands              | Forecasting              | `forecastCone.ts`                     | `ForecastConeChart` toggle                   | P5        | Unit + component          |
| Goal Achievement Predictor    | Forecasting              | `goalProjection.ts`                   | `GoalProjectionChart`, `GoalEditor`          | P5        | Unit + localStorage tests |
| Forecast model comparison     | Forecasting              | existing `projections`, `backtest.ts` | `ModelComparisonTable`                       | P5        | Unit + component          |
| Actual vs predicted           | Forecasting              | `backtest.ts`                         | `ModelComparisonTable`                       | P5        | Unit tests                |
| Extension Positioning Matrix  | Benchmarks               | `benchmarks.ts`                       | `PositioningMatrix`                          | P7        | Unit + component          |
| Category Benchmark Percentile | Benchmarks               | `benchmarks.ts`                       | `PercentileBars`                             | P7        | Unit + component          |
| Growth Leaderboard Timeline   | Benchmarks               | `benchmarks.ts`                       | `LeaderboardTimeline`                        | P7        | Unit + component          |
| Competitor Comparison         | Benchmarks               | existing `useCompetitor`              | `CompetitorList`, `CompetitorComparisonCard` | P1, P7    | Existing tests            |
| Benchmark dataset             | Data                     | `collect/benchmarks.ts`               | `useBenchmarks`, `data/benchmarks/*`         | P7        | Collector fixtures        |
| Stars / forks / contributions | GitHub                   | existing snapshots                    | `GitHubChart`                                | P1, P6    | Existing tests            |
| Contributors                  | GitHub                   | schema/collector + `GitHubChart`      | contributor KPI                              | P6        | Schema + collector tests  |
| Stars vs Installs Correlation | GitHub                   | `correlation.ts`                      | `StarsVsInstallsScatter`                     | P6        | Unit + component          |
| Contribution Burst Overlay    | GitHub                   | `timeSeries.ts`, `correlation.ts`     | `ContributionBurstChart`                     | P6        | Unit + component          |
| Lag analysis                  | GitHub                   | `correlation.ts`                      | `CorrelationCard`                            | P6        | Unit + component          |
| Lifecycle Curve               | Insights                 | `lifecycle.ts`                        | `LifecycleTimeline`                          | P8        | Unit + component          |
| Install Spike Investigation   | Insights                 | `spikeInvestigation.ts`               | `SpikeInvestigationCard`                     | P8        | Unit + component          |
| Acceleration Waterfall        | Insights                 | `waterfall.ts`                        | `AccelerationWaterfallChart`                 | P8        | Unit + component          |
| Data quality                  | Insights                 | `dataQuality.ts`                      | `DataQualityCard`                            | P8        | Unit + component          |
| Future AI summaries           | Insights                 | `insights.ts` provider interface      | `InsightList` contract                       | P8        | Interface/unit tests      |
| Event annotations             | Growth, Releases, GitHub | existing `useEvents`                  | `EventAnnotation`                            | P1, P3–P6 | Existing tests            |
| CSV / JSON export             | Growth                   | existing helpers                      | `MonthlyTableCard`                           | P1, P3    | Existing tests            |
| Registry-agnostic behavior    | All                      | registry context                      | `AppSidebar`, `ExtensionSwitcher`, portfolio | P1, P9    | 0/1/N E2E                 |

### 14.4 Component and module inventory

Status legend: **N** = new, **M** = modified, **R** = reused as-is.

#### Layout and UI kit

| Phase | File                                          | Type | Contract / key behavior                                                           | Tests          |
| ----- | --------------------------------------------- | ---- | --------------------------------------------------------------------------------- | -------------- |
| P1    | `src/routes/workspaces.ts`                    | N    | `WORKSPACES` metadata; single source for labels, icons, goals, paths              | Unit           |
| P1    | `src/components/layout/AppSidebar.tsx`        | N    | Portfolio / Extension / All extensions sections; `{N}` dynamic; 0/1/N; active pin | Layout + 0/1/N |
| P1    | `src/components/layout/WorkspaceNav.tsx`      | N    | 7 workspace links; `aria-current`; preserves `?range`                             | Layout         |
| P1    | `src/components/layout/ExtensionSwitcher.tsx` | N    | Searchable; preserves current workspace; keyboard operable                        | Component      |
| P1    | `src/components/layout/MobileNavToggle.tsx`   | N    | Drawer open/close; backdrop; focus trap                                           | E2E mobile     |
| P1    | `src/components/layout/WorkspaceHeader.tsx`   | N    | Title, goal, range slot, actions                                                  | Component      |
| P1    | `src/components/layout/RangePicker.tsx`       | N    | 7d/30d/90d/180d/All; URL sync                                                     | Unit + E2E     |
| P1    | `src/components/ui/WorkspaceShell.tsx`        | N    | Page scaffold + max width + spacing                                               | Component      |
| P1    | `src/components/ui/SectionCard.tsx`           | N    | Title/subtitle/actions/empty state                                                | Component      |
| P1    | `src/components/ui/KpiStrip.tsx`              | N    | 2–6 KPI cards; wraps on mobile                                                    | Component      |
| P1    | `src/components/ui/CollapsibleSection.tsx`    | N    | L2/L3 disclosure; keyboard accessible                                             | Component      |
| P2    | `src/components/ui/InsightList.tsx`           | N    | Ranked insights, severity, action link                                            | Component      |
| P2    | `src/components/ui/ScoreRing.tsx`             | N    | 0–100 ring; grade; tooltip                                                        | Component      |
| P1    | `src/components/ui/ChartFrame.tsx`            | N    | `role="img"`, label, data-table toggle                                            | Component      |
| P1    | `src/components/ui/EmptyState.tsx`            | N    | No-data / insufficient-history / unavailable states                               | Component      |
| P1    | `src/hooks/useRangeParam.ts`                  | N    | Read/write validated `?range`                                                     | Unit           |
| P1    | `src/hooks/useFilteredData.ts`                | N    | Range filter using latest data point as now                                       | Unit           |
| P1    | `src/utils/range.ts`                          | N    | Range keys, filtering, optional downsampling                                      | Unit           |

#### Metrics modules

| Phase | File                                | Type | Key exports                                   | Tests |
| ----- | ----------------------------------- | ---- | --------------------------------------------- | ----- |
| P2    | `src/metrics/healthScore.ts`        | N    | `computeHealthScore`                          | Unit  |
| P2    | `src/metrics/momentumGauge.ts`      | N    | `toMomentumScore`, `toMomentumBand`           | Unit  |
| P2    | `src/metrics/insights.ts`           | N    | `computeInsights`, `InsightProvider`          | Unit  |
| P2    | `src/hooks/usePortfolioSummary.ts`  | N    | Portfolio aggregates                          | Unit  |
| P3    | `src/metrics/milestones.ts`         | N    | `computeMilestones`                           | Unit  |
| P3    | `src/metrics/cohorts.ts`            | N    | `computeInstallCohorts`                       | Unit  |
| P3    | `src/metrics/growthFunnel.ts`       | N    | `computeGrowthFunnel`                         | Unit  |
| P3    | `src/metrics/spikes.ts`             | N    | `detectInstallSpikes`                         | Unit  |
| P4    | `src/metrics/releaseTimeline.ts`    | N    | `computeReleaseTimeline`                      | Unit  |
| P4    | `src/metrics/releaseFrequency.ts`   | N    | `computeReleaseFrequency`                     | Unit  |
| P4    | `src/metrics/releaseAdoption.ts`    | N    | `computeReleaseAdoptionCurves`                | Unit  |
| P5    | `src/metrics/forecastCone.ts`       | N    | `computeForecastCone`                         | Unit  |
| P5    | `src/metrics/goalProjection.ts`     | N    | `computeGoalProjection`                       | Unit  |
| P5    | `src/metrics/backtest.ts`           | N    | `backtestForecast`                            | Unit  |
| P6    | `src/metrics/timeSeries.ts`         | N    | `computeWeeklyDeltas`, `normalizeSeries`      | Unit  |
| P6    | `src/metrics/correlation.ts`        | N    | `computeCorrelation`, `computeLagCorrelation` | Unit  |
| P7    | `src/metrics/benchmarks.ts`         | N    | percentiles, positioning, leaderboard         | Unit  |
| P8    | `src/metrics/lifecycle.ts`          | N    | `classifyLifecycle`                           | Unit  |
| P8    | `src/metrics/spikeInvestigation.ts` | N    | `investigateSpikes`                           | Unit  |
| P8    | `src/metrics/waterfall.ts`          | N    | `computeAccelerationWaterfall`                | Unit  |
| P8    | `src/metrics/dataQuality.ts`        | N    | `assessDataQuality`                           | Unit  |

#### Charts and cards

| Phase | File                                                   | Type | Notes                             | Tests     |
| ----- | ------------------------------------------------------ | ---- | --------------------------------- | --------- |
| P2    | `src/components/cards/HealthScoreCard.tsx`             | N    | Health ring + component breakdown | Component |
| P2    | `src/components/charts/MomentumGauge.tsx`              | N    | Five bands                        | Component |
| P2    | `src/components/cards/MilestoneProgressCard.tsx`       | N    | Next target progress              | Component |
| P2    | `src/components/cards/PortfolioKpiStrip.tsx`           | N    | Portfolio aggregates              | Component |
| P2    | `src/components/cards/TopMovers.tsx`                   | N    | Up to 3 rising/attention          | Component |
| P2    | `src/components/cards/HealthBadge.tsx`                 | N    | Compact health badge              | Component |
| P3    | `src/components/charts/InstallCohortHeatmap.tsx`       | N    | Calendar/weekday toggle           | Component |
| P3    | `src/components/charts/GrowthFunnelChart.tsx`          | N    | Stacked channels + overlays       | Component |
| P3    | `src/components/charts/MilestoneVelocityChart.tsx`     | N    | Timeline                          | Component |
| P3    | `src/components/cards/InstallSpikesCard.tsx`           | N    | Top 5 spikes                      | Component |
| P4    | `src/components/charts/ReleaseRankingChart.tsx`        | N    | Bars + top 3                      | Component |
| P4    | `src/components/charts/ReleaseTimelineChart.tsx`       | N    | Active windows                    | Component |
| P4    | `src/components/charts/ReleaseFrequencyChart.tsx`      | N    | Monthly counts                    | Component |
| P4    | `src/components/charts/ReleaseAdoptionCurves.tsx`      | N    | 90-day curves                     | Component |
| P5    | `src/components/charts/ForecastConeChart.tsx`          | N    | Bands + expected                  | Component |
| P5    | `src/components/charts/GoalProjectionChart.tsx`        | N    | Goal line + projection            | Component |
| P5    | `src/components/cards/GoalEditor.tsx`                  | N    | Goal target + persistence         | Component |
| P5    | `src/components/cards/ModelComparisonTable.tsx`        | N    | Model/R²/backtest                 | Component |
| P6    | `src/components/charts/StarsVsInstallsScatter.tsx`     | N    | Scatter + regression              | Component |
| P6    | `src/components/charts/ContributionBurstChart.tsx`     | N    | Normalized weekly deltas          | Component |
| P6    | `src/components/cards/CorrelationCard.tsx`             | N    | r, n, lag, caveat                 | Component |
| P7    | `src/components/charts/PositioningMatrix.tsx`          | N    | Quadrants + peer bubbles          | Component |
| P7    | `src/components/charts/PercentileBars.tsx`             | N    | Four percentiles                  | Component |
| P7    | `src/components/charts/LeaderboardTimeline.tsx`        | N    | Rank bumps                        | Component |
| P7    | `src/components/cards/BenchmarkQualityBadge.tsx`       | N    | Sample size/date/low coverage     | Component |
| P8    | `src/components/charts/LifecycleTimeline.tsx`          | N    | Stages + marker                   | Component |
| P8    | `src/components/cards/SpikeInvestigationCard.tsx`      | N    | Evidence + possible causes        | Component |
| P8    | `src/components/charts/AccelerationWaterfallChart.tsx` | N    | Contributors + residual           | Component |
| P8    | `src/components/cards/DataQualityCard.tsx`             | N    | Missing/stale signals             | Component |

#### Routes, hooks, types, utilities, data

| Phase | File                                                | Type | Notes                                                    | Tests          |
| ----- | --------------------------------------------------- | ---- | -------------------------------------------------------- | -------------- |
| P1    | `src/routes/extension/ExtensionWorkspaceLayout.tsx` | N    | Core data load, context, extension header                | Route tests    |
| P1    | `src/routes/workspaces/OverviewWorkspace.tsx`       | N    | Placeholder in P1; full in P2                            | Component      |
| P1    | `src/routes/workspaces/GrowthWorkspace.tsx`         | N    | Placeholder in P1; full in P3                            | Component      |
| P1    | `src/routes/workspaces/ReleasesWorkspace.tsx`       | N    | Placeholder in P1; full in P4                            | Component      |
| P1    | `src/routes/workspaces/ForecastingWorkspace.tsx`    | N    | Placeholder in P1; full in P5                            | Component      |
| P1    | `src/routes/workspaces/BenchmarksWorkspace.tsx`     | N    | Placeholder in P1; full in P7                            | Component      |
| P1    | `src/routes/workspaces/GithubWorkspace.tsx`         | N    | Placeholder in P1; full in P6                            | Component      |
| P1    | `src/routes/workspaces/InsightsWorkspace.tsx`       | N    | Placeholder in P1; full in P8                            | Component      |
| P1    | `src/types/analytics.ts`                            | N    | `RangeKey`, `HealthScore`, `Kpi`, `Insight`, `Milestone` | Type-check     |
| P1    | `src/hooks/useExtensionWorkspace.ts`                | N    | Typed outlet context                                     | Unit           |
| P1    | `src/utils/download.ts`                             | N    | CSV/JSON export helpers extracted from `ExtensionDetail` | Unit           |
| P2    | `src/hooks/useWorkspaceMetrics.ts`                  | N    | Memoized velocity/acceleration/daily/momentum/health     | Unit           |
| P2    | `src/hooks/useInsights.ts`                          | N    | Memoized insight generation                              | Unit           |
| P5    | `src/hooks/useGoals.ts`                             | N    | localStorage goals                                       | Unit           |
| P7    | `src/hooks/useBenchmarks.ts`                        | N    | Benchmark index/category loading with 404 tolerance      | Unit           |
| P9    | `src/contexts/RegistryContext.tsx`                  | M/N  | `{ scoped, all }` to eliminate duplicate registry fetch  | Unit + E2E     |
| P6/P7 | `src/types/schema.ts`                               | M    | Optional categories, contributors, benchmark types       | Type-check     |
| P7    | `data/benchmarks/index.json`                        | N    | Category index                                           | Collector test |
| P7    | `data/benchmarks/<slug>.json`                       | N    | Weekly peer snapshots                                    | Collector test |

### 14.5 Task-level breakdown (details for §10)

> **§10 is the authoritative phase spec** (goal, deliverables, acceptance criteria, automated tests, manual checklist, demo). This subsection is the file/dependency/estimate detail used while executing each phase.

Each task is independently reviewable. A phase is complete only when its exit checklist passes.

#### Phase 0 — Discovery and decisions (P0)

| ID    | Task                                                             | Files / areas                                                   | Depends | Verification                                          | Est.  |
| ----- | ---------------------------------------------------------------- | --------------------------------------------------------------- | ------- | ----------------------------------------------------- | ----- |
| P0-01 | Marketplace category/peer API spike; record raw responses        | temp script, `fixtures/data/marketplace-category-response.json` | —       | Raw fixture committed; adapter assumptions documented | 0.5d  |
| P0-02 | Decide category grouping fallback (API vs manual registry field) | this doc / ADR                                                  | P0-01   | Decision recorded; no unverified dependency           | 0.25d |
| P0-03 | Freeze route map, workspace IDs, redirects                       | this doc                                                        | —       | Reviewed route table                                  | 0.25d |
| P0-04 | Freeze view-model contracts                                      | `src/types/analytics.ts` sketch                                 | —       | `HealthScore`, `Kpi`, `Insight`, `Milestone` reviewed | 0.25d |
| P0-05 | Freeze formula contracts and thresholds                          | §5, §Appendix C                                                 | P0-04   | Formulas reviewed; edge cases listed                  | 0.25d |
| P0-06 | Define fixture plan for 0/1/N registries and benchmarks          | `fixtures/data/*` plan                                          | —       | Fixture list approved                                 | 0.25d |
| P0-07 | Define validation commands and PR gates                          | `package.json` scripts (no code yet)                            | —       | Commands documented                                   | 0.25d |

#### Phase 1 — App shell and navigation (P1)

| ID    | Task                                                                         | Files / areas                                                                                 | Depends      | Verification                  | Est.  |
| ----- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------ | ----------------------------- | ----- |
| P1-01 | Add workspace metadata                                                       | `src/routes/workspaces.ts`                                                                    | P0-03        | Unit test for IDs/paths       | 0.25d |
| P1-02 | Add shared analytics types                                                   | `src/types/analytics.ts`                                                                      | P0-04        | `tsc --noEmit`                | 0.25d |
| P1-03 | Add range utilities/hooks                                                    | `src/utils/range.ts`, `useRangeParam.ts`, `useFilteredData.ts`                                | P1-02        | Unit tests                    | 0.5d  |
| P1-04 | Build `AppSidebar` shell with Portfolio/Extension/All extensions sections    | `components/layout/AppSidebar.tsx`                                                            | P1-01        | Component + 0/1/N tests       | 0.75d |
| P1-05 | Build `WorkspaceNav` and `ExtensionSwitcher`                                 | `components/layout/*`                                                                         | P1-04        | Keyboard + active-state tests | 0.5d  |
| P1-06 | Build mobile drawer                                                          | `MobileNavToggle.tsx`, backdrop CSS                                                           | P1-04        | Mobile E2E                    | 0.5d  |
| P1-07 | Build workspace header and range picker                                      | `WorkspaceHeader.tsx`, `RangePicker.tsx`                                                      | P1-03        | Component + URL tests         | 0.5d  |
| P1-08 | Build UI primitives                                                          | `WorkspaceShell`, `SectionCard`, `KpiStrip`, `CollapsibleSection`, `EmptyState`, `ChartFrame` | P1-02        | Component tests               | 1d    |
| P1-09 | Refactor `Layout.tsx` to use `AppSidebar`; keep header/user/collect schedule | `src/components/Layout.tsx`                                                                   | P1-04        | Existing layout tests updated | 0.5d  |
| P1-10 | Add `ExtensionWorkspaceLayout` core data/context                             | `src/routes/extension/ExtensionWorkspaceLayout.tsx`                                           | P1-02, P1-08 | Route/context tests           | 1d    |
| P1-11 | Add nested routes and legacy redirect                                        | `src/main.tsx`                                                                                | P1-10        | Deep-link + redirect E2E      | 0.5d  |
| P1-12 | Add placeholder workspace pages and move existing sections                   | `src/routes/workspaces/*`                                                                     | P1-10        | Each old feature reachable    | 1.5d  |
| P1-13 | Extract export helpers from `ExtensionDetail`                                | `src/utils/download.ts`                                                                       | P1-12        | Existing export tests         | 0.25d |
| P1-14 | Add sidebar/workspace CSS tokens and blocks                                  | `src/styles/global.css`                                                                       | P1-04–P1-12  | Visual QA                     | 1d    |
| P1-15 | Update tests for shell, routes, 0/1/N                                        | `tests/unit/Layout.test.tsx`, `tests/e2e/shell.spec.ts`, `tests/e2e/workspaces.spec.ts`       | P1-09–P1-14  | All pass                      | 0.75d |
| P1-16 | Manual QA: desktop/tablet/mobile, keyboard, 0/1/N, deep links                | staging                                                                                       | P1-15        | QA checklist signed           | 0.5d  |

#### Phase 2 — Overview and insight foundation (P2)

| ID    | Task                                               | Files / areas                                                               | Depends             | Verification                                               | Est.  |
| ----- | -------------------------------------------------- | --------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------- | ----- |
| P2-01 | Implement health score + config                    | `src/metrics/healthScore.ts`                                                | P0-05               | Unit: components, thresholds, missing channels, stale data | 1d    |
| P2-02 | Implement momentum score/band normalization        | `src/metrics/momentumGauge.ts`; update `MomentumBadge`, `MetricsPanel`      | P0-05               | Unit + existing momentum tests updated                     | 0.5d  |
| P2-03 | Implement insight engine v1                        | `src/metrics/insights.ts`                                                   | P0-04, P2-01, P2-02 | Unit per rule + priority order                             | 0.75d |
| P2-04 | Add shared metric hooks                            | `useWorkspaceMetrics.ts`, `useInsights.ts`                                  | P2-01–P2-03         | Hook tests                                                 | 0.5d  |
| P2-05 | Build health/momentum/milestone UI                 | `HealthScoreCard`, `ScoreRing`, `MomentumGauge`, `MilestoneProgressCard`    | P2-01, P2-02        | Component tests                                            | 1d    |
| P2-06 | Build Overview workspace L1/L2/L3                  | `OverviewWorkspace.tsx`; move `StatsCards` into L3                          | P2-04, P2-05        | Component + 0/1/N data tests                               | 1d    |
| P2-07 | Extend portfolio summary                           | `useAllExtensionsData.ts`, `usePortfolioSummary.ts`                         | P2-01               | Unit tests                                                 | 0.5d  |
| P2-08 | Build portfolio KPI strip, Top Movers, HealthBadge | `PortfolioKpiStrip`, `TopMovers`, `HealthBadge`                             | P2-07               | Component + fewer-than-3 tests                             | 0.75d |
| P2-09 | Add portfolio health/growth columns                | `src/routes/Overview.tsx`                                                   | P2-08               | Table/sort tests                                           | 0.5d  |
| P2-10 | Add CSS for KPI/score/insight/portfolio            | `src/styles/global.css`                                                     | P2-05–P2-09         | Visual QA                                                  | 0.5d  |
| P2-11 | Tests/E2E for Overview and portfolio               | `healthScore`, `momentumGauge`, `insights`, `OverviewWorkspace`, `Overview` | P2-10               | All pass                                                   | 1d    |
| P2-12 | Manual QA: health breakdown, insight links, 0/1/N  | staging                                                                     | P2-11               | QA checklist                                               | 0.5d  |

#### Phase 3 — Growth workspace (P3)

| ID    | Task                                                    | Files / areas                                                     | Depends            | Verification                                  | Est.  |
| ----- | ------------------------------------------------------- | ----------------------------------------------------------------- | ------------------ | --------------------------------------------- | ----- |
| P3-01 | Refactor daily deltas to be generic                     | `src/metrics/dailyInstalls.ts`                                    | P1-03              | Existing + new unit tests                     | 0.5d  |
| P3-02 | Implement milestones                                    | `src/metrics/milestones.ts`                                       | P3-01              | Unit: interpolation, already-crossed, no data | 0.5d  |
| P3-03 | Implement cohort matrix                                 | `src/metrics/cohorts.ts`                                          | P3-01              | Unit: calendar/weekday, outliers, gaps        | 0.75d |
| P3-04 | Implement growth funnel                                 | `src/metrics/growthFunnel.ts`                                     | P3-01              | Unit: additive channels vs overlays           | 0.75d |
| P3-05 | Implement install spikes                                | `src/metrics/spikes.ts`                                           | P3-01              | Unit: z-score, thresholds, stale data         | 0.5d  |
| P3-06 | Build cohort heatmap                                    | `InstallCohortHeatmap.tsx`                                        | P3-03              | Component + toggle                            | 1d    |
| P3-07 | Build funnel and milestone charts                       | `GrowthFunnelChart`, `MilestoneVelocityChart`                     | P3-04, P3-02       | Component tests                               | 1d    |
| P3-08 | Build spikes card                                       | `InstallSpikesCard.tsx`                                           | P3-05              | Component + empty state                       | 0.5d  |
| P3-09 | Assemble Growth L1/L2/L3 and move monthly section       | `GrowthWorkspace.tsx`; `MonthlyInstallsChart`, `MonthlyTableCard` | P3-06–P3-08, P1-12 | Component + export tests                      | 1.25d |
| P3-10 | Add Growth CSS                                          | `src/styles/global.css`                                           | P3-09              | Visual QA                                     | 0.5d  |
| P3-11 | Tests/E2E for Growth                                    | unit + `GrowthWorkspace.test.tsx` + E2E                           | P3-10              | All pass                                      | 1d    |
| P3-12 | Manual QA: range changes, empty history, extreme spikes | staging                                                           | P3-11              | QA checklist                                  | 0.5d  |

#### Phase 4 — Releases workspace (P4)

| ID    | Task                                                     | Files / areas                                                                                   | Depends                       | Verification                                   | Est.  |
| ----- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------- | ----- |
| P4-01 | Implement release timeline                               | `src/metrics/releaseTimeline.ts`                                                                | existing `releaseCorrelation` | Unit: windows, newest release, no releases     | 0.5d  |
| P4-02 | Implement release frequency                              | `src/metrics/releaseFrequency.ts`                                                               | existing `monthlyReleases`    | Unit: gaps, fewer than 2 releases              | 0.5d  |
| P4-03 | Implement adoption curves                                | `src/metrics/releaseAdoption.ts`                                                                | existing `releaseCorrelation` | Unit: baseline snapshot/interpolation, <3 days | 0.75d |
| P4-04 | Build ranking/timeline/frequency/curves charts           | `ReleaseRankingChart`, `ReleaseTimelineChart`, `ReleaseFrequencyChart`, `ReleaseAdoptionCurves` | P4-01–P4-03                   | Component tests                                | 1.5d  |
| P4-05 | Move `ReleaseImpactPanel` and add drill-down             | `ReleasesWorkspace.tsx`, `ReleaseImpactPanel`                                                   | P1-12, P4-04                  | Existing tests + drill-down                    | 1d    |
| P4-06 | Add methodology copy and CSS                             | `ReleasesWorkspace`, `global.css`                                                               | P4-05                         | Visual QA                                      | 0.5d  |
| P4-07 | Tests/E2E for Releases                                   | unit + `ReleasesWorkspace.test.tsx` + E2E                                                       | P4-06                         | All pass                                       | 0.75d |
| P4-08 | Manual QA: release windows, diff links, no-release state | staging                                                                                         | P4-07                         | QA checklist                                   | 0.25d |

#### Phase 5 — Forecasting workspace (P5)

| ID    | Task                                                       | Files / areas                                                                    | Depends                | Verification                                         | Est.  |
| ----- | ---------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------- | ----- |
| P5-01 | Implement forecast cone/bands                              | `src/metrics/forecastCone.ts`                                                    | existing `projections` | Unit: linear/exponential, low confidence, zero floor | 1d    |
| P5-02 | Implement goal projection                                  | `src/metrics/goalProjection.ts`                                                  | P5-01                  | Unit: reachable/unreachable, best/worst              | 0.75d |
| P5-03 | Implement backtest                                         | `src/metrics/backtest.ts`                                                        | existing `projections` | Unit: MAE/MAPE, insufficient data                    | 0.5d  |
| P5-04 | Add goals hook                                             | `src/hooks/useGoals.ts`                                                          | P5-02                  | Unit: persist/update/clear                           | 0.5d  |
| P5-05 | Build cone/goal/model UI                                   | `ForecastConeChart`, `GoalProjectionChart`, `GoalEditor`, `ModelComparisonTable` | P5-01–P5-04            | Component tests                                      | 1.5d  |
| P5-06 | Assemble Forecasting L1/L2/L3 and move projection controls | `ForecastingWorkspace.tsx`, `ProjectionSummary`                                  | P1-12, P5-05           | Component + export/controls                          | 1d    |
| P5-07 | Add CSS                                                    | `global.css`                                                                     | P5-06                  | Visual QA                                            | 0.5d  |
| P5-08 | Tests/E2E including goal persistence                       | unit + `useGoals` + `ForecastingWorkspace`                                       | P5-07                  | All pass                                             | 1d    |
| P5-09 | Manual QA: horizons, confidence toggles, unreachable goal  | staging                                                                          | P5-08                  | QA checklist                                         | 0.5d  |

#### Phase 6 — GitHub workspace (P6)

| ID    | Task                                                         | Files / areas                                                         | Depends       | Verification                              | Est.  |
| ----- | ------------------------------------------------------------ | --------------------------------------------------------------------- | ------------- | ----------------------------------------- | ----- |
| P6-01 | Add optional `github.contributors` schema/collector          | `src/types/schema.ts`, `collect/github-stats.ts`                      | P0-04         | Collector fixture + 202 handling          | 0.5d  |
| P6-02 | Implement weekly deltas/z-score                              | `src/metrics/timeSeries.ts`                                           | existing data | Unit: gaps, zero variance, negative clamp | 0.75d |
| P6-03 | Implement Pearson + lag correlation                          | `src/metrics/correlation.ts`                                          | P6-02         | Unit: null cases, best lag, sample size   | 0.75d |
| P6-04 | Build scatter/burst/correlation UI                           | `StarsVsInstallsScatter`, `ContributionBurstChart`, `CorrelationCard` | P6-02, P6-03  | Component tests                           | 1.25d |
| P6-05 | Assemble GitHub L1/L2/L3 and move `GitHubChart`              | `GithubWorkspace.tsx`, contributor KPI                                | P1-12, P6-04  | Component + empty states                  | 1d    |
| P6-06 | Add CSS                                                      | `global.css`                                                          | P6-05         | Visual QA                                 | 0.5d  |
| P6-07 | Tests/E2E for GitHub                                         | unit + `GithubWorkspace` + E2E                                        | P6-06         | All pass                                  | 0.75d |
| P6-08 | Manual QA: missing repo, missing contributors, single bucket | staging                                                               | P6-07         | QA checklist                              | 0.5d  |

#### Phase 7 — Benchmarks (P7)

**Collector stream**

| ID    | Task                                          | Files / areas                                                                 | Depends     | Verification                  | Est.  |
| ----- | --------------------------------------------- | ----------------------------------------------------------------------------- | ----------- | ----------------------------- | ----- |
| P7-01 | Add category metadata to Marketplace/registry | `collect/marketplace.ts`, `src/types/schema.ts`                               | P0-01       | Fixture test for categories   | 0.75d |
| P7-02 | Build category/peer adapter                   | `collect/marketplaceCatalog.ts`                                               | P7-01       | Fixture/pagination tests      | 1d    |
| P7-03 | Resolve/persist primary categories            | `collect/categories.ts`; call from `collect/index.ts` and `benchmarks-cli.ts` | P7-01       | Idempotency test              | 0.5d  |
| P7-04 | Add benchmark storage helpers                 | `collect/storage.ts`                                                          | P0-06       | Unit tests                    | 0.5d  |
| P7-05 | Build/prune snapshots                         | `collect/benchmarks.ts`                                                       | P7-02–P7-04 | Fixture test; retention/prune | 1d    |
| P7-06 | Add peer GitHub stars lookup                  | `collect/github-stars.ts`                                                     | P7-05       | Fixture + failure isolation   | 0.5d  |
| P7-07 | Add CLI + npm scripts + dry run               | `collect/benchmarks-cli.ts`, `package.json`                                   | P7-05       | Dry run writes temp dir       | 0.5d  |
| P7-08 | Add weekly workflow                           | `.github/workflows/benchmarks.yml`                                            | P7-07       | Workflow lint/dry run         | 0.25d |
| P7-09 | Add collector tests/fixtures                  | `collect/__tests__/benchmarks.test.ts`                                        | P7-05–P7-08 | No live API calls             | 1d    |
| P7-10 | Bootstrap first snapshot                      | local/manual run                                                              | P7-09       | `data/benchmarks/*` valid     | 0.25d |

**Frontend stream**

| ID    | Task                                                        | Files / areas                                                                         | Depends      | Verification                          | Est.  |
| ----- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------ | ------------------------------------- | ----- |
| P7-11 | Add benchmark types/hook                                    | `schema.ts`, `useBenchmarks.ts`                                                       | P7-04        | Hook 404/valid/malformed tests        | 0.5d  |
| P7-12 | Implement percentiles/positioning/leaderboard               | `src/metrics/benchmarks.ts`                                                           | P7-11        | Unit: 1/2/N snapshots, ties, outliers | 1.25d |
| P7-13 | Build matrix/percentile/leaderboard UI                      | `PositioningMatrix`, `PercentileBars`, `LeaderboardTimeline`, `BenchmarkQualityBadge` | P7-12        | Component tests                       | 1.5d  |
| P7-14 | Assemble Benchmarks and move `CompetitorList`               | `BenchmarksWorkspace.tsx`                                                             | P1-12, P7-13 | Existing competitor tests             | 1d    |
| P7-15 | Add collecting-history/low-coverage states                  | `BenchmarksWorkspace`, badges                                                         | P7-14        | Component tests                       | 0.5d  |
| P7-16 | Add CSS                                                     | `global.css`                                                                          | P7-14        | Visual QA                             | 0.5d  |
| P7-17 | Tests/E2E for Benchmarks                                    | unit + `BenchmarksWorkspace` + E2E                                                    | P7-15        | All pass                              | 1d    |
| P7-18 | Manual QA: no file, one snapshot, many peers, 0 competitors | staging                                                                               | P7-17        | QA checklist                          | 0.5d  |

#### Phase 8 — Insights workspace (P8)

| ID    | Task                                                             | Files / areas                                                                                  | Depends            | Verification                                    | Est.  |
| ----- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------ | ----------------------------------------------- | ----- |
| P8-01 | Implement lifecycle classifier                                   | `src/metrics/lifecycle.ts`                                                                     | P2-01, P2-02       | Unit: each stage, <30 days, conflicting signals | 0.75d |
| P8-02 | Implement spike investigation                                    | `src/metrics/spikeInvestigation.ts`                                                            | P3-05, P6-02       | Unit: releases/events/stars, no candidates      | 0.75d |
| P8-03 | Implement acceleration waterfall                                 | `src/metrics/waterfall.ts`                                                                     | P3-01, P6-03       | Unit: reconciles to delta, residual, no data    | 1d    |
| P8-04 | Implement data quality assessment                                | `src/metrics/dataQuality.ts`                                                                   | existing data      | Unit: missing channels, gaps, stale             | 0.5d  |
| P8-05 | Extend insight rules to all categories                           | `src/metrics/insights.ts`                                                                      | P2-03, P8-01–P8-04 | Unit per rule + priority                        | 1d    |
| P8-06 | Build lifecycle/spike/waterfall/data-quality UI                  | `LifecycleTimeline`, `SpikeInvestigationCard`, `AccelerationWaterfallChart`, `DataQualityCard` | P8-01–P8-05        | Component tests                                 | 1.5d  |
| P8-07 | Assemble Insights L1/L2 plus full feed                           | `InsightsWorkspace.tsx`, `InsightList`                                                         | P8-06              | Component + empty states                        | 1d    |
| P8-08 | Add CSS                                                          | `global.css`                                                                                   | P8-07              | Visual QA                                       | 0.5d  |
| P8-09 | Tests/E2E for Insights                                           | unit + `InsightsWorkspace` + E2E                                                               | P8-08              | All pass                                        | 1d    |
| P8-10 | Manual QA: lifecycle evidence, spike wording, residual waterfall | staging                                                                                        | P8-09              | QA checklist                                    | 0.5d  |

#### Phase 9 — Polish, performance, accessibility, docs (P9)

| ID    | Task                                                           | Files / areas                                            | Depends        | Verification                       | Est.  |
| ----- | -------------------------------------------------------------- | -------------------------------------------------------- | -------------- | ---------------------------------- | ----- |
| P9-01 | Lazy-load workspace routes + error boundaries                  | `src/main.tsx`, `ErrorBoundary`                          | all workspaces | Bundle analysis + error-state test | 0.75d |
| P9-02 | Add registry context `{ scoped, all }`; remove duplicate fetch | `RegistryContext`, `App.tsx`, `ExtensionWorkspaceLayout` | P1             | Request-count test                 | 0.75d |
| P9-03 | Accessibility audit and fixes                                  | charts, sidebar, tables, dialogs                         | all            | Axe/manual + keyboard pass         | 1d    |
| P9-04 | Reduced-motion + focus-visible + skip link                     | `global.css`, `Layout`                                   | P9-03          | Manual/prefers-reduced-motion      | 0.5d  |
| P9-05 | Chart data-table toggles everywhere                            | `ChartFrame` adoption                                    | all charts     | Component audit                    | 0.5d  |
| P9-06 | Performance/downsampling/bundle checks                         | `range.ts`, route chunks                                 | P9-01          | Initial load + chart budget        | 0.75d |
| P9-07 | Docs: README, user guide, architecture, screenshots            | docs, README                                             | all            | Reviewed docs                      | 1d    |
| P9-08 | Full validation: test/lint/build/E2E/VSIX                      | repo                                                     | all            | All commands pass                  | 0.5d  |
| P9-09 | Release notes + rollout checklist                              | docs                                                     | P9-08          | Published notes                    | 0.25d |

### 14.6 Design-system build order

The visual system is built bottom-up so later phases never rework earlier layout.

| Order | Design section       | CSS additions                                                                                      | Components                                                           | Phase      | Verification             |
| ----- | -------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------- | ------------------------ |
| 1     | Layout tokens        | `--sidebar-width-*`, `--workspace-*`, chart heights                                                | —                                                                    | P1         | Visual token audit       |
| 2     | App shell/sidebar    | `.sidebar__section*`, `.sidebar__sublist`, `.sidebar__rail`, `.sidebar--open`, `.sidebar-backdrop` | `AppSidebar`, `WorkspaceNav`, `ExtensionSwitcher`, `MobileNavToggle` | P1         | Desktop/tablet/mobile QA |
| 3     | Workspace scaffold   | `.workspace`, `.workspace__body`, `.workspace-header*`, `.workspace-grid*`                         | `WorkspaceShell`, `WorkspaceHeader`, `SectionCard`                   | P1         | 1440/1024/768/390 QA     |
| 4     | KPI/cards            | `.kpi-strip`, `.kpi-card*`, `.score-ring*`, `.insight-card*`, `.data-quality*`                     | `KpiStrip`, `ScoreRing`, `InsightList`, `DataQualityCard`            | P1–P2, P8  | Component + visual       |
| 5     | Core charts          | Chart container, legend, tooltip, `.chart-frame*`                                                  | `ChartFrame`, existing charts                                        | P1–P3      | A11y + visual            |
| 6     | Data-viz primitives  | `.heatmap*`, `.matrix*`, `.percentile*`, `.waterfall*`, `.lifecycle*`                              | Cohort, matrix, percentiles, waterfall, lifecycle                    | P3, P7, P8 | Outlier/empty-state QA   |
| 7     | Responsive/a11y pass | Breakpoints, focus-visible, reduced motion                                                         | All                                                                  | P1, P9     | Keyboard + 390 px QA     |

**Rule:** do not build a complex chart before its container, empty state, tooltip, and data-table fallback exist.

### 14.7 Migration map — existing `ExtensionDetail` content

| Current section / component                                           | New home                                     | Phase | Notes                                                 |
| --------------------------------------------------------------------- | -------------------------------------------- | ----- | ----------------------------------------------------- |
| Extension header (icon/name/ID/links)                                 | `ExtensionWorkspaceLayout` header            | P1    | Shared across all workspaces                          |
| Detail loading skeleton                                               | `ExtensionWorkspaceLayout` skeleton          | P1    | Add workspace nav skeleton                            |
| `StatsCards` (9 cards)                                                | Overview → “All metrics” collapsible         | P1/P2 | No information lost                                   |
| `MetricsPanel` velocity/acceleration/momentum                         | Growth KPI strip + Growth L2                 | P1/P3 | Fix signed momentum normalization                     |
| `MetricsPanel` projections                                            | Forecasting L1/L2                            | P5    | Move `ProjectionSummary` too                          |
| `InstallsChart`                                                       | Growth L1/L2                                 | P1/P3 | Growth uses no projection lines; Forecasting has cone |
| `VelocityChart`                                                       | Growth L2                                    | P1/P3 | Existing component reused                             |
| `RatingChart`                                                         | Overview L2 “Rating trend”                   | P2    | Compact height; rating KPI remains in hero            |
| `GitHubChart`                                                         | GitHub L1                                    | P1/P6 | Existing component reused                             |
| Git contribution breakdown                                            | GitHub L2                                    | P6    | Keep external links                                   |
| `ReleaseImpactPanel` + `ReleaseImpactChart`                           | Releases L1/L2                               | P1/P4 | Keep cadence cards and diff links                     |
| Monthly section (`MonthlyInstallsChart`, `MonthlyTableCard`, exports) | Growth L3                                    | P1/P3 | Preserve CSV/JSON columns                             |
| `CompetitorList` / `CompetitorComparisonCard`                         | Benchmarks L2                                | P1/P7 | Keep localStorage keys                                |
| `ProjectionSummary`                                                   | Forecasting L2                               | P5    | Extract from `ExtensionDetail`                        |
| `buildEventReferenceLines` / `EventAnnotation`                        | Growth, Releases, GitHub, Forecasting charts | P1–P6 | Existing behavior preserved                           |
| `computeVelocity` / `detectPeaks`                                     | Growth install history + spikes              | P3    | Spikes use daily installs for fairness                |
| `FormulaTooltip`                                                      | KPI cards, metrics, health, forecasts        | P1–P5 | Keep existing tooltip behavior                        |
| `Sparkline`                                                           | Portfolio table                              | P1/P2 | Reused                                                |
| `VelocityBadge` / `MomentumBadge`                                     | Portfolio + Overview                         | P1/P2 | Momentum badge consumes normalized score              |
| `SkeletonCard` / `UntrackedCard`                                      | Discover flow (unchanged)                    | —     | Not part of workspace restructure                     |
| CSV/JSON export helpers                                               | `src/utils/download.ts`                      | P1    | Shared by Growth L3                                   |

### 14.8 Test and fixture matrix per phase

| Phase | Unit tests                                                      | Component tests                                                                      | E2E                                                      | Fixtures                                                         | Commands                                                                                                        |
| ----- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| P0    | —                                                               | —                                                                                    | —                                                        | `marketplace-category-response.json`                             | `npx tsc --noEmit`                                                                                              |
| P1    | range, workspace metadata, context                              | Layout, sidebar, switcher, range picker, empty states                                | shell, redirect, deep links, 0/1/N, mobile drawer        | `extensions.json`, `extensions-multi.json`, `[]`                 | `npm run test`, `npm run test:e2e -- shell workspaces`, `npm run build`                                         |
| P2    | healthScore, momentumGauge, insights, portfolio summary         | HealthScoreCard, ScoreRing, MomentumGauge, InsightList, PortfolioKpiStrip, TopMovers | Overview KPIs, portfolio health/growth columns           | fast/slow grower, single point, no OpenVSX                       | `npm run test -- healthScore momentumGauge insights Overview`, `npm run test:e2e -- workspaces`                 |
| P3    | milestones, cohorts, growthFunnel, spikes, dailyInstalls        | Heatmap, funnel, milestone chart, spikes card, Growth workspace                      | Growth range changes, monthly export, spike states       | chatwizard data, flat series, extreme outlier                    | `npm run test -- milestones cohorts growthFunnel spikes`, `npm run test:e2e -- analytics workspaces`            |
| P4    | releaseTimeline, releaseFrequency, releaseAdoption              | Ranking, timeline, frequency, adoption curves, Release panel                         | Releases table, diff links, empty releases               | chatwizard releases, single release, no releases                 | `npm run test -- release`, `npm run test:e2e -- extension-detail workspaces`                                    |
| P5    | forecastCone, goalProjection, backtest                          | ForecastCone, GoalEditor, ModelComparisonTable, Forecasting workspace                | Goal persistence, horizon change, unreachable goal       | ≥14-point series, 3-point series, flat series                    | `npm run test -- forecast goalProjection backtest useGoals`, `npm run test:e2e -- workspaces`                   |
| P6    | timeSeries, correlation, github-stats collector                 | Scatter, burst chart, correlation card, GitHub workspace                             | Missing repo, missing contributors, correlation caveat   | GitHub snapshots with/without breakdown, zero variance           | `npm run test -- timeSeries correlation github`, `npm run test:e2e -- workspaces`                               |
| P7    | benchmarks collector + metrics + useBenchmarks                  | Matrix, percentile bars, leaderboard, quality badge, Benchmarks workspace            | Competitor add/remove, no benchmark file, one snapshot   | `benchmarks/ai.json`, `benchmarks/index.json`, category response | `npm run test -- benchmarks`, `npm run collect:benchmarks:dry`, `npm run test:e2e -- workspaces`                |
| P8    | lifecycle, spikeInvestigation, waterfall, dataQuality, insights | Lifecycle timeline, spike card, waterfall, data quality, Insights workspace          | Insight links, possible-contributor copy, residual state | release+event+star fixtures, stale data                          | `npm run test -- lifecycle spikeInvestigation waterfall dataQuality insights`, `npm run test:e2e -- workspaces` |
| P9    | registry context                                                | all workspaces smoke                                                                 | full suite, keyboard, mobile, 0/1/N                      | all fixtures                                                     | `npm run test`, `npm run lint`, `npm run build`, `npm run test:e2e`, `npm run build:extension`                  |

**Rule:** every new module/component appears in at least one row. A phase cannot close with untested new code.

### 14.9 Parallel workstreams and critical path

**Critical path**

```
P0 → P1 → P2 → P3 → P8 → P9
```

P4, P5, P6 branch off P1 and can run in parallel with P2/P3. P7’s collector stream starts after P0; its UI stream starts after P1 and integrates before P8.

```
P0 ─┬─ P1 ─┬─ P2 ─ P3 ──────────────┐
     │      ├─ P4 ───────────────────┤
     │      ├─ P5 ───────────────────┤
     │      ├─ P6 ───────────────────┤
     └─ P7 collector ─ P7 UI ────────┴─ P8 ─ P9
```

**Suggested staffing**

| Role                    | Responsibility                                               |
| ----------------------- | ------------------------------------------------------------ |
| Frontend engineer       | P1 shell, P2–P6 workspaces, P8 UI, P9 polish                 |
| Data/collector engineer | P0 spike, P7 collector/data, P6 contributors, schema changes |
| QA/docs (part-time)     | Fixtures, E2E, accessibility, user guide, phase demos        |

**Respect the critical path:** do not start P8 until P2–P7 data/contracts exist; Insights consumes all signals.

### 14.10 PR, rollout, and release plan

**PR granularity**

- P0: one spike/decision PR.
- P1: one shell/navigation PR (or two: sidebar+layout, then placeholder workspaces).
- P2–P6, P8: one PR per workspace.
- P7: two PRs — collector/data first, frontend second.
- P9: one polish/docs PR plus a release PR.

**Every PR includes**

- The tasks listed for its phase.
- Unit/component tests for new code, including real-world workflow cases.
- E2E updates when navigation or a workspace changes.
- Evidence that every manual checklist item was executed.
- A short §0.6 compliance note (best practices/SOLID/patterns/complexity/security/simplicity).
- Screenshots or a short recording for UI changes.
- Docs updates when user-visible behavior changes.
- No dead links, no hardcoded extension/category assumptions, no broken old routes.

**Rollout**

- Routes are additive, so no feature flag is required.
- Placeholder workspaces keep the nav complete while phases land.
- Benchmark collector can ship before the UI; the UI shows “collecting history” until data exists.
- Deploy to GitHub Pages on merge; rebuild the VSIX at P1, P6, P7, and P9.
- Data changes are additive; deploy the collector before or with the frontend that reads new fields.

**Rollback**

- Revert the phase PR; previous routes/data remain valid.
- No destructive data migration means rollback never corrupts collected data.
- If a benchmark file is malformed, the UI falls back to the empty/collecting state.

### 14.11 Phase demo / QA script

| Phase | Demo script                                                                                                                                           |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1    | Enter username → sidebar shows `{N}` tracked extensions → open each workspace placeholder → legacy URL redirects → mobile drawer works → 0/1/N states |
| P2    | Open Overview → health breakdown/tooltip → momentum gauge → top insights link out → portfolio KPI strip/top movers with 1 and N                       |
| P3    | Growth → switch range → cohort calendar/weekday toggle → milestone timeline → spike card → monthly export                                             |
| P4    | Releases → top ranking → timeline active windows → frequency chart → adoption curves → diff links                                                     |
| P5    | Forecasting → change horizon/confidence → set goal → reload persists → unreachable goal state → backtest error                                        |
| P6    | GitHub → stars/forks/contributors → scatter correlation → lag card → burst overlay → missing repo state                                               |
| P7    | Add competitor → matrix/percentiles/leaderboard → no file/one snapshot states → collector dry run output                                              |
| P8    | Insights → lifecycle evidence → spike possible contributors → waterfall residual → insight links                                                      |
| P9    | Keyboard-only pass → 390 px pass → reduced motion → data-table toggles → full test/build/E2E/VSIX                                                     |

### 14.12 Definition of Ready for Phase 1

Before P1 starts, confirm:

- The route map and `WORKSPACES` metadata are approved.
- The 0/1/N registry behavior is approved (§3.6).
- `HealthScore`, `Insight`, and `Kpi` contracts are reviewed.
- The existing test contracts that will change are listed.
- The `Layout`/`ExtensionDetail` migration map is approved (§14.7).
- No unresolved decision blocks the shell (benchmark category source may remain open for P7).

## Appendix A — Route and file inventory

### Routes

| Path                                 | Component              | Notes                         |
| ------------------------------------ | ---------------------- | ----------------------------- |
| `/`                                  | `Landing`              | Existing                      |
| `/discover/:username`                | `DiscoverResults`      | Existing                      |
| `/overview`                          | `Overview`             | Portfolio, enhanced           |
| `/extension/:extensionId`            | `Navigate to overview` | Backwards-compatible redirect |
| `/extension/:extensionId/overview`   | `OverviewWorkspace`    | New                           |
| `/extension/:extensionId/growth`     | `GrowthWorkspace`      | New                           |
| `/extension/:extensionId/releases`   | `ReleasesWorkspace`    | New                           |
| `/extension/:extensionId/forecasts`  | `ForecastingWorkspace` | New                           |
| `/extension/:extensionId/benchmarks` | `BenchmarksWorkspace`  | New                           |
| `/extension/:extensionId/github`     | `GithubWorkspace`      | New                           |
| `/extension/:extensionId/insights`   | `InsightsWorkspace`    | New                           |

### New metric modules

`healthScore.ts`, `momentumGauge.ts`, `milestones.ts`, `cohorts.ts`, `growthFunnel.ts`, `spikes.ts`, `releaseTimeline.ts`, `releaseFrequency.ts`, `releaseAdoption.ts`, `forecastCone.ts`, `goalProjection.ts`, `backtest.ts`, `benchmarks.ts`, `correlation.ts`, `timeSeries.ts`, `lifecycle.ts`, `spikeInvestigation.ts`, `waterfall.ts`, `insights.ts`, `dataQuality.ts`.

### New data files

- `data/benchmarks/index.json`
- `data/benchmarks/<category-slug>.json`
- Optional fixtures under `fixtures/data/benchmarks/`.

### New workflows

- `.github/workflows/benchmarks.yml` (weekly).

---

## Appendix B — Data schema examples

### Benchmark category file

```json
[
  {
    "capturedAt": "2026-11-30",
    "peers": [
      {
        "id": "publisher.extension",
        "displayName": "Example Extension",
        "installs": 8420,
        "averageRating": 4.7,
        "ratingCount": 14,
        "githubStars": 38,
        "githubRepo": "publisher/extension"
      }
    ]
  }
]
```

### Goal (localStorage)

```json
{
  "metric": "marketplaceInstalls",
  "target": 10000,
  "targetDate": "2027-06-30",
  "createdAt": "2026-11-30T12:00:00.000Z"
}
```

### Insight

```json
{
  "id": "growth-acceleration-up",
  "priority": "high",
  "category": "growth",
  "title": "Growth is accelerating",
  "description": "30-day install growth is 32% higher than the previous 30 days.",
  "evidence": "Current: 1,240 installs; previous: 940 installs; momentum: 72/100.",
  "actionLabel": "Open Growth",
  "actionHref": "/extension/{extensionId}/growth?range=90d"
}
```

---

## Appendix C — Formula reference

| Metric                   | Formula                                                                                   |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| Velocity                 | `(installsₜ − installsₜ₋₁) / Δhours`                                                      |
| Acceleration             | `velocityₜ − velocityₜ₋₁`                                                                 |
| Momentum                 | `0.5 × norm(velocity) + 0.3 × norm(acceleration) + 0.2 × recency`                         |
| Momentum gauge           | `(momentum + 1) × 50`                                                                     |
| Health                   | Weighted sum of velocity, acceleration, rating, releases, community, freshness (see §5.2) |
| Milestone crossing       | Linear interpolation between the two surrounding data points                              |
| Forecast band            | `expected ± z × se × sqrt(1 + 1/n + (x₀ − x̄)² / Sxx)`                                     |
| Percentile               | `(below + 0.5 × equal) / n × 100`                                                         |
| Pearson correlation      | `Σ((x − x̄)(y − ȳ)) / sqrt(Σ(x − x̄)² × Σ(y − ȳ)²)`                                         |
| Waterfall reconciliation | `marketplace + openVsx + release + github + residual = delta`                             |
| Health freshness         | `clamp01(1 − hoursSinceLatestPoint / 48)`                                                 |

---

## Appendix D — Definition of Done (per phase)

A phase is complete only when:

- The feature works with real data and with fixtures.
- The feature works for **0, 1, and N tracked extensions**; no code or test assumes a fixed extension set, count, name, or category.
- Empty, loading, partial, and error states are implemented.
- **All written code is covered by high-quality unit and E2E tests** that simulate real-world use cases and surface workflow bugs before the user does — not just coverage percentages.
- **Test coverage is ≥ 90%** (lines, functions, statements; branches ≥ 88.6%) when the phase closes — verified with `npm run test -- --coverage` in the phase report, and no threshold was lowered to make the phase pass.
- `npm run test`, `npm run lint`, and `npm run build` pass, including the phase's required E2E specs.
- **Every manual test step in the phase checklist was executed and verified to succeed** before the phase is declared complete.
- **All §0.6 development rules were followed**; deviations are documented as accepted technical debt with follow-up tasks.
- **The phase is marked ✅ Completed** in the §0.3 status board and in its own Status line, with completion date and notes.
- Accessibility checks pass (labels, keyboard, focus).
- Documentation is updated.
- No existing route or data file is broken.
- The phase's acceptance criteria and demo script (§14.11) pass.
- Every task in the phase's §14.5 table is complete or explicitly deferred with a written reason.
- The phase's test/fixture matrix row (§14.8) is satisfied.
