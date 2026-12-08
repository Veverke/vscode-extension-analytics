export interface MarketplaceSnapshot {
  installs: number;
  updates: number;
  averageRating: number | undefined;
  ratingCount: number;
  trendingWeekly: number;
  trendingMonthly: number;
}

export interface OpenVsxSnapshot {
  downloads: number;
  averageRating: number | null;
  ratingCount: number;
}

export interface GitHubContributionBreakdown {
  commits: number;
  issues: number;
  prs: number;
  reviews: number;
}

export interface GitHubSnapshot {
  stars: number;
  forks: number;
  /** Total contributions by non-owner contributors (PRs + commits + issues + reviews) */
  contributions: number;
  /** Breakdown of contributions by type */
  contributionsBreakdown?: GitHubContributionBreakdown;
  /**
   * Number of distinct people who committed to the repository (bots excluded,
   * the repository owner included — this mirrors GitHub's contributor graph).
   *
   * Optional because it is additive (P6-01): older snapshots predate the field,
   * and GitHub answers the contributor-stats endpoint with `202 Accepted` while
   * it computes them, in which case the collector omits the value instead of
   * recording a wrong zero.
   */
  contributors?: number;
}

/**
 * One person's all-time activity and support on the linked repository, captured
 * by the collector into `data/<namespace>/<name>/contributors.json`.
 *
 * Only accounts other than the repository owner are listed, so the counts here
 * reconcile with `GitHubSnapshot.contributions`. Commits GitHub cannot attribute
 * to an account are part of that total but have no row here.
 *
 * A row is not necessarily a contributor: someone who only starred or forked the
 * repository is listed too, with zero contributions and a `stars`/`forks` count.
 */
export interface GitHubContributor {
  /** GitHub login exactly as the API reports it (display casing). */
  login: string;
  /** Display name from the contributor's public GitHub profile. */
  name?: string;
  avatarUrl?: string;
  htmlUrl?: string;
  /** Free-text location the contributor set on their GitHub profile. */
  location?: string;
  /** Country name inferred from `location`; absent when it cannot be inferred. */
  country?: string;
  /** ISO 3166-1 alpha-2 code of `country`. */
  countryCode?: string;
  /** True for bot accounts (GitHub logins ending in `[bot]`). */
  isBot?: boolean;
  /** Non-owner commits authored by this account. */
  commits: number;
  /** Non-owner issues (pull requests excluded) opened by this account. */
  issues: number;
  /** Non-owner pull requests opened by this account. */
  prs: number;
  /** Reviews this account left on other people's pull requests. */
  reviews: number;
  /**
   * Times this account starred the repository (0 or 1: GitHub lets an account
   * star a repository once).
   *
   * Optional because it is additive: snapshots written before stars and forks
   * were attributed per account do not have it, and the collector omits a zero
   * instead of writing it.
   */
  stars?: number;
  /** Forks this account created; optional for the same reason as `stars`. */
  forks?: number;
  /** `commits + issues + prs + reviews` — the activity composite, no support. */
  contributions: number;
}

/**
 * `data/<namespace>/<name>/contributors.json`.
 *
 * One current snapshot (rewritten on every collector run), unlike the
 * append-only time series: who contributed is a fact about the repository, not
 * a per-sample measurement.
 */
export interface GitHubContributorsSnapshot {
  /** ISO 8601 capture timestamp (UTC). */
  generatedAt: string;
  /** Repository full name the counts describe (`owner/name`). */
  repo: string;
  /**
   * Non-owner people, busiest first: contributors and accounts that only
   * starred or forked the repository.
   */
  contributors: GitHubContributor[];
}

export interface DataPoint {
  ts: string;
  marketplace: MarketplaceSnapshot;
  openVsx: OpenVsxSnapshot | null;
  github: GitHubSnapshot | null;
}

export interface ExtensionEntry {
  id: string;
  namespace: string;
  name: string;
  displayName: string;
  githubRepo: string;
  trackedSince: string;
  /** GitHub username of the person who requested tracking (optional for legacy entries). */
  requestedBy?: string;
  /**
   * Marketplace categories/tags, populated by the collector when available.
   * Optional and additive: legacy entries keep working without it.
   */
  categories?: string[];
  /**
   * Primary category used for benchmark grouping. Optional registry override:
   * when set it wins over `categories[0]` (see `resolvePrimaryCategory`).
   */
  primaryCategory?: string;
  /** Marketplace publisher display name, if fetched. */
  publisher?: string;
}

export type ExtensionRegistry = ExtensionEntry[];

export interface ReleaseEntry {
  version: string;
  publishedAt: string; // ISO 8601
  installsAtRelease: number; // marketplace.installs at time of fetch (approximation)
  /** Open VSX downloads at time of first detection (approximation), or null if the extension isn't on Open VSX. */
  downloadsAtRelease?: number | null;
  changelog?: string; // not available from API — left empty, filled manually
}

export interface EventAnnotation {
  ts: string; // ISO 8601
  label: string; // e.g. "Blog post on Dev.to"
  type: 'release' | 'marketing' | 'blog' | 'social' | 'other';
  url?: string;
}

export interface MonthlyRollup {
  yearMonth: string; // "2026-05"
  installsEndOfMonth: number;
  installsGained: number;
  avgRating: number;
  ratingCountEndOfMonth: number;
  openVsxDownloadsEndOfMonth: number;
  dataPointsInMonth: number;
  /** GitHub stars at end of month */
  starsEndOfMonth: number;
  /** GitHub forks at end of month */
  forksEndOfMonth: number;
  /** GitHub contributions at end of month */
  contributionsEndOfMonth: number;
}

export interface CompetitorEntry {
  id: string;          // "ms-python.python"
  displayName: string; // fetched from API
  data: DataPoint[];   // single data point with current stats
  releases: ReleaseEntry[];
}

/**
 * One extension inside a benchmark snapshot.
 *
 * `averageRating` and `githubStars` are nullable because "not rated" and "no
 * repository" are different facts from zero, and the workspace must say
 * "collecting history" instead of drawing a zero (P0 §2.5, §5.8).
 */
export interface BenchmarkPeer {
  id: string;
  displayName: string;
  installs: number;
  averageRating: number | null;
  ratingCount: number;
  githubStars: number | null;
  githubRepo?: string;
  /** Categories reported by the Marketplace at capture time. */
  categories?: string[];
  /** Newest Marketplace publish timestamp observed at capture time. */
  lastUpdated?: string;
}

/**
 * One weekly category snapshot. Files under `data/benchmarks/<slug>.json` are
 * arrays of these, append-only and pruned to 52 weeks (P0 §2.3, §7.2).
 */
export interface BenchmarkSnapshot {
  /** ISO 8601 capture timestamp (UTC). */
  capturedAt: string;
  category?: string;
  /** Category population (`ResultCount/TotalCount`), when reported. */
  population?: number;
  peers: BenchmarkPeer[];
}

/** One category row of `data/benchmarks/index.json`. */
export interface BenchmarkIndexEntry {
  category: string;
  slug: string;
  /** File name relative to `data/benchmarks/`, e.g. `ai.json`. */
  file: string;
  /** Category population at the latest capture, when reported. */
  population?: number;
  /** Peers stored in the latest snapshot (top 25 + tracked targets). */
  peerCount: number;
  firstCapturedAt: string;
  lastCapturedAt: string;
  snapshotCount: number;
  /** True when fewer than three peers were found (P0 §7.3). */
  lowCoverage?: boolean;
}

/** `data/benchmarks/index.json`. */
export interface BenchmarkIndex {
  generatedAt: string;
  categories: BenchmarkIndexEntry[];
}
