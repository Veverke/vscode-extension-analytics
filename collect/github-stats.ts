import type { GitHubContributor, GitHubSnapshot } from '../src/types/schema.js';

interface GitHubRepoData {
  stargazers_count: number;
  forks_count: number;
  owner: { login: string };
}

interface GitHubContributorStats {
  total: number;
  /** `null` for anonymous commits GitHub cannot attribute to an account. */
  author: { login: string } | null;
  weeks: Array<{ w: number; a: number; d: number; c: number }>;
}

interface GitHubIssue {
  user: { login: string };
  pull_request?: unknown;
}

interface GitHubPullRequest {
  user: { login: string };
}

interface GitHubReview {
  user: { login: string };
}

interface GitHubPR {
  number: number;
  user: { login: string };
}

/** Request headers for the GitHub REST API (authenticated when a token exists). */
export function githubHeaders(githubToken: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  if (githubToken) {
    headers['Authorization'] = `Bearer ${githubToken}`;
  }
  return headers;
}

/**
 * Normalises a GitHub login for case-insensitive comparisons.
 */
function normalizeLogin(login: string | null | undefined): string {
  return (login ?? '').toLowerCase();
}

/**
 * Contributions of one account of a single kind, keyed by lower-cased login so
 * `TestOwner` and `testowner` never become two rows.
 */
interface LoginTally {
  /** Login with the casing of the first sighting, used for display. */
  login: string;
  count: number;
}

/** Adds `count` to the tally of `login`; anonymous logins are ignored. */
function addTally(
  tallies: Map<string, LoginTally>,
  login: string | null | undefined,
  count = 1
): void {
  const key = normalizeLogin(login);
  if (!key) return;
  const existing = tallies.get(key);
  if (existing) {
    existing.count += count;
  } else {
    tallies.set(key, { login: login as string, count });
  }
}

/** The numbers derived from a single `/stats/contributors` response. */
interface ContributorStats {
  /** All-time commits by everyone except the repository owner. */
  nonOwnerCommits: number;
  /**
   * Distinct non-bot committers, the repository owner included, or `null` when
   * GitHub is still computing the statistics (`202`).
   */
  contributors: number | null;
  /** Commits per account (bots included, anonymous commits excluded). */
  commitsByLogin: Map<string, LoginTally>;
}

/** One paginated count plus the same count split per author. */
interface LoginTotals {
  total: number;
  byLogin: Map<string, LoginTally>;
}

/**
 * Reads the contributor-stats endpoint once and derives both numbers from it.
 *
 * `202 Accepted` means GitHub is still computing the statistics of a busy
 * repository. That is not a failure: the snapshot omits the contributor count
 * instead of recording a misleading `0`, so the UI can say "not reported yet".
 */
async function fetchContributorStats(
  repoFullName: string,
  ownerLogin: string,
  githubToken: string
): Promise<ContributorStats> {
  const headers = githubHeaders(githubToken);
  const normalizedOwner = normalizeLogin(ownerLogin);
  const response = await fetch(
    `https://api.github.com/repos/${repoFullName}/stats/contributors`,
    { headers, signal: AbortSignal.timeout(30_000) }
  );

  const commitsByLogin = new Map<string, LoginTally>();

  if (!response.ok) {
    // 202 means GitHub is computing stats — treat as 0 for now
    if (response.status === 202) {
      return { nonOwnerCommits: 0, contributors: null, commitsByLogin };
    }
    throw new Error(
      `[github-stats] Failed to fetch contributor stats for ${repoFullName}: ${response.status}`
    );
  }

  const data = (await response.json()) as GitHubContributorStats[];
  if (!Array.isArray(data)) {
    return { nonOwnerCommits: 0, contributors: null, commitsByLogin };
  }

  const logins = new Set<string>();
  let nonOwnerCommits = 0;

  for (const contributor of data) {
    const login = normalizeLogin(contributor.author?.login);
    // Anonymous commits have no account to count, but they still count as commits.
    if (login && !isBotLogin(contributor.author?.login)) logins.add(login);
    addTally(commitsByLogin, contributor.author?.login, contributor.total || 0);
    if (login !== normalizedOwner) nonOwnerCommits += contributor.total || 0;
  }

  return { nonOwnerCommits, contributors: logins.size, commitsByLogin };
}

/**
 * Fetches the count of non-owner issues (excluding pull requests) both in total
 * and per author.
 * Searches for issues created by users other than the repo owner.
 */
