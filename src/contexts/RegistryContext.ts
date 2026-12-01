import { createContext, useContext } from 'react';
import type { ExtensionEntry } from '../types/schema';

/**
 * Registry context (P9-02).
 *
 * The registry (`data/extensions.json`) is fetched exactly once, by `App`, and
 * published here as two views so nobody has to fetch it again:
 *
 * - `all` — every tracked extension. Workspace deep links resolve against it,
 *   so `/extension/<id>/growth` works for any tracked extension and not only
 *   for the ones requested by the current session user.
 * - `scoped` — the subset requested by the current user (`requestedBy`), which
 *   is what the portfolio and the sidebar show.
 *
 * Before this context existed the same file was fetched three times per session
 * (App, the portfolio page, and the workspace layout).
 */
export interface RegistryValue {
  scoped: ExtensionEntry[];
  all: ExtensionEntry[];
  loading: boolean;
  error: string | null;
}

/** Safe default so a component can render outside the provider (e.g. a test). */
export const EMPTY_REGISTRY: RegistryValue = Object.freeze({
  scoped: [],
  all: [],
  loading: false,
  error: null,
});

export const RegistryContext = createContext<RegistryValue>(EMPTY_REGISTRY);

export function useRegistry(): RegistryValue {
  return useContext(RegistryContext);
}

/**
 * Filters a registry to the extensions a user requested.
 *
 * An absent username means "no session user yet" and returns the whole
 * registry; the match is trimmed and case-insensitive because `requestedBy` is
 * hand-edited in the registry file.
 */
export function filterRegistryForUser(
  all: readonly ExtensionEntry[],
  username?: string | null
): ExtensionEntry[] {
  if (!username || !username.trim()) return [...all];
  const wanted = username.trim().toLowerCase();
  return all.filter(
    (entry) => entry.requestedBy?.trim().toLowerCase() === wanted
  );
}
