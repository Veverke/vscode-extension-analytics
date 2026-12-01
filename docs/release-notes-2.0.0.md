# Release notes — v2.0.0 (Workspace redesign)

**Release date:** 2026-12-01
**Branch:** `new-layout-ver-2.0.0` → `main`
**Phases shipped:** P0–P9 of [new-layout-work-plan.md](./new-layout-work-plan.md)

---

## Highlights

The dashboard is no longer one long detail page. Every extension now opens a
**workspace shell** with seven workspaces, each answering one question:

| Workspace | Question |
|---|---|
| Overview | How is my extension doing today? |
| Growth | How fast am I growing? |
| Releases | Which releases created growth? |
| Forecasting | Where am I headed? |
| Benchmarks | How do I compare to others? |
| GitHub | Is community activity generating installs? |
| Insights | Explain the data for me. |

## New analytics

- **Health score** (0–100) with a written explanation, plus a momentum gauge.
- **Forecast cone** with 50/80/95 % prediction bands, model comparison, a goal
  predictor, and a 30-day backtest.
- **Category benchmarks**: install/growth/rating/star percentiles, a positioning
  matrix, a growth leaderboard, and a peer table from weekly snapshots.
- **Correlation and contribution burst** for GitHub signals, including a
  star-lead sweep.
- **Rule-based insights**: lifecycle stage with evidence, spike investigation,
  acceleration waterfall, and a data-quality report. No AI provider, no network
  call.

## Performance

- Every workspace is a lazy-loaded chunk with its own error boundary; the first
  route loads the shell (≈383 KB / 121 KB gzip) plus one workspace instead of all
  seven. Recharts lives in one shared chunk (≈341 KB / 101 KB gzip).
- The extension registry is fetched **once** and published as
  `{ scoped, all }`; the workspace layout and portfolio no longer fetch it again.
- Line charts downsample with LTTB above 800 points; tables and heatmaps never
  do.

## Accessibility

- “Skip to main content” link.
- Keyboard-operable sortable table headers with `aria-sort`.
- A data-table alternative for every chart (“View data table”), including the
  forecast cone.
- One global `:focus-visible` ring and a global `prefers-reduced-motion`
  override that disables non-essential animation.
- Layout verified down to 390 px; the mobile drawer closes with <kbd>Esc</kbd>.

## Compatibility

- **Every old URL still works.** `/extension/:id` redirects to
  `/extension/:id/overview` and keeps `?range=`.
- **No data file was renamed, removed, or rewritten.** The registry, time series,
  releases, monthly rollups, events, and benchmark snapshots keep their shapes;
  new fields are additive (`contributors`, `contributionsBreakdown`,
  benchmark snapshots).
- Goals still live in `localStorage` under the same keys.

## Fixed

- `npm run vsix` now packages with the locally installed `vsce` (the bare
  `vsce` command was not on `PATH`).
- The momentum badge and panel agree again — both consume the normalised 0–100
  score.

---

## Rollout checklist

1. **Merge order** — land `new-layout-ver-2.0.0` onto `main` as one PR (or one PR
   per phase if you are cherry-picking); the app is shippable after every phase.
2. **Validate locally**

   ```bash
   npm ci
   npm run lint
   npm run test -- --coverage     # ≥ 90 % lines/functions/statements, ≥ 88.6 % branches
   npm run build
   npm run test:e2e
   npm run vsix                   # produces extension/vscode-extension-analytics-2.0.0.vsix
   ```

3. **Smoke-test with real data** — open `#/overview`, then each workspace for one
   extension: Overview → Growth → Releases → Forecasting → Benchmarks → GitHub →
   Insights.
4. **Check the three registry states** — 0 tracked extensions (portfolio-only
   sidebar, no dead end), 1 (auto-redirect to its workspace), N (table and
   sidebar list).
5. **Keyboard pass** — Tab to the skip link, Enter to jump to main, sort the
   portfolio table with Enter, open one chart’s data table with Enter, close the
   mobile drawer with <kbd>Esc</kbd>.
6. **Reduced motion** — enable it in the OS and reload: no skeleton shimmer, no
   fade/slide on route changes.
7. **VSIX verification** — install the packaged `.vsix`, open the analytics view,
   and confirm the webview loads data (Marketplace/GitHub requests go through the
   extension-host proxy).
8. **Benchmarks** — the weekly collector must run once before percentiles appear;
   the “collecting history” state is expected on a fresh deployment.

## Rollback

The release adds no migration and no destructive change, so a rollback is a
revert of the merge commit. Data files, local storage keys, and old URLs are
unaffected either way.

---

## Known limitations (accepted, with follow-up)

- **Waterfall decomposition.** The frozen P0 formula defines
  `marketplace = currentMarketplaceDelta − previousMarketplaceDelta`, which
  equals the total delta, so the residual absorbs the Open VSX, release, and
  star-driven bars. The waterfall reconciles by construction but reports
  “unexplained variance” whenever the other channels moved more than Marketplace
  did. Changing it is a formula change (P0 decision), tracked as a follow-up.
- **Benchmarks need two weekly snapshots** for growth and ranking; until then the
  workspace shows the collection state and the competitor comparison.
