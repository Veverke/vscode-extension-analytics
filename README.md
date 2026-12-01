# VS Code Extension Analytics

Analytics dashboard for tracking VS Code extension metrics over time.

**Self-hosted, zero-cost time-series analytics** for VS Code extension authors. Collects install counts, ratings, GitHub stats, and release data from both the Visual Studio Marketplace and Open VSX registry, computes derived signals (velocity, acceleration, projections, peaks, momentum), and renders interactive charts — all on a pure static stack with no backend.

---

## Documentation

- **User Guide** — a comprehensive guide covering the dashboard, workspaces, charts, metrics, and troubleshooting: [docs/user-guide.md](docs/user-guide.md)
- **Architecture** — data flow, workspace routing, contexts, metrics modules, and test strategy: [docs/architecture.md](docs/architecture.md)
- **Release notes 2.0.0** — what changed in the workspace redesign and how to roll it out: [docs/release-notes-2.0.0.md](docs/release-notes-2.0.0.md)
- **Workspace layout v2 plan** — phased plan for the sidebar + analytics-workspaces redesign: [docs/new-layout-work-plan.md](docs/new-layout-work-plan.md)
- **Phase 0 decision record** — verified Marketplace contract, benchmark category decision, frozen routes/view models/formulas, fixture plan: [docs/decisions/p0-discovery-and-decisions.md](docs/decisions/p0-discovery-and-decisions.md)

---

## Features