async function fetchNonOwnerIssues(
  repoFullName: string,
  ownerLogin: string,
  githubToken: string
): Promise<LoginTotals> {
  const headers = githubHeaders(githubToken);
  const normalizedOwner = normalizeLogin(ownerLogin);
  const byLogin = new Map<string, LoginTally>();
  let total = 0;
  let page = 1;
  const perPage = 100;

  while (true) {
    const response = await fetch(
      `https://api.github.com/repos/${repoFullName}/issues?state=all&per_page=${perPage}&page=${page}&filter=all`,
      { headers, signal: AbortSignal.timeout(15_000) }
    );

    if (!response.ok) {
      throw new Error(
        `[github-stats] Failed to fetch issues for ${repoFullName}: ${response.status}`
      );
    }

    const issues = (await response.json()) as GitHubIssue[];
    if (!Array.isArray(issues) || issues.length === 0) break;

    // Count non-owner, non-PR issues
    for (const issue of issues) {
      if (normalizeLogin(issue.user?.login) === normalizedOwner || issue.pull_request) {
        continue;
      }
      total++;
      addTally(byLogin, issue.user?.login);
    }

    if (issues.length < perPage) break;
    page++;
  }

  return { total, byLogin };
}

/**
 * Fetches non-owner pull requests both in total and per author.
 */
async function fetchNonOwnerPRs(
  repoFullName: string,
  ownerLogin: string,
  githubToken: string
): Promise<LoginTotals> {
  const headers = githubHeaders(githubToken);
  const normalizedOwner = normalizeLogin(ownerLogin);
  const byLogin = new Map<string, LoginTally>();
  let total = 0;
  let page = 1;
  const perPage = 100;

  while (true) {
    const response = await fetch(
      `https://api.github.com/repos/${repoFullName}/pulls?state=all&per_page=${perPage}&page=${page}`,
      { headers, signal: AbortSignal.timeout(15_000) }
    );

    if (!response.ok) {
      throw new Error(
        `[github-stats] Failed to fetch PRs for ${repoFullName}: ${response.status}`
      );
    }

    const prs = (await response.json()) as GitHubPullRequest[];
    if (!Array.isArray(prs) || prs.length === 0) break;

    for (const pr of prs) {
      if (normalizeLogin(pr.user?.login) === normalizedOwner) continue;
      total++;
      addTally(byLogin, pr.user?.login);
    }

    if (prs.length < perPage) break;
    page++;
  }

  return { total, byLogin };
}

/**
 * Returns true if the login looks like a bot account (ends with [bot]).
 */
function isBotLogin(login: string | null | undefined): boolean {
  return (login ?? '').endsWith('[bot]');
}

/**
 * Upper bound on pages read from the stargazers and forks lists (100 accounts
 * per page).
 *
 * Contributions stay complete regardless: this cap only bounds the supporting
 * signals, so one viral repository cannot stall the collector for minutes.
 */
export const SOCIAL_LIST_PAGE_LIMIT = 20;

/** One paginated GitHub list endpoint read as per-account tallies. */
interface LoginListSource {
  /** Path below `/repos/{repo}/`, e.g. `stargazers`. */
  path: string;
  /** Login a list entry points at, or `null`/`undefined` when it names none. */
  loginOf: (entry: Record<string, unknown>) => string | null | undefined;
  /** Name used in the warning when a page cannot be read. */
  label: string;
}

/**
 * Tallies one paginated GitHub list endpoint per account.
 *
 * Stars and forks are supporting signals: a failure (rate limit, network,
 * timeout) is logged and ends the read with whatever was tallied so far,
 * because a scan that cannot read them must still return the contributions it
 * did read.
 */
