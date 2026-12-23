# User Guide â€” VS Code Extension Analytics

A comprehensive guide to using the analytics dashboard, understanding the metrics, and interpreting the charts.

---

## Table of Contents

1. [Getting Started](#1-getting-started)
2. [Landing Page & Session Management](#2-landing-page--session-management)
3. [Auto-Discovery](#3-auto-discovery)
4. [Overview Dashboard](#4-overview-dashboard)
5. [Extension Workspaces](#5-extension-workspaces)
6. [Charts & Metrics Explained](#6-charts--metrics-explained)
7. [Monthly Statistics](#7-monthly-statistics)
8. [Competitor Analysis](#8-competitor-analysis)
9. [Event Annotations](#9-event-annotations)
10. [Exporting Data](#10-exporting-data)
11. [Accessibility & Keyboard Navigation](#11-accessibility--keyboard-navigation)
12. [Troubleshooting](#12-troubleshooting)
13. [Appendix: Metric Formulas Reference](#appendix-metric-formulas-reference)

---

## 1. Getting Started

The dashboard is a static web application served via GitHub Pages. To use it:

1. Navigate to your deployed GitHub Pages URL (e.g., `https://<your-username>.github.io/vscode-extension-analytics`).
2. Enter your GitHub username on the landing page.
3. The app will load your tracked extensions and display the overview dashboard.

> **Note:** The username is stored in `localStorage` on your browser. It is never sent to any server â€” the app is fully client-side.

---

## 2. Landing Page & Session Management

### First Visit

When you first open the app, you'll see a landing page with a single input field for your GitHub username.

```
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚          ðŸ“Š                          â”‚
â”‚  VS Code Extension Analytics         â”‚
â”‚                                      â”‚
â”‚  Discover and track analytics for    â”‚
â”‚  your VS Code extensions.            â”‚
â”‚                                      â”‚
â”‚  GitHub Username                     â”‚
â”‚  â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”     â”‚
â”‚  â”‚ e.g. Veverke                â”‚     â”‚
â”‚  â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜     â”‚
â”‚                                      â”‚
â”‚  [ Discover My Extensions ]          â”‚
â”‚                                      â”‚
â”‚  Your username is stored locally     â”‚
â”‚  and is never sent to our servers.   â”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
```

### Returning Users

If you've already entered a username, the app automatically redirects you to the overview dashboard on subsequent visits.

### Session Controls

- **Switch user:** Navigate back to the landing page and enter a different username.
- **Clear session:** The username persists in `localStorage`. To clear it, use your browser's "Clear Site Data" or remove the key `vscode-ext-analytics-username` from `localStorage`.

---

## 3. Auto-Discovery

The auto-discovery feature scans all public repositories of a GitHub user to find VS Code extensions.

### How to Use

1. From the overview dashboard, click the "discover extensions" link, or navigate directly to `/discover/<username>`.
2. The app scans each repository's `package.json` for an `engines.vscode` field.
3. Results are displayed as a list of discovered extensions.

### Result States

| State | Meaning |
|---|---|
| **âœ… Tracked** | The extension is already in the registry and being tracked. |
| **â¬œ Not Tracked** | The extension was found but is not yet being tracked. |

### Requesting Tracking

For untracked extensions, click **"Track on GitHub"** â€” or open an issue manually using the **Request Extension Tracking** template. Both approaches create a GitHub issue with a `[Tracking Request]` title and the `tracking-request` label (applied automatically by the template's frontmatter).

#### Issue Fields

| Field | Required | Description |
|---|---|---|
| **Extension ID** | âœ… | The unique extension identifier in `publisher.name` format (e.g., `Veverke.chatwizard`) |
| **GitHub Repository** | Optional | URL of the extension's source repository |
| **Notes** | Optional | Additional context about the extension |

#### Issue Request Workflow

1. **Submit the request** â€” open the issue with the extension ID (and optional repository/notes). The `tracking-request` label is applied automatically by the template's frontmatter.
2. **Automatic processing** â€” the **Process Tracking Requests** GitHub Action triggers on issue open/reopen. It identifies tracking requests by label **or** title pattern (`Add extension:` / `[Tracking Request]`), parses the issue body, and validates the extension ID.
3. **Registry update** â€” on success, the extension is added to `data/extensions.json` and committed to the repository.
4. **Completion comment** â€” a comment is posted on the issue: âœ… if the extension was added, or â„¹ï¸ if it was already tracked.
5. **Issue closed** â€” the issue is closed automatically on success.
6. **Analytics appear** â€” the extension's charts populate on the dashboard after the next data collection run (every 6 hours).
7. **Failure handling** â€” if processing fails (e.g., invalid extension ID), the issue is reopened with a âš ï¸ comment explaining the error; fix the issue details and it will be re-processed on reopen.

> **Note:** You'll receive a GitHub notification whenever a tracking request is submitted or processed.

---

## 4. Overview Dashboard

The overview dashboard shows all tracked extensions in a sortable table.

### Table Columns

| Column | Description | Sortable |
|---|---|---|
| **Extension** | Display name of the extension | âœ… |
| **Installs** | Current install count from VS Marketplace | âœ… |
| **Trend** | Sparkline chart showing the recent combined trend of Marketplace installs **and** Open VSX downloads | âŒ |
| **Velocity** | Badge indicating growth rate (green = growing, red = declining) | âœ… |
| **Momentum** | Badge showing the composite momentum score | âœ… |

### Sorting

Click any column header to sort. Click again to toggle ascending/descending order.

### User-Scoped Filtering

- By default, only extensions you requested tracking for are shown.
- Toggle **"Show all tracked extensions"** to see every extension in the registry.

### Single-Extension Shortcut

If only one extension is tracked, the overview automatically redirects to its detail page.

---

## 5. Extension Workspaces

Click any extension in the overview table to open its workspace shell. The shell
is shared by all seven workspaces, so only the middle of the page changes when
you switch:

```
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚ [Icon] Extension Name      v1.4.2                            â”‚
â”‚        namespace.name                                        â”‚
â”‚        [â†— VS Marketplace] [â†— Open VSX] [â†— GitHub Repo]        â”‚
â”œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¤
â”‚ Growth                                    7D 30D [90D] 180D Allâ”‚
â”‚ How fast am I growing?                                       â”‚
â”œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¤
â”‚  KPI strip: 30-day gain Â· velocity Â· acceleration Â· â€¦        â”‚
â”‚  â€¦ your workspace content (L1 â†’ L2 â†’ L3) â€¦                    â”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
```

- The **extension switcher** keeps you in the same workspace while you change
  extension.
- The **range picker** writes `?range=` to the URL, so a range is shareable and
  survives workspace changes.
- Each workspace is organised in three levels: **L1** answers the question
  without scrolling, **L2** carries the detailed charts and evidence, **L3** is
  collapsed (methodology, full tables, exports).

### 5.1 Overview â€” â€œHow is my extension doing today?â€

| Level | Content |
|---|---|
| L1 | Health score with its written explanation, momentum gauge, next-milestone progress, KPI strip |
| L2 | Install trend with release/event markers, rating trend, top three insights |
| L3 | Every legacy metric (all-metrics cards and the velocity/acceleration panel) |

### 5.2 Growth â€” â€œHow fast am I growing?â€

| Level | Content |
|---|---|
| L1 | Growth KPIs (30-day gain, daily velocity, acceleration), install history, momentum gauge, milestone progress |
| L2 | Install cohort heatmap, best and worst periods, growth funnel, milestone velocity, install spikes, velocity chart |
| L3 | Monthly detail (bar chart, sortable month table, CSV/JSON export) |

**Cohort heatmap.** Each cell is the installs gained on one calendar day, coloured
by quantile bucket â€” so one extreme day cannot flatten the rest of the grid. The
table alternative lists the same numbers.

**Growth funnel.** Marketplace installs and Open VSX downloads are *additive*
channels and are stacked. GitHub stars, releases, and events are *signals* and
are overlaid â€” they explain the channels and are never added to them.

**Best and worst periods.** The strongest day and week, the weakest week, and the
same extremes inside each release's active window, ranked by additive growth
(Marketplace installs + Open VSX downloads) over the whole collected history, so
the range picker does not apply. Only fully observed UTC days and complete ISO
weeks (Monday → Sunday) are ranked, so a half-collected current day or week can
never win or lose a title. A release shorter than one complete week shows "—" for
its weeks instead of being compared on a partial one.

### 5.3 Releases â€” â€œWhich releases created growth?â€

| Level | Content |
|---|---|
| L1 | Release KPIs (count, cadence, best release, newest release), daily and weekly installs/downloads trends, impact ranking with podium |
| L2 | Active-window timeline, release frequency, adoption curves |
| L3 | Version table with cadence cards and diff links, per-release drill-down, methodology |

**Active-window model.** A version owns the span in which it was the newest
released version: from its own publish date to the next releaseâ€™s publish date.
The newest release keeps its window open until the latest *collected* sample, so
a paused collector cannot change yesterdayâ€™s numbers.

### 5.4 Forecasting â€” â€œWhere am I headed?â€

| Level | Content |
|---|---|
| L1 | Forecast KPIs (expected value, band, RÂ², model, goal ETA), install forecast cone with 50/80/95 % levels and a 1â€“24 month horizon |
| L2 | Model comparison (linear vs exponential vs polynomial), goal predictor, 30-day backtest |
| L3 | Methodology: fitted equation, residual standard error, sample size, selection reason, assumptions |

A forecast continues the trend of the selected range; it is not a causal
prediction. Releases, marketing, and Marketplace ranking changes are not in the
model.

### 5.5 Benchmarks â€” â€œHow do I compare to others?â€

| Level | Content |
|---|---|
| L1 | Category, percentile and sample-size KPIs, positioning matrix |
| L2 | Category percentiles, growth leaderboard, sortable peer table, live competitor comparison |
| L3 | Methodology and snapshot-quality evidence |

Benchmark data is collected **weekly**, not every six hours, and only the top 25
peers of a category are stored. Percentiles include your extension, and every
row shows its sample size and snapshot date. When there is no snapshot yet, the
workspace says so instead of inventing a rank.

### 5.6 GitHub â€” â€œIs community activity generating installs?â€

| Level | Content |
|---|---|
| L1 | Star, fork, contributor, and correlation KPIs, star/fork/contribution chart |
| L2 | Stars-vs-installs scatter with regression line, correlation card with star-lead sweep, contribution burst, contribution breakdown, repository health, and two per-person distributions: active contributors (commits, issues, PRs, reviews) and passive supporters (stars, forks), each by person, type, and country |
| L3 | Methodology: correlation is not causation, weekly deltas are clamped, the lag sweep stops at 8 weeks |

### 5.7 Insights â€” â€œExplain the data for me.â€

| Level | Content |
|---|---|
| L1 | Lifecycle stage with its evidence, momentum/health verdict, top insights |
| L2 | Acceleration waterfall, install spike investigations, data-quality report |
| L3 | Full filterable insight feed and methodology |

Every insight comes from a documented rule in `src/metrics/insights.ts` â€” there
is no AI provider and no network call. Each finding links to the workspace that
can explain it further, and the current `?range=` is preserved in the link.

### 5.8 Which workspace holds which legacy section?

| Legacy section | New home |
|---|---|
| Stats cards (9 metrics) | Overview â†’ â€œAll metricsâ€ |
| Velocity, acceleration, momentum | Growth (KPIs and L2) |
| 30-day projections, projection summary | Forecasting |
| Installs chart | Overview L2, Growth L1; Forecasting adds the cone |
| Rating chart | Overview L2 |
| GitHub chart and contribution breakdown | GitHub |
| Release impact panel and chart | Releases |
| Monthly statistics, CSV/JSON export | Growth L3 |
| Competitor list and comparison | Benchmarks L2 |
| Event annotations | Growth, Releases, GitHub, Forecasting, Insights |

---


## 6. Charts & Metrics Explained

This section explains each chart and metric with concrete examples.

### 6.1 Installs Chart

**What it shows:** The cumulative install count over time from both the VS Marketplace and Open VSX registry.

**Example:**

```
Installs
  ^
  â”‚
  â”‚        â•±â•²     â•±â•²
  â”‚       â•±  â•²   â•±  â•²  â•Œâ•Œâ•Œâ•Œ  (exponential projection)
  â”‚      â•±    â•² â•±    â•²
  â”‚  â•±â•²â•±      â•²â•±      â•²  â•Œâ•Œâ•Œ  (linear projection)
  â”‚ â•±                  â•²
  â”‚â•±                    â•²
  â”‚                      â•²
  â”‚                       â”‚ peak
  â”‚                        â”‚ release v2.0
  â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â–º Time
```

**Key features:**
- **Two lines:** Marketplace installs (solid) and Open VSX downloads (dashed).
- **Projection lines:** Dashed lines extending into the future (see Â§6.4).
- **Peak markers:** Vertical lines at detected install spike events (see Â§6.5).
- **Release markers:** Vertical lines at each version release date.
- **Event annotations:** Custom dashed lines for developer-defined events.

### 6.2 Growth Velocity Chart

**What it shows:** The rate of install growth between consecutive data points.

**Formula:**

```
Velocity[i] = Installs[i] - Installs[i-1]
```

Where `Installs[i]` is the install count at data point `i`.

**Example:**

```
Velocity
(installs/day)
  ^
  â”‚  â–ˆâ–ˆ
  â”‚  â–ˆâ–ˆ  â–ˆâ–ˆ
  â”‚  â–ˆâ–ˆ  â–ˆâ–ˆ  â–ˆâ–ˆ
  â”‚  â–ˆâ–ˆ  â–ˆâ–ˆ  â–ˆâ–ˆ  â–ˆâ–ˆ
  â”‚  â–ˆâ–ˆ  â–ˆâ–ˆ  â–ˆâ–ˆ  â–ˆâ–ˆ  â–ˆâ–ˆ
  â”‚  â–ˆâ–ˆ  â–ˆâ–ˆ  â–ˆâ–ˆ  â–ˆâ–ˆ  â–ˆâ–ˆ  â–ˆâ–ˆ
  â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â–º Time
```

**Interpretation:**
- **Positive bars (green):** The extension is gaining installs.
- **Negative bars (red):** The extension is losing installs (rare â€” usually indicates a data correction).
- **Taller bars:** Faster growth.
- **Shorter bars:** Slower growth.

**Example scenario:** If your extension had 1,000 installs on Monday and 1,050 on Tuesday, the velocity for Tuesday is `1,050 - 1,000 = +50 installs/day`.

### 6.3 Acceleration

**What it shows:** The change in velocity â€” whether growth is speeding up or slowing down.

**Formula:**

```
Acceleration[i] = Velocity[i] - Velocity[i-1]
```

**Example:**

| Day | Installs | Velocity | Acceleration | Signal |
|---|---|---|---|---|
| Mon | 1,000 | â€” | â€” | â€” |
| Tue | 1,050 | +50 | 0 | Baseline |
| Wed | 1,120 | +70 | +20 | ðŸŸ¢ Speeding up |
| Thu | 1,200 | +80 | +10 | ðŸŸ¢ Still accelerating |
| Fri | 1,250 | +50 | -30 | ðŸ”´ Slowing down |
| Sat | 1,270 | +20 | -30 | ðŸ”´ Decelerating |

**Interpretation:**
- **Positive acceleration:** Growth is accelerating (the extension is gaining momentum).
- **Negative acceleration:** Growth is decelerating (the extension is losing momentum, even if still growing).
- **Zero acceleration:** Steady growth rate.

### 6.4 Projections (30-Day Forecast)

**What it shows:** Predicted install counts for the next N days (default: 30) using regression models.

**Two models:**

| Model | Description | Best For |
|---|---|---|
| **Linear** | Assumes constant growth rate | Mature extensions with steady growth |
| **Exponential** | Assumes growth proportional to current size | Rapidly growing extensions |

**Confidence indicator (RÂ²):**

RÂ² (R-squared) measures how well the model fits the historical data:
- **RÂ² = 1.00:** Perfect fit (rare with real data).
- **RÂ² â‰¥ 0.90:** Excellent fit â€” projection is highly reliable.
- **RÂ² â‰¥ 0.70:** Good fit â€” projection is reasonably reliable.
- **RÂ² < 0.50:** Poor fit â€” projection should be treated with caution.

**Example:**

```
Projection Summary
â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
Linear:      12,500 installs (+2,500 from today) Â· RÂ²=0.95
Exponential: 14,200 installs (+4,200 from today) Â· RÂ²=0.88
```

**Interpretation:** If the linear model (RÂ²=0.95) fits well, you can expect ~12,500 installs in 30 days. The exponential model predicts higher growth (14,200) but with slightly lower confidence (RÂ²=0.88).

**Adjusting the horizon:** Use the "Projection horizon" input to change the forecast period (1â€“24 months).

### 6.5 Peak Detection

**What it shows:** Automatic identification of install spike events in the velocity signal.

**Algorithm:** A peak is detected at index `i` when:

```
Velocity[i] > Velocity[i-1]  AND  Velocity[i] > Velocity[i+1]
```

In other words, a data point is a peak if it's higher than both its immediate neighbors.

**Example:**

```
Velocity
  ^
  â”‚        â–ˆâ–ˆ
  â”‚       â–ˆâ–ˆâ–ˆâ–ˆ
  â”‚      â–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆ
  â”‚  â–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆ  â† peak detected here
  â”‚ â–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆ
  â”‚â–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆâ–ˆ
  â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â–º Time
       â†‘
    peak marker
```

**Use case:** Peaks often correlate with:
- A new version release.
- A blog post or social media mention.
- Being featured in a "VS Code extensions worth trying" list.
- A conference talk or newsletter mention.

### 6.6 Momentum Score

**What it shows:** A composite score in the range [-1, +1] that summarizes an extension's recent growth health.

**Formula:**

```
Momentum = 0.5 Ã— mean(Velocity) + 0.3 Ã— mean(Acceleration) + 0.2 Ã— RecencyFactor
```

Where:
- **Velocity** is normalized to [-1, +1] range.
- **Acceleration** is normalized to [-1, +1] range.
- **RecencyFactor** = `max(0, 1 - daysSinceLastDataPoint / 30)` â€” penalizes stale data.

**Interpretation:**

| Score Range | Label | Meaning |
|---|---|---|
| +0.5 to +1.0 | ðŸŸ¢ Strong | Rapidly growing, accelerating |
| +0.1 to +0.5 | ðŸŸ¢ Positive | Growing steadily |
| -0.1 to +0.1 | âšª Neutral | Flat â€” no significant change |
| -0.5 to -0.1 | ðŸ”´ Negative | Declining |
| -1.0 to -0.5 | ðŸ”´ Critical | Rapidly declining |

**Example:** A momentum score of **0.74** means the extension is growing strongly with positive velocity and acceleration.

### 6.7 Release Impact

**What it shows:** How many installs and Open VSX downloads each version contributed, sorted by impact.

**Visual:** the panel opens with a chart that plots every release in publication order â€” one **bar** for the installs gained while that version was the newest release, plus a single **line** for the daily install average (`InstallsGained / DaysActive`). The bars read off the left axis (installs) and the line off the right axis (installs/day), so releases with very different window lengths stay comparable instead of one long window flattening the chart. Hovering a release shows its publish date, installs gained, daily average, and how many days it was the newest release. When a window lost installs (a marketplace correction), the installs-gained axis grows below zero and a dashed zero baseline appears so the negative bar is not mistaken for a rendering glitch.

The chart is deliberately chronological â€” unlike the table below it, which is sorted by impact, because "which release did best" and "how did installs trend across releases" are different questions.

**Formula:**

```
InstallsGained[version]  = InstallsAtWindowEnd - ThisReleaseInstalls
DownloadsGained[version] = DownloadsAtWindowEnd - ThisReleaseDownloads
DaysActive[version]      = WindowEnd - ThisReleasePublishedAt
InstallsPerDay[version]  = InstallsGained / DaysActive
DownloadsPerDay[version] = DownloadsGained / DaysActive
```

A release's **active window** starts when it is published and ends when the next release ships â€” a superseded version stops accumulating installs, downloads, and days the moment a newer version is published (`WindowEnd` = next release's publish date and snapshot). For the newest version the window is still open, so it runs up to the latest collected data point (`InstallsAtWindowEnd` = `CurrentInstalls`, `DownloadsAtWindowEnd` = `CurrentDownloads`).

Because the gained amounts and the day count always use the same window boundary, the per-day rates of a superseded release stay stable â€” they do not keep shrinking just because time passes.

**Release cadence:**

Two summary figures sit above the release table:

```
LongestHiatus = max(PublishedAt[i] âˆ’ PublishedAt[iâˆ’1])   over consecutive releases
AvgInterval   = (NewestPublishedAt âˆ’ OldestPublishedAt) / (ReleaseCount âˆ’ 1)
```

Both are measured **only between two releases that actually shipped**. The open-ended time since the newest release is deliberately left out, so a project that has not published in months does not inflate its average cadence, and an in-progress gap never takes the "longest hiatus" record from a real interval between two shipped versions. Releases with an unparsable publish date are ignored, and with fewer than two releases both figures show **N/A**.

**Interpretation:** an `AvgInterval` of **14 days** means users can expect a new version roughly every two weeks, and a `LongestHiatus` well above that number marks the stretch where development stalled (or where the project's cadence changed for good). Ties for the longest hiatus are reported for the earliest such gap.

**Example:**

```
Release Impact (sorted by installs gained)
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚ Version  â”‚ Published    â”‚ Gained   â”‚ Per Day      â”‚ DL Gained    â”‚ DL Per Day   â”‚
â”œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¤
â”‚ 2.0.0    â”‚ 2026-06-01   â”‚ +5,200   â”‚ +173/day     â”‚ +1,100       â”‚ +37/day      â”‚
â”‚ 1.5.0    â”‚ 2026-04-15   â”‚ +2,100   â”‚ +35/day      â”‚ +450         â”‚ +8/day       â”‚
â”‚ 1.0.0    â”‚ 2026-03-01   â”‚ +800     â”‚ +10/day      â”‚ +120         â”‚ +2/day       â”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
```

**Interpretation:** Version 2.0.0 drove the most installs (5,200 gained at 173/day), suggesting it was a significant release that attracted new users. The Downloads/Day column shows the same impact measured against Open VSX downloads â€” if the extension isn't published on Open VSX, this column shows **N/A**.

### 6.8 Rating Chart

**What it shows:** The average rating over time from both the VS Marketplace and Open VSX.

**Example:**

```
Rating
  ^
5 â”‚  â­â­â­â­â­
  â”‚         â•±â•²
4 â”‚  â•±â•²    â•±  â•²  â•±â•²
  â”‚ â•±  â•²  â•±    â•²â•±  â•²
3 â”‚â•±    â•²â•±          â•²
  â”‚
  â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â–º Time
```

**Interpretation:** A declining rating trend may indicate user dissatisfaction with recent changes. A rising trend suggests improvements are well-received.

### 6.9 GitHub Chart

**What it shows:** GitHub stars, forks, and community contributions over time.

**Data points:**
- **Stars:** Number of GitHub stars.
- **Forks:** Number of repository forks.
- **Contributions:** Total contributions by non-owner contributors (PRs + commits + issues + reviews).

**Example:**

```
GitHub
  ^
  â”‚  â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…
  â”‚  â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…  ðŸ´ðŸ´ðŸ´
  â”‚  â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…  ðŸ´ðŸ´ðŸ´  ðŸ‘¥ðŸ‘¥
  â”‚  â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…â˜…  ðŸ´ðŸ´ðŸ´  ðŸ‘¥ðŸ‘¥ðŸ‘¥
  â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â–º Time
     Stars          Forks     Contribs
```

---

### 6.10 Health Score

**What it shows:** One 0–100 read on the extension, shown on the Overview
workspace, combining four weighted components:

| Component | What it measures | Weight |
|---|---|---|
| Growth | 30-day install gain relative to the current base | 35 % |
| Quality | Average rating and rating count | 25 % |
| Community | GitHub stars relative to installs, plus non-owner contributions | 20 % |
| Freshness | `clamp01(1 − hoursSinceLatestPoint / 48)` — a stale collector cannot score well | 20 % |

**How to read it:** the card always prints its explanation, so a low score is
never a mystery. A component with no data is reported as *missing* and excluded
from the weighted mean instead of being scored as zero.

### 6.11 Forecast Cone (Forecasting workspace)

**What it shows:** the trend of the selected range continued into the future,
with a 50/80/95 % prediction band.

**How it works:**
1. Three models are fitted on the range-filtered history: linear, exponential, polynomial.
2. The model with the best R² wins, but linear is preferred when it is within
   0.02 R² of a curve — a curve that is harder to explain has to earn its place.
3. The band half-width is `z(level) × residualStandardError × distance factor`;
   it widens with the horizon and is clamped at zero.
4. The horizon is capped at 24 months, and fewer than 14 samples or an R² below
   0.3 marks the forecast *low confidence* with the reason written out.

**Backtest:** the same model is fitted on everything up to 30 days before the
latest sample and compared with what actually happened — typical error (MAE) and
percentage error (MAPE) are shown so the forecast can be judged, not trusted
blindly.

### 6.12 Category Benchmarks (Benchmarks workspace)

**What it shows:** where your extension sits inside its Marketplace category,
from weekly snapshots of the top 25 peers.

| Measure | Formula | Notes |
|---|---|---|
| Install percentile | `(peers below + 0.5 × peers equal) / peers × 100` | Includes your extension; a single stored peer reports P50, not a fake rank |
| Common-window growth | `(current − baseline) / baseline` over the shorter of 28 days and the collected history | A peer with no sample at or before the window start is excluded, never treated as 0 % |
| Positioning quadrant | Splits at the category medians of installs (log scale) and growth | Emerging · Rising stars · Market leaders · Declining |
| Leaderboard rank | Weekly install rank of the top peers plus your extension | Needs two snapshots at least 7 days apart |

### 6.13 Lifecycle Stage (Insights workspace)

**What it shows:** one stage — `launch`, `growth`, `plateau`, `decline`, or
`unknown` — with the measured evidence behind it (history length, recent slope,
velocity change, weekly variation, P70 of daily installs). When the signals
disagree the stage is `unknown` and the evidence says why; the classifier never
guesses.

### 6.14 Acceleration Waterfall (Insights workspace)

**What it shows:** why 30-day install growth changed, split into measured
channels (Marketplace, Open VSX), attribution estimates (releases, GitHub
stars), and a residual.

```
marketplace + openVsx + release + github + residual = delta
```

The bars always reconcile to the change. When the residual accounts for more
than half of it, the workspace says “unexplained variance” instead of
overclaiming, and measured bars are labelled differently from estimates.

### 6.15 Spike Investigation (Insights workspace)

**What it shows:** for every statistically unusual install day (z-score above 2
*and* more than twice the trailing 30-day average), the releases, events, star
bursts, and active release windows within the search window. Cards say “possible
contributor”, never “caused by”, and list every signal that was searched — even
when nothing was found.

### 6.16 Data Quality (Insights workspace)

**What it shows:** whether the collected data can support the analysis above —
staleness, gaps between samples, total history length, and missing channels
(Open VSX, GitHub, rating). Each row has a status (`ok`, `warning`, `critical`),
its consequence, and a link to where it can be fixed.

### 6.17 Correlation and Contribution Burst (GitHub workspace)

**What it shows:** how tightly weekly star gains and weekly install gains move
together.

| Measure | Formula | Notes |
|---|---|---|
| Pearson r | `Σ((x − x̄)(y − ȳ)) / sqrt(Σ(x − x̄)² × Σ(y − ȳ)²)` | Needs at least 12 paired weekly buckets; the p-value is only shown from 12 buckets |
| Star lead | Shifts the star series 0–8 weeks against installs and reports the strongest r | A longer lead cannot be told apart from noise at a 6-hour cadence |
| Weekly delta | Change between the closing samples of two consecutive ISO weeks (UTC) | Cumulative GitHub counters are clamped at 0; a collector gap is spread across the weeks it spans |

Correlation is not causation: a release or a mention elsewhere can move both
series at once, and neither is in the model.

---

## 7. Monthly Statistics

The monthly statistics section provides aggregated data per calendar month.

### Monthly Bar Chart

Shows installs gained each month as a bar chart, making it easy to spot seasonal trends.

### Monthly Table

| Column | Description |
|---|---|
| **YearMonth** | The calendar month (e.g., "2026-05") |
| **Installs End of Month** | Total installs at month end |
| **Installs Gained** | New installs during the month |
| **Releases** | Number of Marketplace versions published during the month (by publish date, UTC) â€” a month can have any number of releases (0, 1 or N). Hover a count to see the versions |
| **Top Install Days** | The three UTC calendar days with the most installs that month (date, weekday, installs), highest first |
| **Weekday Distribution** | Installs per weekday (Sun â†’ Sat). The bar compares the **average installs per occurrence** of each weekday in the month; the % is that weekday's share of the month's installs |
| **Avg Rating** | Average rating during the month |
| **Rating Count** | Number of ratings at month end |
| **Open VSX Downloads** | Open VSX downloads at month end |
| **Data Points** | Number of collector runs in the month |
| **Stars** | GitHub stars at month end |
| **Forks** | GitHub forks at month end |
| **Contributions** | Community contributions at month end |

**How daily installs are derived:** the Marketplace and Open VSX APIs only expose *cumulative* counters, so per-day installs are computed from consecutive collected snapshots. When a collector gap spans several days, the growth is spread evenly across the missing days so an outage doesn't masquerade as a "record day". Days without growth count as zero, which keeps weekday averages fair; negative deltas (marketplace corrections) are clamped to zero. All day boundaries and weekdays are **UTC**, matching the monthly rollups.

**Reading the weekday distribution:** compare the bars, not just the % â€” a month contains four or five occurrences of each weekday, so the average per occurrence is the fair comparison. For example, if Monday and Tuesday tower over Saturday and Sunday, users tend to discover and install the extension at the start of the work week.

**Example:**

```
Monthly Statistics
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”
â”‚ Month    â”‚ Gain   â”‚ Rate â”‚ Avg â”‚ Rtg â”‚ VSX  â”‚ â˜…  â”‚
â”‚          â”‚        â”‚ /day â”‚ Rtg â”‚ Cnt â”‚ Dnld â”‚    â”‚
â”œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”¤
â”‚ 2026-05  â”‚ 2,340  â”‚ +78  â”‚ 4.3 â”‚ 12  â”‚ 9,876â”‚ 150â”‚
â”‚ 2026-06  â”‚ 3,100  â”‚ +103 â”‚ 4.5 â”‚ 18  â”‚ 11,20â”‚ 180â”‚
â”‚ 2026-07  â”‚ 1,800  â”‚ +60  â”‚ 4.2 â”‚ 15  â”‚ 12,50â”‚ 200â”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”˜
```

**Interpretation:** June had the strongest growth (3,100 installs gained at 103/day). July slowed down, possibly due to summer seasonality.

---

## 8. Competitor Analysis

The competitor analysis section lets you compare your extension against other extensions from the VS Marketplace.

### How to Use

1. On the extension detail page, scroll to the **Competitors** section.
2. Enter a competitor's extension ID (e.g., `ms-python.python`) in the input field.
3. The dashboard fetches the competitor's data and displays a comparison.

### Comparison Metrics

| Metric | Description |
|---|---|
| **Installs** | Current install count |
| **Rating** | Average rating |
| **Rating Count** | Number of ratings |
| **GitHub Stars** | Repository stars |
| **Velocity** | Growth rate comparison |
| **Momentum** | Momentum score comparison |

**Example:**

```
Competitors
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”
â”‚ Extension            â”‚ Installs â”‚ Rtg   â”‚ â˜…    â”‚ Vel  â”‚
â”œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”¼â”€â”€â”€â”€â”€â”€â”¤
â”‚ Your Extension       â”‚ 12,500   â”‚ 4.5   â”‚ 200  â”‚ +83  â”‚
â”‚ ms-python.python     â”‚ 150M     â”‚ 4.8   â”‚ 5.2K â”‚ +2K  â”‚
â”‚ esbenp.prettier-vsc  â”‚ 98M      â”‚ 4.6   â”‚ 3.1K â”‚ +1.5Kâ”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”˜
```

---

## 9. Event Annotations

Event annotations let you overlay custom events on the installs chart to correlate install activity with external events.

### Event Types

| Type | Description | Example |
|---|---|---|
| `release` | Version release | "v2.0.0 published" |
| `marketing` | Marketing campaign | "Product Hunt launch" |
| `blog` | Blog post | "How we built X on Dev.to" |
| `social` | Social media | "Tweet by @influencer" |
| `other` | Other events | "Conference talk" |

### How to Add Events

Events are defined in a JSON file (`data/events.json`) in the repository:

```json
[
  {
    "ts": "2026-06-15T12:00:00Z",
    "label": "Blog post on Dev.to",
    "type": "blog",
    "url": "https://dev.to/..."
  },
  {
    "ts": "2026-07-01T08:00:00Z",
    "label": "v2.0.0 released",
    "type": "release"
  }
]
```

### Visual Representation

On the installs chart, events appear as dashed vertical lines with labels:

```
Installs
  ^
  â”‚        â•±â•²
  â”‚       â•±  â•²  â•±â•²
  â”‚  â•±â•²â•±    â•²â•±  â•²
  â”‚ â•±              â•²
  â”‚â•±                â•²
  â”‚  â”Š         â”Š      â•²
  â”‚  â”Š         â”Š
  â”‚ Blog     v2.0.0
  â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â–º Time
```

---

## 10. Exporting Data

The monthly statistics section provides two export options:

### CSV Export

Exports the monthly rollup data as a CSV file suitable for spreadsheet applications (Excel, Google Sheets, etc.).

**File name:** `<extension-id>-monthly.csv`

**Columns:** `YearMonth, InstallsEndOfMonth, InstallsGained, Releases, AvgRating, RatingCountEndOfMonth, OpenVsxDownloadsEndOfMonth, DataPointsInMonth`

### JSON Export

Exports the raw monthly rollup data as a JSON file for programmatic analysis.

**File name:** `<extension-id>-monthly.json`

---

## 11. Accessibility & Keyboard Navigation

The dashboard is fully operable without a mouse.

| Feature | How it works |
|---|---|
| **Skip link** | Press <kbd>Tab</kbd> once on any page: “Skip to main content” appears and moves focus into the page body without changing the URL |
| **Focus rings** | Every link, button, input, select, and sortable header shows a visible focus ring (`:focus-visible`) |
| **Sortable tables** | Portfolio and monthly headers are real buttons inside their `<th>`; press <kbd>Enter</kbd>/<kbd>Space</kbd> to sort, and the direction is announced through `aria-sort` |
| **Chart data tables** | Every chart has a “View data table” button that follows it in tab order and expands the plotted numbers as a real table (`aria-expanded`/`aria-controls`) |
| **Mobile drawer** | Opens from the header toggle, closes with the backdrop button or <kbd>Esc</kbd>, and reports its state with `aria-expanded` |
| **Reduced motion** | With `prefers-reduced-motion: reduce`, all non-essential animations and transitions are disabled |
| **Headings** | One `h1` per page, `h2` per section, `h3` per chart — in order |
| **Not colour alone** | Deltas pair green/red with `+`/`−` and text, and every state has a label |

Layout was verified at 1440 px, 1024 px, 768 px, and 390 px wide; the mobile
layout is a single column with an off-canvas sidebar.

---

## 12. Troubleshooting

### "No extensions found"

- Ensure your extensions are published to the VS Marketplace.
- Run auto-discovery to scan your GitHub repositories.
- Verify that `data/extensions.json` contains your extension entries.

### "Extension not found"

- The extension ID in the URL may be incorrect.
- The extension may not be in the registry yet â€” use auto-discovery to add it.

### "GitHub API rate limit reached"

- Unauthenticated requests are limited to 60/hour.
- Add a `GITHUB_TOKEN` to your fork's repository secrets for higher limits.
- For local development, use a personal access token.

### Charts not loading

- Check that the collector has run at least once (check GitHub Actions).
- Verify that the data files exist in the `data/` directory.
- Check the browser console for network errors (F12 â†’ Console).

### Projection shows "N/A"

- Projections require at least 3 data points.
- If your extension was recently added, wait for more collector runs.

### Momentum shows 0

- Momentum requires at least 2 data points to compute velocity.
- If all recent velocity values are zero (flat data), momentum returns 0.

### A workspace shows “could not be displayed” with a “Try again” button

- That is the route-level error boundary: one workspace failed to render while
  the rest of the dashboard kept working.
- Press **Try again**, or switch to another workspace from the sidebar.
- If it repeats, open the browser console (F12) — the original error is logged
  there with its stack trace.

### Benchmarks says the data “is being collected”

- Benchmark snapshots are captured **weekly**, not every six hours, and only for
  the extension’s Marketplace category.
- Install and rating percentiles appear with the first snapshot; growth and
  ranking need two snapshots at least 7 days apart.
- The competitor comparison at the bottom of the workspace never depends on this
  dataset and works immediately.

### Forecasting says “low confidence” or “not enough history”

- A forecast needs at least 3 collected samples; below 14 samples or an R² under
  0.3 it is labelled low confidence, with the reason written in the methodology
  section.
- Widen the range (`?range=180d` or `All`) for a better-supported fit.
- A backtest needs samples both before and inside the 30-day hold-out window, so
  it stays empty for short histories rather than showing a misleading error.

### A chart has no “View data table” button

- Charts that are already tabular (cohort heatmap, leaderboard, peer table,
  monthly table) show their numbers directly instead of behind a toggle.
- Same for visualisations that print their single value as text (momentum gauge,
  milestone progress, health score).
- Everything else must have one; if a new chart ships without it, that is a bug.

---

## Appendix: Metric Formulas Reference

| Metric | Formula | Range |
|---|---|---|
| **Velocity** | `Installs[i] - Installs[i-1]` | (-∞, +∞) |
| **Velocity (normalized)** | `Velocity / max(abs(Velocity))` | [-1, +1] |
| **Acceleration** | `Velocity[i] - Velocity[i-1]` | (-∞, +∞) |
| **Momentum** | `0.5 × mean(Velocity) + 0.3 × mean(Acceleration) + 0.2 × RecencyFactor` | [-1, +1] |
| **Momentum score (badge)** | `(momentum + 1) × 50` — the signed value rescaled for the badge | [0, 100] |
| **Health score** | `0.35 × growth + 0.25 × quality + 0.20 × community + 0.20 × freshness`, each component 0–100 | [0, 100] |
| **Health freshness** | `clamp01(1 − hoursSinceLatestPoint / 48)` | [0, 1] |
| **Installs gained (release)** | `NextReleaseInstalls - ThisReleaseInstalls` | [0, +∞) |
| **Installs per day (release)** | `InstallsGained / DaysActive` (days until the next release, or until the latest data point for the newest release) | [0, +∞) |
| **Downloads per day (release)** | `DownloadsGained / DaysActive` (same window as installs) | [0, +∞) |
| **Longest hiatus (release)** | `max(PublishedAt[i] - PublishedAt[i-1])` over consecutive releases (open-ended time since the newest release is excluded) | [0, +∞) days |
| **Avg release interval** | `(NewestPublishedAt - OldestPublishedAt) / (ReleaseCount - 1)` | [0, +∞) days |
| **Recency factor** | `max(0, 1 - daysSinceLastPoint / 30)` | [0, +1] |
| **R² (all models)** | Coefficient of determination of the fitted line/curve | [0, +1] |
| **Forecast band** | `z(level) × residualStandardError × distanceFactor`, clamped below at 0 | [0, +∞) |
| **Goal ETA** | First cone day where `expected ≥ target` (best/worst case from the band edges) | days, or “unreachable” |
| **Backtest error (MAE)** | `mean(abs(predicted − actual))` over the 30-day hold-out | [0, +∞) |
| **Percentile (benchmarks)** | `(peers below + 0.5 × peers equal) / peers × 100` | [0, 100] |
| **Peer growth** | `(current − baseline) / baseline` over the common window | (-∞, +∞) |
| **Pearson correlation** | `Σ((x − x̄)(y − ȳ)) / sqrt(Σ(x − x̄)² × Σ(y − ȳ)²)` | [-1, +1] |
| **Waterfall reconciliation** | `marketplace + openVsx + release + github + residual = delta` | — |
| **Weekly delta** | Change between the closing samples of two consecutive ISO weeks (UTC) | (-∞, +∞) |
