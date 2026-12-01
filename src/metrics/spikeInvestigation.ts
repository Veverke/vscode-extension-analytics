import type { DataPoint, EventAnnotation, ReleaseEntry } from '../types/schema';
import { isoWeekKey, parseIsoDate } from '../utils/dateBuckets';
import { githubStarAccessor } from './dailyInstalls';
import { detectInstallSpikes, type InstallSpike } from './spikes';
import { mean, MS_PER_DAY } from './stats';
import { computeWeeklyDeltas } from './timeSeries';

/**
 * Install spike investigation (P0 §5.10, P8-02).
 *
 * A spike is a fact; its cause is a hypothesis. This module therefore only ever
 * reports **possible contributors** and lists every signal it searched — including
 * the ones that found nothing. "No candidate found" is a result, not a gap, and
 * the copy never claims causation.
 *
 * The spikes themselves come from `detectInstallSpikes` (Growth's detector), so
 * the two workspaces can never disagree about which days were unusual.
 */

/** Every threshold used by the investigation, in one place (P0 §5.11). */
export const SPIKE_INVESTIGATION_THRESHOLDS = Object.freeze({
  /** Releases and events are searched this many days **before** the spike. */
  windowDays: 7,
  /** Weekly star-gain z-score that counts as a burst. */
  starZScore: 1.5,
  /** Weekly buckets needed before a star z-score is trusted. */
  minStarWeeks: 3,
  /** How many spikes the investigation returns by default. */
  maxInvestigations: 5,
});

/** What kind of signal was searched / found. */
export type SpikeSignalKind = 'release' | 'event' | 'star-burst' | 'release-window';

/** One possible contributor to a spike. */
export interface SpikeCause {
  kind: SpikeSignalKind;
  /** Short label, e.g. `Release 1.4.0`. */
  label: string;
  /** Evidence sentence: how close it was and what it measured. */
  detail: string;
  /** Days between the cause and the spike (`0` = same day). */
  daysBefore: number;
  /** ISO timestamp of the cause (week start for a star burst). */
  occurredAt: string;
  /** Ranking weight in `(0, 1]`; closer and stronger signals rank higher. */
  strength: number;
}

/** One searched signal, always reported — even when nothing was found. */
export interface SpikeSignalSearch {
  kind: SpikeSignalKind;
  /** What was searched, e.g. `Releases within 7 days before`. */
  label: string;
  /** How many candidates this signal produced. */
  found: number;
  /** Explicit outcome, e.g. `None found.` */
  detail: string;
}

export interface SpikeInvestigation {
  spike: InstallSpike;
  /** Possible contributors, ranked by proximity then signal strength. */
  causes: SpikeCause[];
  /** Every searched signal, including those with no match. */
  searches: SpikeSignalSearch[];
  confidence: 'high' | 'medium' | 'low';
  /** Copy-safe verdict: always uses "possible contributor". */
  verdict: string;
}

export interface SpikeInvestigationResult {
  investigations: SpikeInvestigation[];
  /** True when the detector had too little history to run at all. */
  insufficientHistory: boolean;
  /** Spikes the detector found in the analyzed range (before limiting). */
  analyzedSpikes: number;
  analyzedDays: number;
  historyDays: number;
  /** Search window in days, so the UI copy never hardcodes it. */
  windowDays: number;
}

export interface SpikeInvestigationInput {
  data: readonly DataPoint[];
  releases?: readonly ReleaseEntry[];
  events?: readonly EventAnnotation[];
  /** Maximum investigations returned; defaults to the module threshold. */
  limit?: number;
}

const KIND_ORDER: readonly SpikeSignalKind[] = ['release', 'star-burst', 'release-window', 'event'];

const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatDay(ms: number): string {
  return DAY_FORMAT.format(ms);
}

function plural(count: number, singular: string): string {
  return `${count} ${count === 1 ? singular : `${singular}s`}`;
}

/** Weekly star-gain z-scores, keyed by ISO week. */
function weeklyStarZScores(
  data: readonly DataPoint[]
): Map<string, { z: number; value: number }> {
  const weekly = computeWeeklyDeltas(data, githubStarAccessor);
  if (weekly.length < SPIKE_INVESTIGATION_THRESHOLDS.minStarWeeks) return new Map();

  const values = weekly.map((point) => point.value);
  const average = mean(values);
  const variance = mean(values.map((value) => (value - average) ** 2));
  const deviation = Math.sqrt(Math.max(0, variance));
  // A perfectly flat star history has no outliers by definition.
  const denominator = Math.max(deviation, 1);

  return new Map(
    weekly.map((point) => [
      point.weekKey,
      { z: (point.value - average) / denominator, value: point.value },
    ])
  );
}