async function fetchLoginTallies(
  repoFullName: string,
  githubToken: string,
  source: LoginListSource
): Promise<Map<string, LoginTally>> {
  const headers = githubHeaders(githubToken);
  const tallies = new Map<string, LoginTally>();
  const perPage = 100;

  for (let page = 1; page <= SOCIAL_LIST_PAGE_LIMIT; page++) {
    let entries: unknown[] = [];

    try {
      const response = await fetch(
        `https://api.github.com/repos/${repoFullName}/${source.path}?per_page=${perPage}&page=${page}`,
        { headers, signal: AbortSignal.timeout(15_000) }
      );

      if (!response.ok) {
        console.warn(
          `[github-stats] Failed to fetch ${source.label} for ${repoFullName}: ${response.status}`
        );
        break;
      }

      const payload = (await response.json()) as unknown;
      if (!Array.isArray(payload)) break;
      entries = payload;
    } catch (error) {
      console.warn(
        `[github-stats] Failed to fetch ${source.label} for ${repoFullName}: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
      break;
    }

    for (const entry of entries) {
      const record = (entry ?? {}) as Record<string, unknown>;
      addTally(tallies, source.loginOf(record));
    }

    if (entries.length < perPage) break;
  }

  return tallies;
}

/** Tallies who starred the repository; an account stars a repository once. */
async function fetchStargazers(
  repoFullName: string,
  githubToken: string
): Promise<Map<string, LoginTally>> {
  return fetchLoginTallies(repoFullName, githubToken, {
    path: 'stargazers',
    label: 'stargazers',
    loginOf: (entry) => (typeof entry.login === 'string' ? entry.login : null),
  });
}

/** Tallies forks per owning account; one account may have forked more than once. */
async function fetchForkOwners(
  repoFullName: string,
  githubToken: string
): Promise<Map<string, LoginTally>> {
  return fetchLoginTallies(repoFullName, githubToken, {
    path: 'forks',
    label: 'forks',
    loginOf: (entry) => {
      const owner = entry.owner as { login?: unknown } | undefined;
      return typeof owner?.login === 'string' ? owner.login : null;
    },
  });
}

/**
 * Fetches non-owner code reviews on pull requests both in total and per author.
 * Excludes reviews by the repo owner, bots, and self-reviews (PR author reviewing their own PR).
 */
async function fetchNonOwnerReviews(
  repoFullName: string,
  ownerLogin: string,
  githubToken: string
): Promise<LoginTotals> {
  const headers = githubHeaders(githubToken);
  const normalizedOwner = normalizeLogin(ownerLogin);
  const byLogin = new Map<string, LoginTally>();
  let total = 0;
  let page = 1;
  const perPage = 100;

  // First get all PRs
  while (true) {
    const prResponse = await fetch(
      `https://api.github.com/repos/${repoFullName}/pulls?state=all&per_page=${perPage}&page=${page}`,
      { headers, signal: AbortSignal.timeout(15_000) }
    );

    if (!prResponse.ok) break;

    const prs = (await prResponse.json()) as GitHubPR[];
    if (!Array.isArray(prs) || prs.length === 0) break;

    // For each PR, fetch reviews
    for (const pr of prs) {
      const normalizedPrAuthor = normalizeLogin(pr.user?.login);

      const reviewResponse = await fetch(
        `https://api.github.com/repos/${repoFullName}/pulls/${pr.number}/reviews?per_page=100`,
        { headers, signal: AbortSignal.timeout(15_000) }
      );

      if (!reviewResponse.ok) continue;

      const reviews = (await reviewResponse.json()) as GitHubReview[];
      if (!Array.isArray(reviews)) continue;

      for (const review of reviews) {
        const reviewer = normalizeLogin(review.user?.login);
        // Exclude: repo owner, bots, and self-reviews (PR author reviewing own PR)
        if (
          reviewer !== normalizedOwner &&
          reviewer !== normalizedPrAuthor &&
          !isBotLogin(review.user?.login)
        ) {
          total++;
          addTally(byLogin, review.user?.login);
        }
      }
    }

    if (prs.length < perPage) break;
    page++;
  }

  return { total, byLogin };
}

/** Result of one GitHub activity scan. */
export interface GitHubActivityResult {
  /** The aggregate snapshot appended to the time series. */
  snapshot: GitHubSnapshot;
  /**
   * Non-owner people, busiest first, with their per-kind counts and (when they
   * starred or forked) their support. Accounts that only starred or forked are
   * listed as well.
   */
  contributors: GitHubContributor[];
}

/**
 * Combines the per-list tallies into one row per person.
 *
 * The repository owner is dropped so the panel reconciles with the
 * `contributions` metric (which deliberately excludes owner activity), and
 * case-variant logins collapse into one row. Accounts that only starred or
 * forked keep a row too: support is a different kind of engagement, not noise.
 */
function mergeContributors(input: {
  ownerLogin: string;
  commits: Map<string, LoginTally>;
  issues: Map<string, LoginTally>;
  prs: Map<string, LoginTally>;
  reviews: Map<string, LoginTally>;
  stars: Map<string, LoginTally>;
  forks: Map<string, LoginTally>;
}): GitHubContributor[] {
  const owner = normalizeLogin(input.ownerLogin);
  const rows = new Map<string, GitHubContributor>();

  const rowFor = (login: string): GitHubContributor | null => {
    const key = normalizeLogin(login);
    if (!key || key === owner) return null;
    let row = rows.get(key);
    if (!row) {
      row = { login, commits: 0, issues: 0, prs: 0, reviews: 0, contributions: 0 };
      rows.set(key, row);
    }
    return row;
  };

  for (const tally of input.commits.values()) {
    const row = rowFor(tally.login);
    if (row) row.commits = tally.count;
  }
  for (const tally of input.issues.values()) {
    const row = rowFor(tally.login);
    if (row) row.issues = tally.count;
  }
  for (const tally of input.prs.values()) {
    const row = rowFor(tally.login);
    if (row) row.prs = tally.count;
  }
  for (const tally of input.reviews.values()) {
    const row = rowFor(tally.login);
    if (row) row.reviews = tally.count;
  }
  // Support is stored only when it happened: these tallies are built from the
  // star and fork lists, so a supporter always carries at least one.
  for (const tally of input.stars.values()) {
    const row = rowFor(tally.login);
    if (row) row.stars = tally.count;
  }
  for (const tally of input.forks.values()) {
    const row = rowFor(tally.login);
    if (row) row.forks = tally.count;
  }

  for (const row of rows.values()) {
    row.contributions = row.commits + row.issues + row.prs + row.reviews;
    if (isBotLogin(row.login)) row.isBot = true;
  }

  return [...rows.values()].sort(
    (a, b) =>
      interactionsOf(b) - interactionsOf(a) ||
      b.contributions - a.contributions ||
      a.login.localeCompare(b.login)
  );
}

/** Everything a person did with the repository: activity plus support. */
function interactionsOf(row: GitHubContributor): number {
  return row.contributions + (row.stars ?? 0) + (row.forks ?? 0);
}

/**
 * Fetches everything the GitHub workspace needs in one pass: the aggregate
 * snapshot (stars, forks, composites) and the per-person counts.
 *
 * Contributions is a composite metric: non-owner commits + non-owner issues +
 * non-owner PRs + non-owner code reviews. Stars and forks are read per account
 * as well, so the contributor panel can show support next to activity.
 *
 * @param repoFullName - Full repository name (e.g. "Veverke/ChatWizard")
 * @param githubToken - GitHub personal access token (optional, for higher rate limits)
 */
export async function fetchGitHubActivity(
  repoFullName: string,
  githubToken: string
): Promise<GitHubActivityResult> {
  const headers = githubHeaders(githubToken);

  // Fetch repo info for stars, forks, and owner
  const repoResponse = await fetch(
    `https://api.github.com/repos/${repoFullName}`,
    { headers, signal: AbortSignal.timeout(15_000) }
  );

  if (!repoResponse.ok) {
    throw new Error(
      `[github-stats] Failed to fetch repo ${repoFullName}: ${repoResponse.status}`
    );
  }

  const repoData = (await repoResponse.json()) as GitHubRepoData;

  // Get repo owner to filter out owner contributions
  const owner = repoData.owner.login;

  // Fetch contribution components and the supporting per-account signals in
  // parallel. The star and fork lists never reject: they degrade to an empty
  // tally so the contributions of the same run survive.
  const [contributorStats, issues, prs, reviews, stars, forks] = await Promise.all([
    fetchContributorStats(repoFullName, owner, githubToken),
    fetchNonOwnerIssues(repoFullName, owner, githubToken),
    fetchNonOwnerPRs(repoFullName, owner, githubToken),
    fetchNonOwnerReviews(repoFullName, owner, githubToken),
    fetchStargazers(repoFullName, githubToken),
    fetchForkOwners(repoFullName, githubToken),
  ]);

  const { nonOwnerCommits: commits, contributors } = contributorStats;

  return {
    snapshot: {
      stars: repoData.stargazers_count,
      forks: repoData.forks_count,
      contributions: commits + issues.total + prs.total + reviews.total,
      contributionsBreakdown: {
        commits,
        issues: issues.total,
        prs: prs.total,
        reviews: reviews.total,
      },
      // Omitted (not zeroed) while GitHub computes the statistics.
      ...(contributors === null ? {} : { contributors }),
    },
    contributors: mergeContributors({
      ownerLogin: owner,
      commits: contributorStats.commitsByLogin,
      issues: issues.byLogin,
      prs: prs.byLogin,
      reviews: reviews.byLogin,
      stars,
      forks,
    }),
  };
}

/**
 * Fetches GitHub stats (stars, forks, contributions) for a given repository.
 * Thin wrapper over {@link fetchGitHubActivity} for callers that do not need
 * the per-contributor breakdown.
 *
 * @param repoFullName - Full repository name (e.g. "Veverke/ChatWizard")
 * @param githubToken - GitHub personal access token (optional, for higher rate limits)
 */
export async function fetchGitHubStats(
  repoFullName: string,
  githubToken: string
): Promise<GitHubSnapshot> {
  return (await fetchGitHubActivity(repoFullName, githubToken)).snapshot;
}