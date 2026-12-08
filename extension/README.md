<div align="center">

<img src="extension/assets/icon.png" width="88" alt="VS Code Extension Analytics icon">

# VS Code Extension Analytics

**Time-series analytics for VS Code Marketplace and Open VSX publishers — self-hosted, zero-cost, no backend.**

[![Version](https://img.shields.io/badge/version-2.0.1-4f46e5?style=flat-square)](package.json)
[![CI](https://github.com/Veverke/vscode-extension-analytics/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/Veverke/vscode-extension-analytics/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT%20%2B%20Commons%20Clause-0f766e?style=flat-square)](LICENSE)
[![Live demo](https://img.shields.io/badge/live%20dashboard-demo%20instance-ea580c?style=flat-square)](https://veverke.github.io/vscode-extension-analytics)

[**Open the live demo dashboard**](https://veverke.github.io/vscode-extension-analytics) · [User guide](docs/user-guide.md) · [Architecture](docs/architecture.md) · [What's new in 2.0](docs/release-notes-2.0.0.md) · [Report an issue](https://github.com/Veverke/vscode-extension-analytics/issues)

<img src="docs/images/portfolio.png" alt="Portfolio view: tracked extensions with installs, health, 30-day growth, velocity, momentum and install sparklines" width="100%">

</div>

> ### ⚠️ The hosted dashboard is a demo instance — it shows _my_ extensions, not yours
>
> Everything behind that link runs against **my GitHub account (`Veverke`) and the extensions I publish**. The install counts, ratings, release history and GitHub signals you see there are **my** tracked extensions, collected by this repository's own scheduled Actions.
>
> So treat it as a **working demo of the product**: it shows what the dashboard, the seven workspaces and the collector framework look like when they are full of real, continuously collected data. The screenshots further down show that same UI with the repository's fixture data, so they stay reproducible.
>
> To get the same thing on **your** extensions you have two options:
>
> |                                                            | What you get                                                                                                                                                      | Start here                                                                         |
> | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
> | **Option 1 — track your extension on the hosted instance** | Your extension joins that instance's registry and starts collecting every 6 hours. Your dashboards appear next to mine; you scope them with your GitHub username. | [Submit a tracking request](#option-1-track-your-extension-on-the-hosted-instance) |
> | **Option 2 — run your own instance**                       | Your own copy of everything: your Actions collect your extensions into your `data/`, your Pages site serves your dashboards, and nothing is shared with the demo. | [Self-hosting](#option-2-run-your-own-instance)                                    |

---

## Why this exists

The VS Marketplace and Open VSX answer one question — _how many installs do I have right now?_ Neither gives you history, and neither tells you whether a release, a blog post or a Hacker News thread actually moved the number.

This project records that history for you and turns it into dashboards:

- **A GitHub Action samples both registries every 6 hours** (plus GitHub stars, forks and non-owner contributions) and commits the samples as plain JSON.
- **A static React app** reads those files, computes velocity, acceleration, momentum, health, forecasts, category percentiles and correlations in the browser, and renders them as seven question-driven workspaces.
- **Nothing to host.** Actions collects, the repository stores, GitHub Pages serves, your browser computes. No database, no server, no per-seat cost.

The same dashboard also runs **inside VS Code** as a webview.

---

## Screenshots

Every screenshot below was captured from the running app, using this repository's fixture data set as a stand-in for the **demo instance that tracks my own GitHub account (`Veverke`)**. They demonstrate **how the app is used**: the same shell, workspaces, badges and charts appear for your extensions once yours are tracked (or once you run your own instance) — only the extension names and the numbers change. The figures are sample data, not live production numbers; see [Regenerating the screenshots](#regenerating-the-screenshots) for how they are produced.

<table>
<tr>
<td width="50%"><strong>Landing</strong><br/>Enter a GitHub username — it is stored locally and never sent anywhere.</td>
<td width="50%"><strong>Discovery</strong><br/>Every public repo is scanned for <code>engines.vscode</code>; tracked extensions are marked, untracked ones get a one-click request.</td>
</tr>
<tr>
<td><img src="docs/images/landing.png" alt="Landing screen with GitHub username input"></td>
<td><img src="docs/images/discovery.png" alt="Discovery results: two tracked extensions and one untracked extension with a Track on GitHub button"></td>
</tr>
</table>

### Workspace gallery

<table>
<tr>
<td width="50%"><strong>Overview</strong><br/><em>How is my extension doing today?</em></td>
<td width="50%"><strong>Growth</strong><br/><em>How fast am I growing?</em></td>
</tr>
<tr>
<td><img src="docs/images/workspace-overview.png" alt="Overview workspace: health score ring, momentum gauge, milestone progress and KPI strip"></td>
<td><img src="docs/images/workspace-growth.png" alt="Growth workspace: installs per day, 30-day growth, acceleration and the install chart"></td>
</tr>
<tr>
<td><strong>Releases</strong><br/><em>Which releases created growth?</em></td>
<td><strong>Forecasting</strong><br/><em>Where am I headed?</em></td>
</tr>
<tr>
<td><img src="docs/images/workspace-releases.png" alt="Releases workspace: impact ranking per version with a gained-installs bar chart"></td>
<td><img src="docs/images/workspace-forecasts.png" alt="Forecasting workspace: 12-month install forecast cone with confidence level selector"></td>
</tr>
<tr>
<td><strong>Benchmarks</strong><br/><em>How do I compare to others?</em></td>
<td><strong>GitHub</strong><br/><em>Is community activity generating installs?</em></td>
</tr>
<tr>
<td><img src="docs/images/workspace-benchmarks.png" alt="Benchmarks workspace: category percentiles and a positioning matrix against peers"></td>
<td><img src="docs/images/workspace-github.png" alt="GitHub workspace: stars, forks and contribution signals with a combined chart"></td>
</tr>
<tr>
<td><strong>Insights</strong><br/><em>Explain the data for me.</em></td>
<td><em>Screenshots are generated from the fixture data set, not from live numbers — see <a href="#regenerating-the-screenshots">Regenerating the screenshots</a>.</em></td>
</tr>
<tr>
<td><img src="docs/images/workspace-insights.png" alt="Insights workspace: lifecycle stage with evidence, ranked findings and data quality"></td>
<td></td>
</tr>
</table>

---

## What you get

### Collection

| Capability               | Detail                                                                                                                            |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| **Both registries**      | VS Marketplace (installs, updates, average rating, rating count, trending) and Open VSX (downloads, rating) in one sample.        |
| **GitHub signals**       | Stars, forks, contributor count, and non-owner contributions split into commits, issues, pull requests and reviews.               |
| **Contributor snapshot** | One row per outside contributor — per-kind counts, share bar, and a country inferred from the public profile's own location text. |
| **Release timeline**     | Every version with the install and download counts captured the first time the collector sees it.                                 |
| **Monthly rollups**      | Per-month end-of-month totals, installs gained, average rating and sample count.                                                  |
| **Category benchmarks**  | Weekly snapshots of the top 25 peers of each tracked category, plus the target row.                                               |
| **Monotonic installs**   | A stale Marketplace response can never record a drop: the collector clamps to the last known maximum.                             |
| **Append-only JSON**     | Plain files in `data/`, committed by the Actions bot — `git log` is your audit trail.                                             |

### Dashboard

| Capability                             | Detail                                                                                                                                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Portfolio**                          | KPI strip (tracked, total installs, total downloads, aggregate momentum, health distribution, fastest grower), sortable table with sparklines and badges, and a Top movers card.        |
| **Seven workspaces**                   | Overview, Growth, Releases, Forecasting, Benchmarks, GitHub, Insights — one question each, with L1/L2/L3 depth (see below).                                                             |
| **Range that follows you**             | `7D / 30D / 90D / 180D / All` is kept in `?range=` and survives workspace switches. Windows are measured from the latest collected sample, so a paused collector never empties a chart. |
| **Data table for every chart**         | Each visualisation exposes a “View data table” disclosure with the plotted numbers.                                                                                                     |
| **Event annotations**                  | Anything you add to `data/events.json` (blog post, launch, conference talk) appears as a labelled marker on every time chart.                                                           |
| **Goals**                              | Store install targets in `localStorage` and see the milestone progress and goal ETA.                                                                                                    |
| **Competitor comparison**              | Look up any extension ID live against the Marketplace and GitHub and compare it side by side.                                                                                           |
| **Exports**                            | Monthly statistics and workspace tables download as CSV or JSON.                                                                                                                        |
| **Multi-extension & single-extension** | A registry of N extensions shows the portfolio; a registry of 1 goes straight to that extension's workspace.                                                                            |

### Platform

| Capability                | Detail                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Static & backend-free** | Hash routing, `fetch()` of relative JSON, all maths client-side. Deploys to GitHub Pages from `master`.                  |
| **Lazy workspaces**       | Each workspace is its own chunk behind an error boundary — a failing workspace never blanks the shell.                   |
| **Responsive**            | Verified at 1440 / 1024 / 768 / 390 px; the mobile drawer closes with <kbd>Esc</kbd>.                                    |
| **Accessible**            | Skip link, `aria-sort` sorting, focus-visible rings, colour never the only signal, and `prefers-reduced-motion` support. |
| **Runs inside VS Code**   | The same bundle ships as a webview view in the Activity Bar.                                                             |

---

## The seven workspaces

Every extension opens a shared shell — header with Marketplace / Open VSX / GitHub links, extension switcher, workspace nav and the range picker — and then one workspace at a time.

| Workspace          | The question                               | What is inside                                                                                                                                                                                                                                                                                             |
| ------------------ | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🏠 **Overview**    | How is my extension doing today?           | Health score with a written explanation, momentum gauge, milestone progress, KPI strip, install and rating trends, top insights, and the full metric list in a collapsible section.                                                                                                                        |
| 📈 **Growth**      | How fast am I growing?                     | Installs per day, 30-day growth, acceleration and momentum KPIs; install history with release and event markers; cohort heatmap; growth funnel; milestone velocity; install spikes; velocity chart; monthly detail with CSV/JSON export.                                                                   |
| 🚀 **Releases**    | Which releases created growth?             | Release KPIs, impact ranking (top three highlighted), release timeline, release frequency, adoption curves, and a per-release drill-down table.                                                                                                                                                            |
| 🔮 **Forecasting** | Where am I headed?                         | Forecast cone with 50 / 80 / 95 % bands, model comparison (linear vs exponential vs polynomial), goal projection, and a 30-day backtest of the chosen model.                                                                                                                                               |
| 🏁 **Benchmarks**  | How do I compare to others?                | Install / growth / rating / star percentiles, positioning matrix, category percentiles, growth leaderboard, sortable peer table, and a live competitor comparison.                                                                                                                                         |
| 🐙 **GitHub**      | Is community activity generating installs? | Stars, forks and contributions chart; stars-vs-installs scatter; weekly correlation with a star-lead sweep (always shown with its sample size and a “correlation ≠ causation” caveat); contribution burst; contribution breakdown; repository health; and two per-person distributions — active **contributors** (commits, issues, PRs, reviews) and passive **supporters** (stars, forks), each split by person, by type, and by country. |
| 💡 **Insights**    | Explain the data for me.                   | Lifecycle stage with the evidence behind it, ranked findings, growth-quality verdict, acceleration waterfall, install-spike investigation, data-quality report, and a filterable insight feed.                                                                                                             |

Every workspace is ordered **L1 → L3**: the answer without scrolling, then the evidence and charts, then collapsible methodology, full tables and exports. Rule-based only — no AI provider, no network call.

---

## Two ways to use it

### Option 1: track your extension on the hosted instance

**No setup, no fork.** The demo instance at **[veverke.github.io/vscode-extension-analytics](https://veverke.github.io/vscode-extension-analytics)** collects for **every extension in its registry** — not only mine. Submit a tracking request and your extension is added to it, starts collecting on the same 6-hourly schedule, and gets its own workspaces immediately.

1. **Open the dashboard** and enter your GitHub username. It is stored in `localStorage` only — nothing is sent to a server.
2. **Discovery runs automatically.** Every public repository of that user is fetched and its `package.json` (or `extension/package.json` in a monorepo) is checked for an `engines.vscode` field.
3. **Click “Track on GitHub”** on a discovered extension. This opens a pre-filled issue in **this** repository with the `tracking-request` label. (Not using discovery? Open an issue with the _Add extension_ template and type the extension ID, `publisher.name`.)
4. **The issue is processed within seconds** by the _Process Tracking Requests_ workflow: the extension ID is validated against the Marketplace and Open VSX, the registry is updated and committed, a ✅ comment is posted, and the issue is closed. If validation fails, the issue is reopened with a ⚠️ comment explaining why.
5. **Your analytics appear after the next collection run** (at most 6 hours later) — your installs, ratings, releases, GitHub signals, benchmarks and the seven workspaces, on your data. You can also trigger _Collect Extension Stats_ manually from the Actions tab.

Returning users are scoped to the extensions they requested; the **“Show all tracked extensions”** toggle reveals the whole registry — mine included.

> **What this option is, precisely:** a shared public demo instance maintained by this repository. You get dashboards on your own extension data, and your rows live in the same registry as mine. You do not get your own data files, your own schedule or your own URL. If that matters to you, take Option 2.

### Option 2: run your own instance

Fork this repository and everything becomes yours: **your** GitHub Actions collect **your** extensions into **your** `data/` directory, **your** Pages site serves the dashboards, and the registry contains only what you put in it. Nothing is shared with the demo.

The whole setup is a fork, a Pages toggle and a registry entry — step by step in [Self-hosting](#self-hosting).

---

## The VS Code extension

The dashboard is also packaged as a VS Code extension, so the same views live in your editor.

> **Which data does the extension show?** The published extension reads the **demo instance's data set** (this repository's `master` branch, i.e. my registry) — its `data/` source is hard-coded to `raw.githubusercontent.com/Veverke/vscode-extension-analytics/master/data/`, with the copy bundled in the VSIX as an offline fallback. If you want the extension to show **your** extensions, run your own instance (Option 2) and change `GITHUB_RAW_BASE` in [`src/utils/dataLoader.ts`](src/utils/dataLoader.ts) to your fork before building the VSIX.

**Install**

- From the Marketplace: search for **VS Code Extension Analytics** (`Veverke.vscode-extension-analytics`).
- Or build and install the VSIX yourself:

  ```bash
  npm install
  npm run vsix        # → extension/vscode-extension-analytics-<version>.vsix
  ```

  Then in VS Code: Extensions view → `...` → **Install from VSIX…**

**Use**

| Entry point                                               | What it does                        |
| --------------------------------------------------------- | ----------------------------------- |
| Activity Bar → **Extension Analytics** → **Dashboard**    | The dashboard as a webview view.    |
| `Extension Analytics: Open Extension Analytics Dashboard` | Focuses / opens the dashboard view. |
| `Extension Analytics: Refresh Analytics Data`             | Reloads the data in the webview.    |

The webview fetches `data/` from the configured repository first (so it always shows the latest collection) and falls back to the copy bundled in the VSIX when the network is unavailable. Marketplace and GitHub requests go through the extension host, which is not subject to browser CORS rules.

Requires VS Code `1.125.0` or newer.

---

## Self-hosting

Run your own collector and dashboard — still zero cost, still no backend. This is the path that removes the demo instance from the picture entirely: your repo, your Actions, your `data/`, your Pages URL, your registry. Only your extensions appear, and the schedule is yours to change.

### 1. Fork and clone

```bash
git clone https://github.com/<you>/vscode-extension-analytics.git
cd vscode-extension-analytics
npm install
```

### 2. Turn on GitHub Pages

Repository **Settings → Pages → Source: GitHub Actions**. The _Deploy to GitHub Pages_ workflow builds and publishes `dist/` on every push to `master` and after every successful collection run.

### 3. Choose what to track

Either add entries to `data/extensions.json` by hand:

```json
[
  {
    "id": "your-publisher.your-extension",
    "namespace": "your-publisher",
    "name": "your-extension",
    "displayName": "Your Extension",
    "githubRepo": "you/your-repo",
    "trackedSince": "2026-12-01T00:00:00Z",
    "requestedBy": "you"
  }
]
```

…or open a tracking request issue and let the workflow do it.

### 4. Let the workflows run

| Workflow                        | Schedule / trigger                       | Purpose                                                                                                       |
| ------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `collect.yml`                   | Every 6 hours (`0 */6 * * *`)            | Samples Marketplace, Open VSX, GitHub, releases, monthly rollups and contributors; commits `data/`.           |
| `benchmarks.yml`                | Mondays 06:00 UTC                        | Snapshots the top 25 peers of each tracked category and rebuilds `data/benchmarks/index.json`.                |
| `process-tracking-requests.yml` | Issue opened / reopened                  | Validates a tracking request and updates the registry.                                                        |
| `deploy.yml`                    | Push to `master`, after a collection run | Builds and publishes the dashboard to Pages.                                                                  |
| `ci.yml`                        | Pull request, push to `master`           | Lint, type-check, unit tests with coverage, Playwright E2E.                                                   |
| `release.yml`                   | Semver tag (`v2.0.1`)                    | Validates, builds the site and the VSIX, creates a GitHub Release, publishes to the Marketplace and Open VSX. |

Collection uses the built-in `GITHUB_TOKEN`; no secret is required to get started. `VSCE_TOKEN` and `OVSX_TOKEN` are only needed if you publish the extension release, and `CODECOV_TOKEN` is optional.

### 5. Deploy

```bash
git add data/extensions.json
git commit -m "track my extensions"
git push origin master     # triggers the Pages deploy
```

Add `./data/` files as they accumulate — they are plain JSON, so review, diff and revert them like code.

---

## Data model

Everything is plain JSON under `data/`, one directory per extension:

```
data/
├── extensions.json                    # registry: what to track (+ categories)
├── events.json                        # manual annotations (blog posts, launches…)
├── benchmarks/
│   ├── index.json                     # categories, population, snapshot counts
│   └── <slug>.json                    # weekly peer snapshots per category
└── <namespace>/<name>/
    ├── data.json                      # time series, one record per collection
    ├── releases.json                  # version timeline
    ├── monthly.json                   # per-month rollups
    └── contributors.json              # current per-person contributor snapshot
```

### Time series — `data/<namespace>/<name>/data.json`

```json
[
  {
    "ts": "2026-08-30T00:00:00.000Z",
    "marketplace": {
      "installs": 12380,
      "updates": 0,
      "averageRating": 4.6,
      "ratingCount": 12,
      "trendingWeekly": 0,
      "trendingMonthly": 0
    },
    "openVsx": { "downloads": 7810, "averageRating": null, "ratingCount": 0 },
    "github": {
      "stars": 273,
      "forks": 27,
      "contributions": 386,
      "contributors": 6,
      "contributionsBreakdown": {
        "commits": 380,
        "issues": 3,
        "prs": 2,
        "reviews": 1
      }
    }
  }
]
```

`contributions` counts only non-owner activity; `contributors`, `contributionsBreakdown` and `github` itself are optional so older samples stay valid. A sample is appended, never rewritten.

### Releases — `releases.json`

```json
[
  {
    "version": "1.2.0",
    "publishedAt": "2026-05-24T14:00:00.000Z",
    "installsAtRelease": 980,
    "downloadsAtRelease": 260
  }
]
```

`installsAtRelease` / `downloadsAtRelease` are stamped the first time the collector detects the version.

### Monthly rollups — `monthly.json`

```json
[
  {
    "yearMonth": "2026-08",
    "installsEndOfMonth": 12380,
    "installsGained": 3120,
    "avgRating": 4.6,
    "ratingCountEndOfMonth": 12,
    "openVsxDownloadsEndOfMonth": 7810,
    "dataPointsInMonth": 30,
    "starsEndOfMonth": 273,
    "forksEndOfMonth": 27,
    "contributionsEndOfMonth": 386
  }
]
```

### Contributors — `contributors.json`

Rewritten on every collector run; the owner is excluded, bots are flagged, and `country` is a best-effort inference from the profile's free-text location (unrecognised locations render as “Unknown”, never as a guess).

Besides activity (`commits`, `issues`, `prs`, `reviews`, summed into `contributions`), each row carries the account's support for the repository — `stars` (0 or 1, GitHub lets an account star once) and `forks` (every copy the account made) — read from the stargazer and fork lists. An account that only starred or forked keeps a row with zero contributions, and both fields are omitted rather than written as `0`.

The dashboard keeps the two apart: **contributors** (active engagement) and **supporters** (passive signals) are separate panels with separate totals and shares, because one click must never weigh as much as a commit.

```json
{
  "generatedAt": "2026-08-30T00:00:00.000Z",
  "repo": "Veverke/chatwizard",
  "contributors": [
    {
      "login": "mikemikimike",
      "name": "Mike Mike",
      "avatarUrl": "https://avatars.githubusercontent.com/u/1000001?v=4",
      "htmlUrl": "https://github.com/mikemikimike",
      "location": "Berlin, Germany",
      "country": "Germany",
      "countryCode": "DE",
      "commits": 3,
      "issues": 0,
      "prs": 4,
      "reviews": 1,
      "stars": 1,
      "forks": 0,
      "contributions": 8
    }
  ]
}
```

### Registry and events

```json
// data/extensions.json
[{ "id": "Veverke.chatwizard", "namespace": "Veverke", "name": "chatwizard",
   "displayName": "Chat Wizard", "githubRepo": "Veverke/chatwizard",
   "trackedSince": "2026-05-20T12:00:00Z", "requestedBy": "Veverke",
   "categories": ["AI", "Chat"], "primaryCategory": "AI" }]

// data/events.json
[{ "ts": "2026-05-22T10:00:00Z", "label": "Blog post on Dev.to",
   "type": "blog", "url": "https://dev.to/veverke/chatwizard-deep-dive" }]
```

### Benchmarks — `data/benchmarks/index.json` + `<slug>.json`

The index lists every captured category with its population size, peer count and snapshot count. Category files hold the weekly peer snapshots; growth and ranking need **two** snapshots, so a fresh deployment shows the “Benchmark data is being collected” state first.

---

## How the numbers are computed

All of it is pure TypeScript in `src/metrics/` — one file per measure, thresholds in a frozen config, no React or DOM imports. The full formulas live in the [user guide appendix](docs/user-guide.md#appendix-metric-formulas-reference); the short version:

| Measure           | Idea                                                                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Velocity**      | Δinstalls ÷ Δtime over the selected window, expressed per day.                                                                                                   |
| **Acceleration**  | Change in velocity — recent window versus the window before it.                                                                                                  |
| **Momentum**      | Weighted composite of normalised velocity, acceleration and recency, scored 0–100.                                                                               |
| **Health**        | 0–100, a weighted composite of velocity, acceleration, rating quality, release cadence, community and data freshness, with a written explanation of the drivers. |
| **Peaks**         | Local maxima in the velocity signal, then investigated individually in the Insights workspace.                                                                   |
| **Forecast cone** | Linear / exponential / polynomial fits with 50 / 80 / 95 % prediction bands, an R² confidence label, a goal ETA and a 30-day backtest.                           |
| **Percentiles**   | The target's position among the category snapshot (installs, growth, rating, stars) with the sample size always shown.                                           |
| **Correlation**   | Weekly stars-vs-installs correlation with a star-lead sweep (0–8 weeks) plus the sample size and a causality caveat.                                             |
| **Lifecycle**     | Discovery → Growth → Expansion → Maturity → Decline, each with the evidence that supports it.                                                                    |
| **Waterfall**     | Per-channel decomposition of the install delta (Marketplace, Open VSX, releases, stars, residual).                                                               |
| **Data quality**  | Sample density, gaps, staleness and coverage, scored 0–100.                                                                                                      |

---

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│  COLLECTOR — GitHub Actions, every 6 hours                   │
│  Node/TypeScript → Marketplace + Open VSX + GitHub APIs      │
│  → appends to data/**/*.json → commits back to master        │
└───────────────────────────┬──────────────────────────────────┘
                            │ push (or workflow_run) triggers deploy
┌───────────────────────────▼──────────────────────────────────┐
│  STORAGE — the repository itself, data/ on master            │
│  Append-only JSON: one directory per extension               │
│  data/Veverke/chatwizard/{data,releases,monthly,contributors}│
│  + data/extensions.json, data/events.json, data/benchmarks/* │
└───────────────────────────┬──────────────────────────────────┘
                            │ fetch() from the browser
┌───────────────────────────▼──────────────────────────────────┐
│  FRONTEND — static React/Vite app on GitHub Pages            │
│  JSON → pure metrics modules → Recharts visualisations       │
│  No backend, no database, no API keys in the client          │
└──────────────────────────────────────────────────────────────┘
```

### Frontend rules that keep it fast

- **One registry fetch.** `App` loads `data/extensions.json` once and publishes it as `{ scoped, all }` through context; the sidebar, portfolio and workspace shell read from it instead of fetching again.
- **One core-data fetch per extension session.** Switching workspaces only swaps the `<Outlet>`; the time series, releases, monthly rollups and events stay in memory.
- **Lazy workspaces.** Each of the seven workspaces is a `React.lazy` chunk behind its own error boundary, so the first route loads the shell plus one workspace and a broken workspace cannot blank the app.
- **Chart budget.** Line series longer than 800 points are downsampled with Largest-Triangle-Three-Buckets — shape and spikes survive, DOM nodes do not. Tables and heatmaps are never downsampled, and no workspace renders more than three Recharts canvases at once.
- **No hidden fetching in charts.** Components receive data by props or context; all derivation happens in `useMemo` above them.

### Route map

```
#/                                   Landing (GitHub username)
#/discover/:username                Discovery results
#/overview                          Portfolio
#/extension/:id                     → redirects to /overview (keeps ?range=)
#/extension/:id/overview            Overview workspace
#/extension/:id/growth              Growth workspace
#/extension/:id/releases            Releases workspace
#/extension/:id/forecasts           Forecasting workspace
#/extension/:id/benchmarks          Benchmarks workspace
#/extension/:id/github              GitHub workspace
#/extension/:id/insights            Insights workspace
#/*                                  Not found
```

Legacy `/extension/:id` links and every query string still work — 2.0 added routes, it did not rename any data file or storage key.

---

## Development

### Prerequisites

- Node.js **20.19+** (the CI workflows run Node 20)
- npm

### Setup

```bash
npm install          # also installs the extension/ workspace (postinstall)
npm run dev          # Vite dev server on http://localhost:5173
```

The dev server reads `./data/` from this repository, so a fresh clone shows the registry and nothing else until data has been collected. To explore the full UI immediately, run `npm run screenshots` (it drives the app against `fixtures/data/`) or run the E2E suite, which stubs the same fixtures.

### Scripts

| Script                           | What it does                                                         |
| -------------------------------- | -------------------------------------------------------------------- |
| `npm run dev`                    | Vite dev server (browser mode).                                      |
| `npm run build`                  | Type-check, build the static site into `dist/`, copy `data/`.        |
| `npm run preview`                | Serve the built `dist/`.                                             |
| `npm run build:webview`          | Build the webview bundle for the VS Code extension.                  |
| `npm run build:extension`        | Build the webview + compile the extension host.                      |
| `npm run vsix`                   | Package `extension/vscode-extension-analytics-<version>.vsix`.       |
| `npm run sync:readme`            | Copy `README.md` over `extension/README.md` (what vsce embeds).      |
| `npm run check:readme`           | Fail if `extension/README.md` drifted from `README.md` (CI).         |
| `npm run lint`                   | ESLint over `src`, `collect`, `extension`, `tests`.                  |
| `npm run format`                 | Prettier write.                                                      |
| `npm run test`                   | Vitest unit + component tests.                                       |
| `npm run test -- --coverage`     | Same, with the coverage thresholds enforced.                         |
| `npm run test:e2e`               | Playwright E2E (starts the dev server itself).                       |
| `npm run screenshots`            | Regenerate the README screenshots into `docs/images/`.               |
| `npm run collect:benchmarks`     | Collect category benchmark snapshots locally.                        |
| `npm run collect:benchmarks:dry` | Same, without writing files.                                         |
| `npm run verify:marketplace`     | Probe the Marketplace API contract (installs, categories, versions). |
| `npm run release:bump -- 2.0.2`  | Bump the version in every `package*.json`.                           |

> **Marketplace README.** The VS Code Marketplace and Open VSX "Overview" tabs render the README embedded in the published `.vsix` — not this file. `vsce package` therefore runs `npm run sync:readme` (via `extension`'s `vscode:prepublish`) and regenerates `extension/README.md` from this README, and CI fails when the committed copy drifts. Edit this file only.

### Project structure

```
├── collect/                   # Collector (runs in GitHub Actions)
│   ├── index.ts               # Orchestrates one collection run
│   ├── marketplace.ts         # Marketplace extensionquery client
│   ├── openvsx.ts             # Open VSX client
│   ├── github-stats.ts        # Stars, forks, contributions, contributors
│   ├── github-contributors.ts # Per-person snapshot + country inference
│   ├── benchmarks*.ts         # Weekly category snapshots
│   ├── monthly.ts             # Monthly rollups
│   ├── discover.ts            # Repo scanning for engines.vscode
│   ├── process-tracking-request.ts  # Issue body parsing + validation
│   └── storage.ts             # JSON read/write helpers
├── data/                      # Committed time series (see Data model)
├── docs/                      # User guide, architecture, decisions, screenshots
├── extension/                 # VS Code extension (webview wrapper)
├── fixtures/data/             # Fixture data set used by tests + screenshots
├── scripts/                   # Build helpers, data tooling, screenshot capture
├── src/                       # React application
│   ├── components/            # cards, charts, layout, ui
│   ├── contexts/              # User, registry (scoped/all), workspace
│   ├── hooks/                 # Data loading and UI state
│   ├── metrics/               # Pure analytics modules (one per measure)
│   ├── routes/                # Router table, portfolio, workspace routes
│   │   └── workspaces/        # The seven workspaces + their KPI builders
│   ├── styles/                # Design tokens, layout, charts, a11y
│   ├── types/                 # Shared TypeScript types
│   └── utils/                 # dataLoader, range/downsampling, chart tables, APIs
└── tests/
    ├── e2e/                   # Playwright specs
    └── unit/                  # Vitest specs
```

### Regenerating the screenshots

```bash
npm run screenshots
```

`scripts/capture-screenshots.mjs` boots the Vite dev server, intercepts every network call with the `fixtures/data/` set — registry, time series, releases, monthly rollups, contributors, benchmark snapshots, the GitHub API and the extension icons — and writes ten 1440×900 PNGs to `docs/images/`. Fixtures are used on purpose: captures must be reproducible, and the repository stores the collected registry rather than a long history.

---

## Testing

```bash
npm run lint
npm run test -- --coverage     # thresholds: 90 % lines/functions/statements, 88.6 % branches
npm run test:e2e               # Playwright, Chromium only
npm run build                  # type-check + production build
```

| Layer      | Tool                     | Scope                                                                                                                                      |
| ---------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Metrics    | Vitest                   | Pure functions: boundaries, degenerate input, determinism, frozen thresholds.                                                              |
| Hooks      | Vitest + Testing Library | Loading / error / empty states, cancellation, memo dependencies.                                                                           |
| Components | Vitest + Testing Library | Accessible names, keyboard operation, data tables, empty states.                                                                           |
| Workspaces | Vitest + Testing Library | L1/L2/L3 content, KPI strips, exports, `?range=` preservation.                                                                             |
| E2E        | Playwright               | Shell, portfolio, all seven workspaces, 0/1/N registries, discovery and issue flow, keyboard accessibility, reduced motion, mobile drawer. |

CI runs lint + both type-checks, the unit suite with coverage (uploaded to Codecov), and E2E against the production build.

---

## Troubleshooting

| Symptom                                                  | What to check                                                                                                                                              |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| “No extensions found”                                    | The extension is published to the Marketplace or Open VSX, `data/extensions.json` contains it, and discovery sees `engines.vscode` in your `package.json`. |
| Nothing on the dashboard after tracking                  | The registry commit must land before a collection run. Check the _Collect Extension Stats_ log and whether `data/<namespace>/<name>/data.json` exists.     |
| “GitHub API rate limit reached”                          | Unauthenticated requests are limited to 60/hour. Set `GITHUB_TOKEN` locally or wait for the reset.                                                         |
| Benchmarks say “data is being collected”                 | The weekly job has not produced two snapshots for that category yet — trigger _Collect Benchmark Snapshots_ and wait for the next week.                    |
| Forecasting says “low confidence” / “not enough history” | The selected range needs enough samples for a fit; widen the range or wait for more collection runs.                                                       |
| A workspace shows “could not be displayed”               | That workspace threw. The shell and the other workspaces keep working; use “Try again” or reload — the failure is isolated by its error boundary.          |
| Charts empty but tables populated                        | The series has no points in the selected range. Windows are measured from the latest sample, so check the range picker first.                              |

More detail — every workspace walkthrough plus the formula appendix — is in the [user guide](docs/user-guide.md).

---

## Documentation

| Document                                                                | Contents                                                                                             |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [User guide](docs/user-guide.md)                                        | Dashboard walkthrough, workspaces, metric explanations, exports, accessibility, troubleshooting.     |
| [Architecture](docs/architecture.md)                                    | Data flow, route map, module layout, performance and accessibility contracts, test strategy.         |
| [Release notes 2.0.0](docs/release-notes-2.0.0.md)                      | What changed in the workspace redesign, rollout checklist and known limitations.                     |
| [Phase 0 decision record](docs/decisions/p0-discovery-and-decisions.md) | Verified Marketplace contract, benchmark category decision, frozen routes, view models and formulas. |
| [Workspace layout v2 plan](docs/new-layout-work-plan.md)                | The phased plan behind the sidebar + workspace redesign.                                             |

---

## License

MIT License with the [Commons Clause](LICENSE) — you may use, modify and self-host the software, including commercially, but you may not sell it.

Copyright (c) 2026 Avraham Y. Kahana.