interface ReleaseWindow {
  version: string;
  startMs: number;
  endMs: number;
}

/** `[publish date, next publish date)` per release; the newest stays open. */
function buildReleaseWindows(releases: readonly ReleaseEntry[], asOfMs: number): ReleaseWindow[] {
  const dated = releases
    .map((release) => ({ release, ms: Date.parse(release.publishedAt) }))
    .filter((entry) => Number.isFinite(entry.ms))
    .sort((a, b) => a.ms - b.ms);

  return dated.map((entry, index) => ({
    version: entry.release.version,
    startMs: entry.ms,
    endMs: index + 1 < dated.length ? dated[index + 1].ms : Math.max(asOfMs, entry.ms),
  }));
}

function strengthFor(daysBefore: number): number {
  const window = SPIKE_INVESTIGATION_THRESHOLDS.windowDays;
  return Math.max(0.1, Math.min(1, 1 - daysBefore / window));
}

function rankCauses(causes: readonly SpikeCause[]): SpikeCause[] {
  return [...causes].sort(
    (a, b) =>
      a.daysBefore - b.daysBefore ||
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
      b.strength - a.strength
  );
}

function confidenceFor(causes: readonly SpikeCause[]): 'high' | 'medium' | 'low' {
  const kinds = new Set(causes.map((cause) => cause.kind));
  if (kinds.size >= 2) return 'high';
  return kinds.size === 1 ? 'medium' : 'low';
}

function verdictFor(causes: readonly SpikeCause[]): string {
  if (causes.length === 0) {
    return 'No possible contributor was found in the searched window — the spike may come from a Marketplace ranking change or an event that was never recorded.';
  }
  return `Possible contributor${causes.length === 1 ? '' : 's'}: ${causes
    .map((cause) => cause.label)
    .join(', ')}.`;
}


