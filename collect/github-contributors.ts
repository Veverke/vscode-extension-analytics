import type {
  GitHubContributor,
  GitHubContributorsSnapshot,
} from '../src/types/schema.js';
import { resolveCountry } from '../src/metrics/country.js';
import { githubHeaders } from './github-stats.js';

/**
 * Profile enrichment for the contributors panel.
 *
 * `github-stats.ts` knows who contributed (and who starred or forked), but not
 * who they are: a name, an avatar, and a country only exist on the GitHub *user*
 * profile. This module reads that profile once per person per collector run (the
 * token covers the extra requests), falls back to the values stored in the
 * previous `contributors.json` when a lookup fails, and derives the country from
 * the free-text `location` field.
 */

/** The public profile fields the contributors panel shows. */
export interface GitHubProfileFields {
  name?: string;
  /** Free-text location as the contributor wrote it. */
  location?: string;
  avatarUrl?: string;
  htmlUrl?: string;
}

/** Profile fields keyed by lower-cased login. */
export type GitHubProfileCache = Record<string, GitHubProfileFields>;

interface GitHubUserResponse {
  name?: string | null;
  location?: string | null;
  avatar_url?: string | null;
  html_url?: string | null;
}

/** Keeps only the truthy values, so stored JSON has no `null`s or empty strings. */
function compactFields(fields: GitHubProfileFields): GitHubProfileFields {
  const compact: GitHubProfileFields = {};
  if (fields.name) compact.name = fields.name;
  if (fields.location) compact.location = fields.location;
  if (fields.avatarUrl) compact.avatarUrl = fields.avatarUrl;
  if (fields.htmlUrl) compact.htmlUrl = fields.htmlUrl;
  return compact;
}

/**
 * Builds the profile cache from the previous contributors snapshot, so a failed
 * or rate-limited profile request never blanks a name or country that was
 * already known.
 */
export function buildProfileCache(
  snapshot: GitHubContributorsSnapshot | null | undefined
): GitHubProfileCache {
  const cache: GitHubProfileCache = {};
  for (const contributor of snapshot?.contributors ?? []) {
    if (!contributor.login) continue;
    const fields = compactFields({
      name: contributor.name,
      location: contributor.location,
      avatarUrl: contributor.avatarUrl,
      htmlUrl: contributor.htmlUrl,
    });
    if (Object.keys(fields).length > 0) {
      cache[contributor.login.toLowerCase()] = fields;
    }
  }
  return cache;
}

/**
 * Reads one public GitHub user profile.
 *
 * @returns The profile fields, or `null` when GitHub answers with an error
 * (deleted account, rate limit) — the caller keeps whatever the cache holds.
 */
export async function fetchGitHubProfile(
  login: string,
  githubToken: string
): Promise<GitHubProfileFields | null> {
  const response = await fetch(
    `https://api.github.com/users/${encodeURIComponent(login)}`,
    { headers: githubHeaders(githubToken), signal: AbortSignal.timeout(15_000) }
  );

  if (!response.ok) return null;

  const data = (await response.json()) as GitHubUserResponse;
  if (!data || typeof data !== 'object') return null;

  return compactFields({
    name: data.name ?? undefined,
    location: data.location ?? undefined,
    avatarUrl: data.avatar_url ?? undefined,
    htmlUrl: data.html_url ?? undefined,
  });
}

/** Profile lookup signature, injectable for tests. */
export type ProfileFetcher = (
  login: string,
  githubToken: string
) => Promise<GitHubProfileFields | null>;

/**
 * Cap on *fresh* profile lookups for supporters per run.
 *
 * Contributors are always re-read. An account that only starred or forked is a
 * different case: a star is one click, repositories can collect thousands of
 * them, and a name or location barely changes — so supporters are reused from
 * the previous snapshot and only the first {@link SUPPORTER_PROFILE_LIMIT}
 * unknown ones are looked up per run.
 */
export const SUPPORTER_PROFILE_LIMIT = 100;

export interface EnrichContributorsOptions {
  githubToken: string;
  /** Fields from the previous snapshot, used when a lookup fails. */
  cache?: GitHubProfileCache;
  /** Swappable lookup; defaults to {@link fetchGitHubProfile}. */
  fetchProfile?: ProfileFetcher;
  /**
   * How many supporter-only accounts may be looked up when the cache knows
   * nothing about them; defaults to {@link SUPPORTER_PROFILE_LIMIT}.
   */
  maxSupporterProfiles?: number;
  /** Receives warnings; defaults to no-op so tests stay quiet. */
  logger?: (message: string) => void;
}

/** True when the account did something on the repository besides supporting it. */
function isParticipant(contributor: GitHubContributor): boolean {
  return contributor.commits + contributor.issues + contributor.prs + contributor.reviews > 0;
}

/** Copies the profile (and the country derived from it) onto one contributor. */
function withProfile(
  contributor: GitHubContributor,
  profile: GitHubProfileFields | null
): GitHubContributor {
  const enriched: GitHubContributor = { ...contributor };
  if (profile?.name) enriched.name = profile.name;
  if (profile?.avatarUrl) enriched.avatarUrl = profile.avatarUrl;
  if (profile?.htmlUrl) enriched.htmlUrl = profile.htmlUrl;

  if (profile?.location) {
    enriched.location = profile.location;
    const country = resolveCountry(profile.location);
    if (country) {
      enriched.country = country.name;
      enriched.countryCode = country.code;
    }
  }

  return enriched;
}

/**
 * Adds name, avatar, location, and country to each contributor.
 *
 * Bots are skipped (GitHub gives them no location), profile requests run in
 * parallel, and a failed lookup falls back to the cached fields instead of
 * dropping the person. Supporters (accounts that only starred or forked) are
 * kept cheap: their cached profile is reused, and only a bounded number of
 * unknown ones is looked up per run.
 */
export async function enrichGitHubContributors(
  contributors: readonly GitHubContributor[],
  options: EnrichContributorsOptions
): Promise<GitHubContributor[]> {
  const cache = options.cache ?? {};
  const fetchProfile = options.fetchProfile ?? fetchGitHubProfile;
  const logger = options.logger ?? (() => undefined);
  const maxSupporterProfiles = Math.max(
    0,
    Math.trunc(options.maxSupporterProfiles ?? SUPPORTER_PROFILE_LIMIT)
  );
  let supporterLookups = 0;

  const profiles = await Promise.all(
    contributors.map(async (contributor) => {
      const cached = cache[contributor.login.toLowerCase()] ?? null;
      if (contributor.isBot) return cached;

      // A supporter's profile is stable, so the remainder of the budget goes to
      // the people who actually worked on the repository.
      if (!isParticipant(contributor)) {
        if (cached) return cached;
        if (supporterLookups >= maxSupporterProfiles) return null;
        supporterLookups += 1;
      }

      try {
        return (await fetchProfile(contributor.login, options.githubToken)) ?? cached;
      } catch (error) {
        logger(
          `[github-contributors] Profile lookup failed for ${contributor.login}: ${
            error instanceof Error ? error.message : String(error)
          }`
        );
        return cached;
      }
    })
  );

  return contributors.map((contributor, index) => withProfile(contributor, profiles[index]));
}

/** Wraps contributors into the `contributors.json` snapshot the UI loads. */
export function createContributorsSnapshot(
  repo: string,
  contributors: readonly GitHubContributor[],
  generatedAt: string
): GitHubContributorsSnapshot {
  return {
    generatedAt,
    repo,
    contributors: contributors.map((contributor) => ({ ...contributor })),
  };
}