| Feature | Description |
|---|---|
| **Seven analytics workspaces** | Overview, Growth, Releases, Forecasting, Benchmarks, GitHub, Insights — one question each, with L1/L2/L3 depth |
| **Multi-registry data** | Collects from both VS Marketplace and Open VSX |
| **GitHub stats** | Stars, forks, and community contributions per extension |
| **Time-series charts** | Install counts, ratings, and daily/weekly velocity over time |
| **Growth velocity** | Install growth rate (Δinstalls/Δtime) with trend analysis |
| **Acceleration** | Change in velocity — detect speeding up vs slowing down |
| **30-day projections** | Linear and exponential regression with R² confidence |
| **Peak detection** | Automatic identification of install spike events |
| **Release impact** | Installs-gained bars per release with a daily-install-average line |
| **Event annotations** | Developer-defined events (blog posts, launches) overlaid on charts |
| **Momentum score** | Weighted composite ranking (velocity + acceleration + recency) |
| **Health score** | 0–100 composite of growth, quality, community, and data freshness, with a written explanation |
| **Forecast cone** | 50/80/95 % prediction bands, model comparison (linear/exponential/polynomial), goal ETA, 30-day backtest |
| **Category benchmarks** | Percentiles, positioning matrix, growth leaderboard, and a peer table from weekly category snapshots |
| **Correlation & burst** | Weekly stars-vs-installs correlation with a star-lead sweep, plus a normalized contribution burst overlay |
| **Rule-based insights** | Ranked findings with lifecycle stage, spike investigation, acceleration waterfall, and data-quality report |
| **Monthly statistics** | Per-month rollups with install gains, average rating, and export to CSV/JSON |
| **Competitor analysis** | Compare your extension's installs, rating, and GitHub stars against similar extensions |
| **Accessibility** | Skip link, keyboard sorting with `aria-sort`, data tables for every chart, focus-visible rings, reduced-motion support |
| **Lazy workspaces** | Each workspace is its own chunk with an error boundary, so a failure never blanks the shell |
| **Auto-discovery** | Automatically find all VS Code extensions in a GitHub account |
| **Track requests** | Request extension tracking via pre-filled GitHub issues |
| **Session management** | Username persistence, switch user, clear session |
| **User-scoped overview** | Filter extensions by requesting user with "show all" toggle |
| **Error & empty states** | Graceful handling of network failures, 404s, malformed data |
| **Rate limit awareness** | GitHub API rate limit display with token suggestion |
| **VS Code extension** | Embedded dashboard as a webview inside VS Code |

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│  COLLECTOR (GitHub Actions — scheduled cron)            │
│  Node.js script → Marketplace API + Open VSX API        │
│  → appends to /data/*.json → git commit & push          │
└──────────────────────────┬──────────────────────────────┘
                           │ git push triggers GH Pages build
┌──────────────────────────▼──────────────────────────────┐
│  STORAGE (GitHub repo — /data directory)                │
│  Append-only JSON time series, one file per extension   │
│  e.g. data/Veverke.chatwizard.json                      │
└──────────────────────────┬──────────────────────────────┘
                           │ fetch() from browser
┌──────────────────────────▼──────────────────────────────┐
│  FRONTEND (GitHub Pages — static React/Vite app)        │
│  Loads JSON → computes metrics → renders charts         │
│  Recharts + regression-js                               │
└─────────────────────────────────────────────────────────┘
```

### Data Schema

**Per-extension time series** (`data/<namespace>.<name>.json`):
```json
[{
  "ts": "2026-05-27T10:00:00Z",
  "marketplace": { "installs": 12345, "updates": 4567, "averageRating": 4.3, "ratingCount": 12, "trendingWeekly": 0, "trendingMonthly": 0 },
  "openVsx": { "downloads": 9876, "averageRating": 4.1, "ratingCount": 5 },
  "github": { "stars": 150, "forks": 20, "contributions": 8 }
}]
```

**Release timeline** (`data/<namespace>.<name>.releases.json`):
```json
[{
  "version": "1.2.0",
  "publishedAt": "2026-04-15T08:00:00Z",
  "installsAtRelease": 9800,
  "changelog": "Added chat history export"
}]
```

**Monthly rollups** (`data/<namespace>.<name>.monthly.json`):
```json
[{
  "yearMonth": "2026-05",
  "installsEndOfMonth": 12345,
  "installsGained": 2340,
  "avgRating": 4.3,
  "ratingCountEndOfMonth": 12,
  "openVsxDownloadsEndOfMonth": 9876,
  "dataPointsInMonth": 48,
  "starsEndOfMonth": 150,
  "forksEndOfMonth": 20,
  "contributionsEndOfMonth": 8
}]
```

**Extension registry** (`data/extensions.json`):
```json
[{
  "id": "Veverke.chatwizard",
  "namespace": "Veverke",
  "name": "chatwizard",
  "displayName": "ChatWizard",
  "githubRepo": "Veverke/chatwizard",
  "trackedSince": "2026-05-27T00:00:00Z",
  "requestedBy": "Veverke"
}]
```

---

## Using the Dashboard (Community Platform)

The dashboard is available at **[veverke.github.io/vscode-extension-analytics](https://veverke.github.io/vscode-extension-analytics)** — a centralized platform that collects analytics for any VS Code extension.

### Quick Start

1. Go to the dashboard
2. Enter your GitHub username
3. The app scans your public repos and discovers VS Code extensions you've authored
4. For each discovered extension, click **"Track on GitHub"**
5. This opens a pre-filled issue — it's **auto-processed within seconds** and the extension is added to the tracking registry
6. After the next data collection run (every 6 hours), your extension's analytics appear on the dashboard
7. You get a GitHub notification when someone requests tracking for a new extension — no manual action needed

### Returning Users

On subsequent visits, enter your username again to see only your tracked extensions. Use the "Show all tracked extensions" toggle to see every extension in the registry.

### VS Code Extension

The dashboard is also available as a VS Code extension that embeds the analytics view as a webview panel inside your editor.

**Install from VSIX** (included in the repository):
1. Open VS Code
2. Go to Extensions view → `...` → Install from VSIX...
3. Select `extension/vscode-extension-analytics-1.0.0.vsix`

**Commands:**
| Command | Description |
|---|---|
| `Extension Analytics: Open Extension Analytics Dashboard` | Opens the analytics view in the sidebar |
| `Extension Analytics: Refresh Analytics Data` | Refreshes the analytics data |

---

## Getting Started (Self-Hosting)

If you prefer to run your own instance (data collection on your GitHub Actions, dashboard on your GitHub Pages):

### Prerequisites

- A GitHub account
- VS Code extensions published to Marketplace and/or Open VSX

### Setup

1. **Fork this repository** and clone it locally.
2. **Enable GitHub Pages** in repo Settings → Pages → Source: GitHub Actions.
3. **Set up the collector** by configuring the GitHub Action in `.github/workflows/collect.yml`:
   - Optional: Add `GITHUB_TOKEN` as a repo secret for higher GitHub API rate limits.
4. **Build and deploy:**
   ```bash
   npm install
   npm run build          # builds frontend
   git push origin master # triggers GitHub Pages deploy
   ```
5. **Add extensions to track** in `data/extensions.json`, or use the auto-discovery feature from the frontend.

---

## Using the Frontend

### 1. Landing Page

Enter your GitHub username to begin. The username is stored in `localStorage` and used to scope the extension registry and auto-discovery. After entering your username, you're taken directly to the discovery page to find and track your extensions.

### 2. Auto-Discovery

After entering your username, the app scans all public repositories of the given GitHub user. Each repo's `package.json` is checked for an `engines.vscode` field — repos that match are listed as **discovered extensions**.

Discovered extensions show one of two states:
- **✅ Tracked** — already in the extension registry.
- **⬜ Not Tracked** — available to request tracking.

### 3. Request Tracking (GitHub Issue)

To request tracking for a new extension, click **"Track on GitHub"** on any untracked extension — or open an issue manually using the **Request Extension Tracking** template. This opens a GitHub issue with a `[Tracking Request]` title and the `tracking-request` label (applied automatically by the template's frontmatter).

| Issue Field | Required | Description |
|---|---|---|
| **Extension ID** | ✅ | The unique extension identifier in `publisher.name` format (e.g., `Veverke.chatwizard`) |
| **GitHub Repository** | Optional | URL of the extension's source repository |
| **Notes** | Optional | Additional context about the extension |

#### Processing Workflow

1. The issue is opened with the `tracking-request` label (applied by the template's frontmatter).
2. The **Process Tracking Requests** GitHub Action triggers automatically on issue open/reopen — it identifies tracking requests by label **or** title pattern (`Add extension:` / `[Tracking Request]`).
3. The action parses the issue body and validates the extension ID against the Marketplace/Open VSX registries.
4. On success, the extension is added to `data/extensions.json` and the change is committed to the repository.
5. A completion comment is posted — ✅ added, or ℹ️ skipped if the extension is already tracked.
6. The issue is automatically closed.
7. Analytics appear on the dashboard after the next data collection run (every 6 hours).
8. If processing fails, the issue is reopened with a ⚠️ comment explaining the error so it can be fixed and retried.

You'll get a GitHub notification whenever a tracking request is submitted or processed.

### 4. Overview Dashboard

View all tracked extensions in a sortable table with:
- Sparkline charts showing install trends.
- Velocity badges (green/red indicators).
- Momentum scores for ranking.
- User-scoped filtering: see only extensions you requested, or all extensions.

### 5. Extension Workspaces

Every extension opens a shared shell (header, extension switcher, workspace
navigation, range picker) with **seven workspaces**, each answering one
question:

| Workspace | Question it answers | Level 1 content |
|---|---|---|
| **Overview** | How is my extension doing today? | Health score, momentum gauge, milestone progress, KPI strip, install and rating trends, top insights |
| **Growth** | How fast am I growing? | Growth KPIs, install history, cohort heatmap, growth funnel, milestone velocity, install spikes, velocity, monthly detail with exports |
| **Releases** | Which releases created growth? | Release KPIs, impact ranking, active-window timeline, release frequency, adoption curves, version table, per-release drill-down |
| **Forecasting** | Where am I headed? | Forecast KPIs, install forecast cone with 50/80/95 % levels, model comparison, goal predictor, 30-day backtest |
| **Benchmarks** | How do I compare to others? | Category and percentile KPIs, positioning matrix, category percentiles, growth leaderboard, sortable peer table, live competitor comparison |
| **GitHub** | Is community activity generating installs? | Star/fork/contribution chart, stars-vs-installs scatter, correlation with star lead, contribution burst, contribution breakdown, repository health |
| **Insights** | Explain the data for me. | Lifecycle stage with evidence, top insights, growth-quality verdict, acceleration waterfall, spike investigation, data-quality report, filterable insight feed |

Every workspace has three levels: **L1** (answer without scrolling), **L2**
(charts and evidence), and **L3** (collapsible methodology, full tables,
exports). The `?range=` selection follows you across workspaces, and every
chart has a **“View data table”** toggle that exposes the plotted numbers as a
plain table.

Legacy `/extension/:id` links still work — they redirect to the Overview
workspace and keep the query string.

#### Accessibility and performance

- Keyboard-only operation: a **Skip to main content** link, focus-visible rings
  on every control, sortable table headers exposed through `aria-sort`, and a
  mobile drawer that closes with <kbd>Esc</kbd>.
- Charts pair their picture with a data table; colour is never the only signal.
- `prefers-reduced-motion` disables all non-essential animation.
- Every workspace is lazy-loaded, so the first route loads the shell plus one
  workspace instead of all seven chart bundles.
- The app works at 390 px wide (mobile drawer + single-column layout).

---

## Development

### Prerequisites

- Node.js ≥ 18
- npm

### Setup

```bash
git clone <your-fork>
cd vscode-extension-analytics
npm install
```

### Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start Vite dev server (browser mode) |
| `npm run build` | Type-check + Vite build + copy data files |
| `npm run test` | Run all unit tests (Vitest) |
| `npm run test:e2e` | Run Playwright E2E tests |
| `npm run lint` | ESLint across all source directories |
| `npm run format` | Format with Prettier |

### Project Structure

```
├── collect/              # Collector scripts (GitHub Actions)
│   ├── __tests__/        # Collector unit tests
│   ├── discover.ts       # Extension auto-discovery logic
│   ├── github.ts         # GitHub API helpers
│   ├── marketplace.ts    # VS Marketplace API client
│   ├── openvsx.ts        # Open VSX API client
│   ├── process-tracking-request.ts  # Issue body parsing & validation
│   └── storage.ts        # JSON file read/write helpers
├── data/                 # Time-series data (committed by collector)
├── src/                  # Frontend React application
│   ├── components/       # Reusable UI components (cards, charts, layout, ui)
│   ├── contexts/         # User, registry (scoped/all), and workspace contexts
│   ├── hooks/            # Custom React hooks
│   ├── metrics/          # Pure analytics modules (one file per measure)
│   ├── routes/           # Router table, portfolio page, and workspace routes
│   │   ├── extension/    # Shared extension workspace shell and data loading
│   │   └── workspaces/   # The seven workspaces + their KPI builders
│   ├── styles/           # CSS styles (tokens, layout, charts, a11y)
│   ├── types/            # TypeScript type definitions
│   └── utils/            # dataLoader, range/downsampling, chart tables, APIs
├── tests/                # Test suites
│   ├── e2e/              # Playwright end-to-end tests
│   ├── unit/             # Vitest unit tests
│   └── setup.ts          # Test setup (jsdom, mocks)
├── extension/            # VS Code extension (webview wrapper)
│   ├── extension.ts      # Extension activation & webview provider
│   ├── webview/          # Webview assets
│   └── out/              # Compiled extension + bundled webview (build output)
└── fixtures/data/        # Test fixture data
```

### Screenshots

This repository intentionally ships no binary screenshots: every view is a route
you can open yourself, and images go stale faster than the docs. To see the
product, run `npm run dev` and open:

| View | Route |
|---|---|
| Portfolio | `#/overview` |
| Extension workspace | `#/extension/<publisher>.<name>/overview` (then `growth`, `releases`, `forecasts`, `benchmarks`, `github`, `insights`) |

The route map in [docs/architecture.md](docs/architecture.md) lists every
workspace with the modules it renders.

---

## Testing

```bash
# Unit + component tests (Vitest — ≥90 % lines/functions/statements, ≥88.6 % branches)
npm run test
npm run test -- --coverage

# E2E tests (Playwright — starts the dev server itself)
npm run test:e2e

# Lint, type-check, build, and the VSIX
npm run lint
npm run build
npm run vsix
```

The project maintains ≥90 % coverage across all modules. Tests cover:
- **Collector:** Issue parsing, validation, dedup, registry operations, GitHub API pagination.
- **Frontend hooks:** Data fetching, loading/error/empty states, unmount cancellation.
- **Metrics:** Velocity, acceleration, momentum, peaks, projections, releases, cohorts, health, forecasts, benchmarks, correlation, lifecycle, waterfall, data quality, insights.
- **Workspaces:** every workspace renders its L1/L2/L3 content, its data tables, and its error/empty states.
- **Accessibility (E2E):** skip link, keyboard sorting (`aria-sort`), a data table for every chart, reduced motion, and the mobile drawer.
- **E2E:** shell, portfolio, all seven workspaces, issue flow, annotations, benchmarks, forecasts, insights.

---

## Troubleshooting

### "No extensions found"

- Ensure your extensions are published to the VS Marketplace.
- Run auto-discovery to scan your GitHub repositories.
- Verify that `data/extensions.json` contains your extension entries.

### "GitHub API rate limit reached"

Unauthenticated requests are limited to 60/hour. For development, create a [GitHub personal access token](https://github.com/settings/tokens) and include it as `Authorization: Bearer <token>` header.

### Collector not running

Check GitHub Actions logs in your fork. Ensure `.github/workflows/collect.yml` exists and has the required permissions.

### Data not appearing on dashboard

Verify that `data/extensions.json` contains the extension entry and that the corresponding `<id>.json` time-series file exists. The frontend loads these from the `./data/` directory relative to the deployment root.

---

## License

MIT License — see [LICENSE](LICENSE) for details.

Copyright (c) 2026 Avraham Y. Kahana. Licensed under the MIT License with Commons Clause — you may not sell the software.