/** Searches every documented signal for one spike, recording "none found" too. */
function investigateOne(
  spike: InstallSpike,
  releases: readonly ReleaseEntry[],
  events: readonly EventAnnotation[],
  windows: readonly ReleaseWindow[],
  starScores: Map<string, { z: number; value: number }>
): SpikeInvestigation {
  const windowDays = SPIKE_INVESTIGATION_THRESHOLDS.windowDays;
  const spikeMs = parseIsoDate(spike.date);
  const windowStartMs = spikeMs - windowDays * MS_PER_DAY;
  const causes: SpikeCause[] = [];

  const releaseHits = releases
    .map((release) => ({ release, ms: Date.parse(release.publishedAt) }))
    .filter((entry) => Number.isFinite(entry.ms) && entry.ms >= windowStartMs && entry.ms <= spikeMs);

  for (const hit of releaseHits) {
    const daysBefore = Math.round((spikeMs - hit.ms) / MS_PER_DAY);
    causes.push({
      kind: 'release',
      label: `Release ${hit.release.version}`,
      detail: `Published ${formatDay(hit.ms)}, ${plural(daysBefore, 'day')} before the spike.`,
      daysBefore,
      occurredAt: new Date(hit.ms).toISOString(),
      strength: strengthFor(daysBefore),
    });
  }

  const eventHits = events
    .map((event) => ({ event, ms: Date.parse(event.ts) }))
    .filter((entry) => Number.isFinite(entry.ms) && entry.ms >= windowStartMs && entry.ms <= spikeMs);

  for (const hit of eventHits) {
    const daysBefore = Math.round((spikeMs - hit.ms) / MS_PER_DAY);
    causes.push({
      kind: 'event',
      label: hit.event.label,
      detail: `${hit.event.type} annotation on ${formatDay(hit.ms)}, ${plural(daysBefore, 'day')} before the spike.`,
      daysBefore,
      occurredAt: new Date(hit.ms).toISOString(),
      strength: strengthFor(daysBefore),
    });
  }

  const weekKey = isoWeekKey(spikeMs);
  const star = starScores.get(weekKey) ?? null;
  const starBurst =
    star !== null && star.z >= SPIKE_INVESTIGATION_THRESHOLDS.starZScore ? star : null;
  if (starBurst) {
    causes.push({
      kind: 'star-burst',
      label: 'GitHub star burst',
      detail: `+${Math.round(starBurst.value)} stars in the same week (z = ${starBurst.z.toFixed(1)}, threshold ${SPIKE_INVESTIGATION_THRESHOLDS.starZScore}).`,
      daysBefore: 0,
      occurredAt: new Date(spikeMs).toISOString(),
      strength: 1,
    });
  }

  const activeWindow = windows.find(
    (window) => spikeMs >= window.startMs && spikeMs < window.endMs
  );
  const listedAsRelease =
    activeWindow !== undefined &&
    causes.some(
      (cause) => cause.kind === 'release' && cause.label === `Release ${activeWindow.version}`
    );

  if (activeWindow && !listedAsRelease) {
    const daysBefore = Math.max(0, Math.round((spikeMs - activeWindow.startMs) / MS_PER_DAY));
    causes.push({
      kind: 'release-window',
      label: `Release ${activeWindow.version} was the newest version`,
      detail: `The spike falls inside the window in which ${activeWindow.version} was the active release (published ${formatDay(activeWindow.startMs)}).`,
      daysBefore,
      occurredAt: new Date(activeWindow.startMs).toISOString(),
      strength: strengthFor(daysBefore) * 0.8,
    });
  }

  const searches: SpikeSignalSearch[] = [
    {
      kind: 'release',
      label: `Releases published within ${windowDays} days before`,
      found: releaseHits.length,
      detail:
        releaseHits.length === 0
          ? 'None found.'
          : `${plural(releaseHits.length, 'release')} found.`,
    },
    {
      kind: 'event',
      label: `Events annotated within ${windowDays} days before`,
      found: eventHits.length,
      detail:
        eventHits.length === 0 ? 'None found.' : `${plural(eventHits.length, 'event')} found.`,
    },
    {
      kind: 'star-burst',
      label: `Weekly star-gain z-score ≥ ${SPIKE_INVESTIGATION_THRESHOLDS.starZScore} in the same week`,
      found: starBurst === null ? 0 : 1,
      detail:
        star === null
          ? `No comparable weekly star history (needs ${SPIKE_INVESTIGATION_THRESHOLDS.minStarWeeks} weeks).`
          : starBurst === null
            ? `z = ${star.z.toFixed(1)} — below the threshold.`
            : `z = ${star.z.toFixed(1)} — star burst in the same week.`,
    },
    {
      kind: 'release-window',
      label: 'An active release window covering the spike day',
      found: activeWindow ? 1 : 0,
      detail: activeWindow
        ? `Release ${activeWindow.version} was the newest version.`
        : 'None found.',
    },
  ];

  const ranked = rankCauses(causes);
  return {
    spike,
    causes: ranked,
    searches,
    confidence: confidenceFor(ranked),
    verdict: verdictFor(ranked),
  };
}


/**
 * Investigates the biggest install spikes inside the analyzed series.
 *
 * @param input - Series (already range-filtered by the caller), releases, events.
 */
export function investigateSpikes(input: SpikeInvestigationInput): SpikeInvestigationResult {
  const releases = input.releases ?? [];
  const events = input.events ?? [];
  const limit = Math.max(0, input.limit ?? SPIKE_INVESTIGATION_THRESHOLDS.maxInvestigations);
  const analysis = detectInstallSpikes({ data: input.data, releases, events });

  const lastSpike = analysis.spikes.length > 0 ? analysis.spikes[analysis.spikes.length - 1] : null;
  const latestPointMs =
    input.data.length > 0 ? Date.parse(input.data[input.data.length - 1].ts) : Number.NaN;
  const rawAsOfMs = lastSpike ? parseIsoDate(lastSpike.date) : latestPointMs;
  const asOfMs = Number.isFinite(rawAsOfMs) ? Math.max(rawAsOfMs, 0) : 0;

  const windows = buildReleaseWindows(releases, asOfMs);
  const starScores = weeklyStarZScores(input.data);

  const investigations = [...analysis.spikes]
    .sort((a, b) => b.installs - a.installs || a.date.localeCompare(b.date))
    .slice(0, limit)
    .map((spike) => investigateOne(spike, releases, events, windows, starScores));

  return {
    investigations,
    insufficientHistory: analysis.insufficientHistory,
    analyzedSpikes: analysis.spikes.length,
    analyzedDays: analysis.analyzedDays,
    historyDays: analysis.historyDays,
    windowDays: SPIKE_INVESTIGATION_THRESHOLDS.windowDays,
  };
}

