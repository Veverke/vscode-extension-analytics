/**
 * Single source of truth for "what does this measure mean and how is it
 * computed?".
 *
 * Every KPI card, chart header, table column and badge renders its explanation
 * from here (via `MeasureTooltip` / `measureTitle`) instead of hard-coding copy.
 * Keeping the wording in one module means the Overview strip, the Growth strip
 * and the legacy metrics panel can never describe the same number two
 * different ways.
 *
 * The formulas mirror the implementations under `src/metrics/*` exactly — if a
 * metric's algorithm changes, its entry here must change with it.
 */

export interface MeasureDoc {
  /** Short heading of the tooltip, usually the metric's display name. */
  label: string;
  /** How the number is computed, in one compact expression. */
  formula?: string;
  /** What the number measures, in plain language. */
  description: string;
}

export const MEASURE_DOCS = {
  // ---------------------------------------------------------------------------
  // Raw collected counters
  // ---------------------------------------------------------------------------
  marketplaceInstalls: {
    label: 'Marketplace installs',
    formula: 'value = installs at the latest collected sample',
    description:
      'Cumulative install count reported by the Visual Studio Marketplace, read from the ' +
      'latest collected sample. It is a running total, not a per-period gain.',
  },
  openVsxDownloads: {
    label: 'Open VSX downloads',
    formula: 'value = downloads at the latest collected sample',
    description:
      'Cumulative download count reported by the Open VSX registry. Reported on its own ' +
      'axis because Open VSX counts downloads while the Marketplace counts installs.',
  },
  totalDownloads: {
    label: 'Total downloads',
    formula: 'total = Marketplace installs + Open VSX downloads',
    description:
      'Installs and downloads added together. The two registries are independent channels, ' +
      'so summing them is the only place the numbers are combined.',
  },
  averageRating: {
    label: 'Average rating',
    formula: 'rating = Σ stars / rating count (Marketplace-reported)',
    description:
      'The Marketplace star average of the latest collected sample, on a 0–5 scale. It is an ' +
      'all-time average, so a single review barely moves it once counts are large.',
  },
  ratingCount: {
    label: 'Rating count',
    formula: 'value = number of ratings submitted on the Marketplace',
    description:
      'How many ratings back the average rating. A high average on very few ratings is weak ' +
      'evidence, which is why both numbers are shown together.',
  },
  githubStars: {
    label: 'GitHub stars',
    formula: 'value = github.stars at the latest collected sample',
    description:
      'Stars on the linked GitHub repository. A community-interest signal that moves ' +
      'independently of installs.',
  },
  githubForks: {
    label: 'GitHub forks',
    formula: 'value = github.forks at the latest collected sample',
    description:
      'Forks of the linked GitHub repository, i.e. copies someone made to work on or extend ' +
      'the code.',
  },
  githubContributions: {
    label: 'GitHub contributions (non-owner)',
    formula: 'commits + issues + pull requests + reviews, by people other than the repo owner',
    description:
      'Total interactions by outside contributors. Owner activity is excluded on purpose: the ' +
      'number should measure community engagement, not your own commits.',
  },
  githubLastUpdated: {
    label: 'Last updated',
    formula: 'value = most recent push to the repository',
    description:
      'When the repository last received a push. A quiet repo is not necessarily abandoned — ' +
      'compare it with the release history.',
  },
  githubContributors: {
    label: 'Contributors',
    formula: 'count = distinct committer accounts in /stats/contributors (bots excluded, owner included)',
    description:
      'How many people have committed to the repository. The owner is included because this ' +
      'answers "how many people worked on this code", unlike the contributions counter, which ' +
      'deliberately excludes the owner. Shown as "not reported" while GitHub is still computing ' +
      'the statistics or when the snapshot predates the field.',
  },
  githubContributorDistribution: {
    label: 'Contributions by contributor (active)',
    formula:
      'contributions = commits + issues + pull requests + reviews, per account (repository owner excluded)',
    description:
      'How the *work* splits across people: commits, issues, pull requests, and reviews. Only ' +
      'active engagement is counted here — stars and forks are passive signals and are shown ' +
      'in the supporters panel, so a single click can never outrank a day of work. The counts ' +
      'are all-time and come from the latest collector run; commits GitHub cannot attribute to ' +
      'an account are part of the total but have no row. The country is inferred from the ' +
      'free-text location on each profile, so it is a best effort rather than a fact.',
  },
  githubSupporterDistribution: {
    label: 'Stars and forks by supporter (passive)',
    formula:
      'support = stars + forks, per account (repository owner excluded; one star per account)',
    description:
      'How *interest* splits across people: who starred or forked the repository, and where they ' +
      'are from. A star is one click and a fork one copy, so these are passive signals and are ' +
      'never added to the contributions panel — the two panels keep separate totals and shares. ' +
      'When GitHub reports more stars or forks than the listed accounts add up to, the difference ' +
      'belongs to the owner or to accounts GitHub did not return, and the panel says so.',
  },
  githubStarsAdded: {
    label: 'Stars added in range',
    formula: 'added = stars at the latest sample − stars on the first sample of the range',
    description:
      'How many stars the repository gained inside the selected range, measured between the ' +
      'collected snapshots rather than from wall-clock time.',
  },
  githubStarsPerInstall: {
    label: 'Stars per 1,000 installs',
    formula: 'ratio = stars / installs × 1000',
    description:
      'Stars per thousand Marketplace installs. A high ratio means the repository attracts ' +
      'attention relative to downloads; a low ratio means people install without ever visiting ' +
      'the code. Both numbers are all-time totals, so the ratio moves slowly.',
  },
  githubCorrelation: {
    label: 'Stars vs installs correlation',
    formula: 'r = Σ((x − x̄)(y − ȳ)) / √(Σ(x − x̄)² × Σ(y − ȳ)²) over paired ISO weeks',
    description:
      'How closely weekly star gains move with weekly install gains, from −1 to +1. It is ' +
      'computed only on weeks both channels observed, never on fewer than six of them, and it ' +
      'says nothing about direction of cause. A single influential week can dominate a short ' +
      'sample, which is why the sample size is always shown next to it.',
  },
  githubLagCorrelation: {
    label: 'Star-lead lag analysis',
    formula: 'r(lag) = corr(stars[t − lag], installs[t]) for lag ∈ [0, 8] weeks',
    description:
      'Which delay best explains the relationship: does a star spike show up in installs the ' +
      'same week, or weeks later? Each lag needs at least eight paired weekly buckets before a ' +
      'coefficient is reported, and the strongest lag is only ever one of eight explored, so ' +
      'treat the winner as a hypothesis rather than a finding.',
  },
  githubBurst: {
    label: 'Contribution burst',
    formula: 'z = (weekly value − mean) / max(σ, 1), per channel',
    description:
      'Normalized weekly deltas of installs, stars, commits and total contributions, drawn on ' +
      'one scale so a burst in one channel is comparable with a burst in another. Raw values ' +
      'are in the tooltip; releases are counted on their own axis because a release count and a ' +
      'star count are not the same magnitude.',
  },
  githubRepoHealth: {
    label: 'Repository health',
    formula: 'stars/forks ratio · stars per 1,000 installs · contributor count',
    description:
      'A quick read on the repository behind the extension: how much attention stars and forks ' +
      'represent relative to installs, and how many people have committed. It is context, not a ' +
      'score — a small repository with no forks is not unhealthy.',
  },
  trackingStarted: {
    label: 'Tracking started',
    description:
      'Date of the first sample this project ever collected for the extension. Every "since ' +
      'tracking started" delta is measured against it.',
  },
  // ---------------------------------------------------------------------------
  // Growth measures
  // ---------------------------------------------------------------------------
  growth30d: {
    label: '30-day growth',
    formula: 'growth = (installs_now − installs_30d_ago) / installs_30d_ago',
    description:
      'Relative install growth over the last 30 days. The earlier value is the last snapshot ' +
      'collected at or before "30 days before the latest sample", so the window never shifts ' +
      'when the collector pauses.',
  },
  installsPerDay: {
    label: 'Installs / day',
    formula: 'installs/day = (installs_now − installs_30d_ago) / 30',
    description:
      'Mean daily Marketplace install growth over the last 30 days. Pauses in collection are ' +
      'part of the 30 days, so a partial window reads lower rather than inflated.',
  },
  acceleration: {
    label: 'Acceleration',
    formula: 'acceleration = installs/day(last 30 days) − installs/day(the 30 days before)',
    description:
      'Change in the daily install rate between two adjacent 30-day windows. Positive means ' +
      'growth is speeding up, negative means it is slowing down. Units are installs/day.',
  },
  momentum: {
    label: 'Momentum',
    formula: 'score = 0.5 × normalized velocity + 0.3 × normalized acceleration + 0.2 × recency',
    description:
      'A composite growth score. Velocity and acceleration are averaged over the last 7 ' +
      'intervals and normalized to the series\' own maximum; recency decays linearly and ' +
      'reaches zero once the latest sample is 30 days old. The signed result is mapped onto ' +
      '0–100 (50 = flat) for display.',
  },
  dataFreshness: {
    label: 'Data freshness',
    formula: 'component = max(0, 1 - hours since the latest collected sample / 48)',
    description:
      'How recently the collector ran. It reaches 0 once the newest sample is 48 hours old, so a ' +
      'stale feed drags the health score down instead of silently freezing it.',
  },
  momentumScore: {
    label: 'Momentum score',
    formula: 'display = (signed momentum + 1) × 50, clamped to 0–100',
    description:
      'The same momentum signal on the displayed 0–100 scale, where 50 is flat, 60+ is growing ' +
      'and 80+ is explosive growth. Color bands: 0–33 red, 34–66 yellow, 67–100 green.',
  },
  healthScore: {
    label: 'Health score',
    formula:
      'score = 100 × Σ (weight × component); weights = velocity 0.30, acceleration 0.20, ' +
      'rating 0.15, release cadence 0.15, community 0.10, data freshness 0.10',
    description:
      'A 0–100 composite of growth, quality, community and data freshness. Velocity and ' +
      'community are measured against the extension\'s own 75th percentile, so the score never ' +
      'depends on which other extensions are tracked. Bands: ≥80 Excellent, ≥65 Healthy, ≥45 ' +
      'Stable, ≥25 At risk, else Declining.',
  },

  // ---------------------------------------------------------------------------
  // Velocity / acceleration shown on charts and badges
  // ---------------------------------------------------------------------------
  velocity: {
    label: 'Velocity',
    formula: 'velocityₜ = installsₜ − installsₜ₋₁',
    description:
      'Installs gained between two consecutive collected samples — one bar per interval. ' +
      'Green bars gained installs, red bars lost them. The x-axis uses the real time between ' +
      'samples, and the sign flips when a registry corrects a count downward.',
  },
  velocityPerHour: {
    label: 'Current velocity',
    formula:
      'velocity = (installsₜ − installsₜ₋₁) / Δhours, divided by the largest |velocity| in the series',
    description:
      'Installs gained per hour during the most recent collection interval, expressed relative ' +
      'to the extension\'s fastest interval (1.0 = the fastest observed rate). Read it as a ' +
      'relative speed rather than an absolute install count; acceleration, momentum and the ' +
      'projection carry the absolute magnitudes.',
  },
  accelerationPerInterval: {
    label: 'Acceleration',
    formula: 'accelerationₜ = velocityₜ − velocityₜ₋₁',
    description:
      'Change in velocity between consecutive intervals: positive means installs are arriving ' +
      'faster than in the previous interval, negative means the pace is dropping.',
  },

  // ---------------------------------------------------------------------------
  // Projections
  // ---------------------------------------------------------------------------
  projection: {
    label: 'Projection',
    formula: 'linear: y = m·x + b, fitted to the selected range and extrapolated',
    description:
      'Where the install count lands at the end of the chosen horizon if the current trend ' +
      'continues unchanged. A projection is a straight-line continuation of collected data, ' +
      'not a forecast of future releases or marketing.',
  },
  projectionExponential: {
    label: 'Exponential projection',
    formula: 'exponential: y = a·e^(b·x), fitted to the selected range and extrapolated',
    description:
      'A compounding continuation of the same data. Compare it with the linear model: when ' +
      'the two diverge strongly, recent growth is not steady and neither line is reliable for ' +
      'long horizons.',
  },
  projectionConfidence: {
    label: 'R² (confidence)',
    formula: 'R² = 1 − SS_residual / SS_total',
    description:
      'How much of the observed install variation the fitted model explains, from 0 to 1. 1.0 ' +
      'means the samples sit exactly on the line; below ~0.5 the history is too noisy for the ' +
      'projection to be trusted.',
  },

  // ---------------------------------------------------------------------------
  // Forecasts (Phase 5)
  // ---------------------------------------------------------------------------
  forecastExpected: {
    label: 'Expected installs',
    formula: 'expected(t) = model.predict(last_sample_index + t / days_per_sample), clamped at 0',
    description:
      'Where the fitted model puts the install count at the end of the selected horizon. The ' +
      'prediction is a continuation of the collected trend, not a promise: read it together with ' +
      'the confidence band and the backtest error.',
  },
  forecastCone: {
    label: 'Forecast band',
    formula:
      'predictionSE(x) = se × √(1 + 1/n + (x − x̄)²/Sxx), band = expected ± z × predictionSE',
    description:
      'The shaded range a forecast could plausibly land in. It widens the further it reaches ' +
      'from the collected history and with the chosen confidence level (50 %, 80 %, or 95 %), ' +
      'and it never crosses zero. A wide band means the trend alone does not pin the future down.',
  },
  forecastConfidence: {
    label: 'Forecast confidence',
    formula: 'low when n < 14 or R² < 0.3, otherwise high',
    description:
      'Whether the forecast is trustworthy enough to act on. Fewer than 14 samples or an R² ' +
      'below 0.3 widens the band by 25 % and labels the forecast low confidence, because a short ' +
      'or noisy history cannot support a long extrapolation.',
  },
  forecastResidualError: {
    label: 'Residual standard error',
    formula: 'se = √(Σ(y − ŷ)² / (n − 2))',
    description:
      'The average distance between the collected samples and the fitted line, in installs. It ' +
      'sets the width of the confidence band, so a large value is the model telling you the ' +
      'history does not sit on the trend.',
  },
  forecastModel: {
    label: 'Forecast model',
    formula:
      'highest R² wins; linear wins when the R² gap to the best model is under 0.02',
    description:
      'Which curve the forecast is drawn from. Linear, exponential, and polynomial are all fitted ' +
      'to the same samples; linear is preferred on a near-tie because it is the most stable curve ' +
      'to extrapolate. The comparison table shows every model and why one was selected.',
  },
  forecastBacktest: {
    label: 'Backtest error',
    formula:
      'MAE = mean|actual − predicted| · MAPE = mean(|actual − predicted| / actual) on the last 30 days',
    description:
      'How wrong this model was on data it never saw: it is fitted on everything up to 30 days ' +
      'before the latest sample and then predicts those 30 days. Displayed only when there is ' +
      'enough history to make the comparison meaningful.',
  },
  goalTarget: {
    label: 'Install goal',
    formula: 'goal = { metric, target } stored per extension in the browser',
    description:
      'The install or download total you want to reach. Goals are saved locally for this ' +
      'extension only and are never uploaded — clearing browser data removes them.',
  },
  goalEta: {
    label: 'Estimated goal date',
    formula:
      'first day t ∈ [1, 730] where expected(t) ≥ target; best/worst use the upper/lower band',
    description:
      'When the forecast expects the target to be crossed, plus the optimistic and pessimistic ' +
      'dates from the confidence band. If the target is not reached within 24 months the goal is ' +
      'reported as not reachable instead of showing a date the data does not support.',
  },

  // ---------------------------------------------------------------------------
  // Milestones
  // ---------------------------------------------------------------------------
  milestoneProgress: {
    label: 'Milestone progress',
    formula: 'progress = latest installs / next target × 100',
    description:
      'How far the current install count is toward the next fixed target (100, 500, 1 000, ' +
      '5 000, 10 000, 25 000, 50 000). Targets are never skipped: the card always names the ' +
      'lowest unreached one.',
  },
  milestoneVelocity: {
    label: 'Time to reach a target',
    formula: 'days = interpolated crossing time − first collected sample',
    description:
      'How long each install target took to reach. The crossing time is interpolated between ' +
      'the two samples that bracket the target, so a 6-hour collection cadence does not make a ' +
      'milestone look hours late.',
  },

  // ---------------------------------------------------------------------------
  // Distribution / detection measures
  // ---------------------------------------------------------------------------
  sparkline: {
    label: 'Trend',
    formula: 'the last 14 Marketplace install values, min→max scaled',
    description:
      'Minimum-to-maximum scaled shape of the most recent install history. It shows the ' +
      'direction of the last two weeks only — read the value column for the magnitude.',
  },
  cohortInstalls: {
    label: 'Install cohort intensity',
    formula: 'quantile buckets of daily installs: 0 = no data, 1 ≤ p25, 2 ≤ p50, 3 ≤ p75, 4 > p75',
    description:
      'Installs gained per UTC day, colored by which quartile of the positive days they fall ' +
      'into. Quantiles (not value ÷ max) keep one extreme day from washing out the rest of the ' +
      'grid. Empty cells are days with no collected sample, never days with zero growth.',
  },
  installSpike: {
    label: 'Install spike',
    formula:
      'z = (day − trailing 30-day mean) / standard deviation, and day ≥ max(10, 2 × trailing mean)',
    description:
      'A day counts as a spike only when it clears both gates: a z-score of at least 2 and at ' +
      'least twice the trailing 30-day average (with an absolute floor of 10 installs). ' +
      'Requiring both keeps normal days on fast-growing extensions out of the list.',
  },
  growthFunnel: {
    label: 'Growth funnel',
    formula: 'bucket total = Marketplace installs gained + Open VSX downloads gained',
    description:
      'Additive channels stacked per week or month. GitHub stars and releases are drawn as ' +
      'separate signals and are never added to the stack, because installs caused by a release ' +
      'are already counted in the Marketplace numbers.',
  },

  dailyChannelGrowth: {
    label: 'Daily installs and downloads',
    formula: 'day = Marketplace installs gained + Open VSX downloads gained per UTC day',
    description:
      'Per-day growth derived from consecutive cumulative snapshots. Growth spanning a ' +
      'collector gap is spread evenly across the days it covers, and downward marketplace ' +
      'corrections are clamped to zero. The Open VSX downloads line appears only once the ' +
      'registry has at least two collected samples; it is a separate channel, so its scale is ' +
      'read from its own axis rather than added to the installs line.',
  },
  weeklyChannelGrowth: {
    label: 'Weekly installs and downloads',
    formula: 'week = Σ of the same daily gains inside one ISO week (Monday → Sunday, UTC)',
    description:
      'The daily installs and downloads series aggregated into ISO-8601 weeks. Because it sums ' +
      'the identical daily values, a week always equals the days it contains — a partial first ' +
      'or current week stays a partial total instead of being compared under a different ' +
      'definition. Release markers show which versions shipped inside the window.',
  },

  // ---------------------------------------------------------------------------
  // Best / worst periods
  // ---------------------------------------------------------------------------
  bestPeriodDay: {
    label: 'Best day',
    formula:
      'argmax over fully observed UTC days of (Marketplace installs gained + Open VSX downloads gained)',
    description:
      'The single UTC day with the highest additive growth across the whole collected history. ' +
      'Daily gains are derived from consecutive snapshots, and growth spanning a collector gap is ' +
      'spread across the days it covers instead of landing on one day. Only fully observed days ' +
      'are ranked, so a half-collected current day can never win; ties resolve to the earlier day.',
  },
  bestPeriodWeek: {
    label: 'Best week',
    formula:
      'argmax over complete ISO weeks (Monday → Sunday) of (installs gained + downloads gained)',
    description:
      'The strongest complete ISO week in the collected history. Only weeks whose seven UTC days ' +
      'are fully covered by collected samples are ranked, so a partial first or current week can ' +
      'neither win nor lose a title. Ties resolve to the earlier week.',
  },
  worstPeriodWeek: {
    label: 'Worst week',
    formula:
      'argmin over complete ISO weeks (Monday → Sunday) of (installs gained + downloads gained)',
    description:
      'The weakest fully observed ISO week — the answer to "when did the extension grow least", ' +
      'not "when did it lose installs". Cumulative counters are clamped at zero, so a registry ' +
      'correction reads as a flat week rather than a negative one.',
  },
  releasePeriodHighlights: {
    label: 'Best and worst periods per release',
    formula:
      'best day over full days inside the release window; best/worst week over complete ISO weeks fully inside it',
    description:
      'The same extremes restricted to the span in which a version was the newest release — from ' +
      'its publish date to the next publish date, or to the latest collected sample for the ' +
      'current release. A release shorter than a complete ISO week is reported as having no ' +
      'complete week instead of being compared on a partial one.',
  },

  // ---------------------------------------------------------------------------
  // Release measures
  // ---------------------------------------------------------------------------
  releaseCount: {
    label: 'Releases',
    formula: 'count = versions present in the collected release history',
    description:
      'How many published versions the collector has recorded. It covers the whole tracked ' +
      'history, not only the selected range.',
  },
  releasesInRange: {
    label: 'Releases in range',
    formula: 'count = versions published inside the selected range',
    description:
      'Releases published within the selected range, measured back from the latest collected ' +
      'sample rather than from wall-clock time.',
  },
  releaseInterval: {
    label: 'Average release interval',
    formula: 'interval = (newest publish date − oldest publish date) / (releases − 1)',
    description:
      'Mean days between consecutive releases. Only completed intervals count: the open time ' +
      'since the newest release is never treated as an interval, so the number does not creep ' +
      'up while you simply have not shipped yet.',
  },
  releaseHiatus: {
    label: 'Longest hiatus',
    formula: 'hiatus = max(next publish date − previous publish date)',
    description:
      'The largest gap between two consecutive releases, with the versions and dates it spans. ' +
      'It marks the longest shipping silence in the recorded history.',
  },
  releaseInstallsAtRelease: {
    label: 'Installs at release',
    formula: "installsAtRelease = install snapshot at the version's publish date",
    description:
      'The install count recorded when the version shipped, used as the starting point for ' +
      'everything that version gained.',
  },
  releaseInstallsGained: {
    label: 'Installs gained',
    formula: 'installsGained = installs at window end − installs at release',
    description:
      'Installs gained while the version was the newest published release — from its publish ' +
      'date until the next release shipped (or until the latest collected sample for the ' +
      'current release). A superseded release keeps its frozen total.',
  },
  releaseDaysActive: {
    label: 'Days active',
    formula: 'daysElapsed = window end − publish date',
    description:
      'How many days the version was the newest release. For the current release the window ' +
      'stays open until the latest collected sample, never wall-clock time.',
  },
  releaseInstallsPerDay: {
    label: 'Installs / day (release)',
    formula: 'installsPerDay = installsGained / daysElapsed',
    description:
      "Average daily installs inside that release's own window. Because both terms use the " +
      'same window, a superseded release does not appear to slow down as time passes.',
  },
  releaseDownloadsPerDay: {
    label: 'Downloads / day (release)',
    formula: 'downloadsPerDay = (downloads at window end − downloads at release) / daysElapsed',
    description:
      'The same measurement for Open VSX downloads. Shown as N/A when the registry has no ' +
      'download snapshot for the window.',
  },
  bestRelease: {
    label: 'Best release',
    formula: 'argmax over releases of installsGained',
    description:
      'The version that gained the most installs while it was the newest release. Ties resolve ' +
      'to the earlier release.',
  },
  newestRelease: {
    label: 'Newest release',
    formula: 'installsPerDay of the most recently published version',
    description:
      'Daily install rate of the version that is newest right now, measured to the latest ' +
      'collected sample so it stays comparable with older releases.',
  },
  releaseFrequency: {
    label: 'Releases per month',
    formula: 'per month: count of versions published; line = mean interval ending that month',
    description:
      'Shipping cadence for the selected range. Months without a release stay visible as zero ' +
      'bars so real gaps are not compressed away; the line only averages completed intervals.',
  },
  releaseTimeline: {
    label: 'Release timeline',
    formula: 'window = [publish date, next publish date) — latest sample for the newest release',
    description:
      'One bar per version showing the span in which it was the active release, so any date ' +
      'can be mapped to the version that was live on it.',
  },
  releaseAdoption: {
    label: 'Release adoption',
    formula: 'gain(day d) = installs at (publish date + d) − installs at publish date',
    description:
      'Cumulative installs each release gained over the first days after shipping, cut off at ' +
      'the next release or at 90 days. Releases with fewer than three days of follow-up data ' +
      'are listed instead of drawn.',
  },
  releaseDrilldownHorizon: {
    label: 'Installs in the first N days',
    formula: 'gain = installs at (publish date + N) − installs at publish date',
    description:
      'Short-horizon impact of one release. Horizons the collected data does not cover are ' +
      'reported as "not enough follow-up data" instead of being extrapolated.',
  },
  releaseBaseline: {
    label: 'Baseline installs',
    formula:
      'recorded installs at the publish date (interpolated when the release fell between two runs)',
    description:
      "The install count the release's gains are measured from. It is never treated as zero: " +
      'an extension that already had installs keeps them.',
  },

  // ---------------------------------------------------------------------------
  // Monthly rollups
  // ---------------------------------------------------------------------------
  monthlyInstallsEndOfMonth: {
    label: 'Installs (end of month)',
    formula: 'value = last collected Marketplace install count in the month',
    description:
      'The install total as it stood at the end of the month. Compare consecutive rows to see ' +
      'growth; a single row on its own is just a snapshot.',
  },
  monthlyGained: {
    label: 'Gained',
    formula: 'gained = installs at month end − installs at the previous month end',
    description:
      'Installs gained during the month. The first tracked month shows +0 because there is no ' +
      'earlier month to subtract.',
  },
  monthlyTopDays: {
    label: 'Top install days',
    formula: 'the three UTC days with the highest daily install gain in the month',
    description:
      'The best days of the month. Daily gains are derived from the collected snapshots, and ' +
      'growth spanning a collector gap is spread evenly across the missing days.',
  },
  weekdayDistribution: {
    label: 'Weekday distribution',
    formula: 'share = weekday installs / month installs; bar = mean installs per occurrence',
    description:
      "Which days of the week bring installs. Bars compare the average per occurrence of each " +
      "weekday, the percentage is that weekday's share of the month's installs.",
  },
  dataPoints: {
    label: 'Data points',
    formula: 'count = collected samples whose timestamp falls in the month',
    description:
      "How many snapshots back this month's numbers. More samples mean a more reliable daily " +
      'breakdown; a low count means the month is sparsely covered.',
  },
  monthlyAvgRating: {
    label: 'Average rating (month)',
    formula: 'avg = mean of the collected Marketplace average ratings in the month',
    description:
      "The rating average across the month's snapshots. Zero means no rating data was " +
      'collected, not that the extension is rated zero.',
  },

  // ---------------------------------------------------------------------------
  // Benchmarks / comparisons
  // ---------------------------------------------------------------------------
  benchmarkCategory: {
    label: 'Benchmark category',
    formula:
      'category = primaryCategory (registry override) → Marketplace categories[0] → Uncategorized',
    description:
      'The category whose peers this extension is compared with. The registry override wins when set, so a misclassified extension can be corrected without touching code; every tracked extension joins its category on the next weekly collection.',
  },
  benchmarkInstallsPercentile: {
    label: 'Install percentile',
    formula:
      'percentile = (peers below + 0.5 × peers equal) / peers × 100, target included',
    description:
      'Where your install count sits inside the category peer set, from 0 to 100. The target extension is part of the set, so the percentile is a rank among these peers — not a claim about the whole Marketplace. The sample size is always shown next to it.',
  },
  benchmarkGrowthPercentile: {
    label: 'Growth percentile',
    formula:
      'growth = (installs now − installs at the window start) / installs at the window start; window ≤ 28 days',
    description:
      'Where your install growth sits inside the peer set. Growth needs two snapshots at least seven days apart; the window is the shorter of 28 days and the collected history. Peers without a baseline sample are excluded instead of being treated as 0 %.',
  },
  benchmarkRatingPercentile: {
    label: 'Rating percentile',
    formula: 'percentile of averageRating among peers with at least one rating',
    description:
      'Where your Marketplace star average sits inside the category. Unrated extensions are excluded from the peer values, and your own percentile is unavailable while the extension has no ratings — an absent rating is not a zero.',
  },
  benchmarkGithubPercentile: {
    label: 'GitHub stars percentile',
    formula: 'percentile of githubStars among peers that expose a GitHub repository',
    description:
      'Where your repository star count sits inside the category. Only peers whose Marketplace metadata links a GitHub repository are counted, and a failed lookup stores no stars rather than zero.',
  },
  benchmarkSampleSize: {
    label: 'Benchmark sample',
    formula: 'n = peers with a comparable value; category population from ResultCount/TotalCount',
    description:
      'How many peers back the percentiles, and how large the category is overall. Only the top 25 peers are stored, so a percentile describes the stored peer set, not every extension in the category. A single peer renders as n = 1 with a limited-peer note.',
  },
  benchmarkPositioning: {
    label: 'Positioning matrix',
    formula:
      'x = log10(max(1, installs)); y = growth % clamped to [−50, +200]; bubble = √ratingCount scaled 8–28 px',
    description:
      'A scatter of the category with your extension highlighted. Quadrants split at the category medians: Emerging (low installs, high growth), Rising Stars (high installs, high growth), Market Leaders (high installs, stable growth) and Declining (low installs, low growth). Points outside the growth range are marked off-scale rather than drawn as if they fit.',
  },
  benchmarkLeaderboard: {
    label: 'Growth leaderboard',
    formula: 'rank = position by installs within each weekly snapshot (1 = most installs)',
    description:
      'How the peer ranking changes across snapshots. The top 10 peers and your extension are drawn; the remainder is grouped as Other. Ranks are suppressed until two snapshots at least seven days apart exist, and a move of three or more places is highlighted.',
  },
  benchmarkPeerGrowth: {
    label: 'Peer growth',
    formula: 'growth = (latest installs − window-start installs) / window-start installs',
    description:
      'Install growth for one peer over the same common window used by the percentiles. A peer without an earlier snapshot shows "collecting" — the table never fills the cell with a fabricated rate.',
  },
  benchmarkQuality: {
    label: 'Benchmark data quality',
    formula: 'snapshot count · snapshot span · stored peers · category population',
    description:
      'How much history backs the benchmark numbers. One snapshot supports installs and ratings but not growth or ranking; 28 days of weekly snapshots fill the growth window. Low coverage (fewer than three peers) is called out instead of hidden.',
  },
  competitorComparison: {
    label: 'Competitor comparison',
    formula: 'diff = competitor value − your value (percent relative to your value)',
    description:
      'Your tracked numbers side by side with extensions you add by ID. A positive difference ' +
      'means the competitor is ahead; a negative one means you are ahead. Competitor values ' +
      'are read live from the Marketplace.',
  },
  averageMonthlyInstalls: {
    label: 'Avg / month',
    formula: 'avg/month = installs / months since the first tracked release or sample',
    description:
      'Roughly how many installs arrive per month across the whole tracked lifetime. It is a ' +
      'lifetime average, so a recent surge or slump moves it slowly.',
  },

  // ---------------------------------------------------------------------------
  // Portfolio
  // ---------------------------------------------------------------------------
  portfolioInstalls: {
    label: 'Total installs (portfolio)',
    formula: 'total = Σ latest Marketplace installs across displayed extensions',
    description:
      'The install base of every extension currently shown. Only displayed extensions are ' +
      'counted, so filtering the table changes this number.',
  },
  portfolioHealth: {
    label: 'Health distribution',
    formula: 'strong = extensions graded Excellent or Healthy, out of all displayed extensions',
    description:
      'How the displayed extensions spread across the five health bands. The value names the ' +
      'strong share; the tooltip lists the count in each band.',
  },
  fastestGrower: {
    label: 'Fastest grower',
    formula: 'argmax over displayed extensions of 30-day growth',
    description:
      'The extension with the highest 30-day relative install growth in the current selection.',
  },
  topMovers: {
    label: 'Top movers',
    formula:
      'rising: largest positive 30-day install gain · needs attention: negative growth or momentum',
    description:
      'The strongest and weakest extensions in the current selection. Growth is relative, so a ' +
      'large extension can gain more installs and still grow more slowly than a small one.',
  },

  // ---------------------------------------------------------------------------
  // Insights (Phase 8)
  // ---------------------------------------------------------------------------
  lifecycleStage: {
    label: 'Lifecycle stage',
    formula:
      'first matching rule of Discovery → Growth → Expansion → Maturity → Decline, using the 90-day ' +
      'install slope, acceleration, own P70 installs, daily-install variation and momentum',
    description:
      'Where the extension sits in its life, from Discovery to Decline. Rules are evaluated in a ' +
      'fixed order and the first match wins, so the same data always gives the same stage. Every ' +
      'stage ships with the evidence bullets behind it, and no stage is named with fewer than 30 ' +
      'days of history — the classifier says "unknown" instead.',
  },
  spikeInvestigation: {
    label: 'Spike investigation',
    formula:
      'releases/events within 7 days before the spike · weekly star-gain z ≥ 1.5 in the same week · ' +
      'active release window covering the spike day',
    description:
      'Each statistically unusual install day is matched against the signals that could explain it. ' +
      'The result is always worded as a "possible contributor", never as a cause: a release, an ' +
      'event or a star burst near a spike is a correlation in time, not proof. Every searched ' +
      'signal is listed, including the ones that found nothing.',
  },
  accelerationWaterfall: {
    label: 'Acceleration waterfall',
    formula:
      'delta = installsGained(last 30 days) − installsGained(previous 30 days); ' +
      'marketplace + openVsx + release + github + residual = delta',
    description:
      'Explains why the 30-day install gain changed. Marketplace installs and Open VSX downloads ' +
      'are measured; the release-window and star-driven bars are attribution estimates and are ' +
      'labelled as such. The residual is whatever the measured channels and the estimates do not ' +
      'account for, so the bars always add up to the delta. When the residual exceeds half of the ' +
      'delta the chart says "unexplained variance" instead of claiming a cause.',
  },
  dataQuality: {
    label: 'Data quality',
    formula:
      'score = 100 − 25 × critical checks − 10 × warning checks; checks: freshness, gaps, ' +
      'history length, Open VSX, GitHub, releases',
    description:
      'How much the collected data can support. A stale feed, collector gaps, a short history and ' +
      'missing channels each lower the score and name their consequence — a missing GitHub channel ' +
      'removes the community health component and the correlation analyses, not just a chart.',
  },
  insightFeed: {
    label: 'Insight feed',
    formula: 'all rules evaluated on every render, then sorted critical → high → medium → low',
    description:
      'Every deterministic rule that fired for this extension, most urgent first. Rules are pure ' +
      'functions of the collected data with thresholds in one frozen config object, so the feed can ' +
      'be reproduced exactly — no AI or network call is involved. When no rule fires, the engine ' +
      'emits a single "nothing notable" insight instead of an empty list.',
  },
} as const satisfies Record<string, MeasureDoc>;

/** Every measure that has a documented explanation. */
export type MeasureKey = keyof typeof MEASURE_DOCS;

/** Returns the documentation entry for one measure. */
export function measureDoc(key: MeasureKey): MeasureDoc {
  return MEASURE_DOCS[key];
}

/**
 * Flattens a measure into a single line for native `title` attributes, where a
 * rich popover is not practical (table headers, dense cells).
 */
export function measureTitle(key: MeasureKey): string {
  const doc: MeasureDoc = MEASURE_DOCS[key];
  return doc.formula
    ? `${doc.label} — ${doc.description} Formula: ${doc.formula}`
    : `${doc.label} — ${doc.description}`;
}
