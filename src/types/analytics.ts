import type { MeasureKey } from '../metrics/measureDocs';

/**
 * Shared analytics view models.
 *
 * `src/types/schema.ts` describes *collected* data exactly as stored in the
 * per-extension JSON files under `data/`. This file describes *derived* view
 * models: the shapes that `src/metrics/*` returns and that components render.
 * Nothing here is persisted and nothing here is fetched.
 *
 * Phase 0 (P0-04) froze these shapes so Phase 1 (routes, layout context,
 * `RangePicker`) and Phase 2 (`computeHealthScore`, `KpiStrip`, `InsightList`)
 * can be implemented against a reviewed contract. Formula thresholds that
 * produce these values live in `docs/decisions/p0-discovery-and-decisions.md`
 * (§5) — not in this file.
 */

/** Time-range keys accepted by `?range=` and rendered by `RangePicker`. */
export type RangeKey = '7d' | '30d' | '90d' | '180d' | 'all';

/**
 * One option of `RangePicker`. `days` is `null` for the open-ended "all"
 * range. Shared by `src/utils/range.ts` and the picker component so the
 * option list is defined exactly once.
 */
export interface RangeOption {
  key: RangeKey;
  /** Short button label, e.g. `30D`. */
  label: string;
  /** Window length in days; `null` means "all collected history". */
  days: number | null;
}

/** Health bands. Thresholds: >= 80 excellent, 65 healthy, 45 stable, 25 at-risk, else declining. */
export type HealthGrade =
  | 'excellent'
  | 'healthy'
  | 'stable'
  | 'at-risk'
  | 'declining';

/**
 * Confidence of a derived score.
 * `preliminary` means "not enough history yet" (fewer than 14 data points or no
 * complete 30-day window); the UI must label it instead of presenting it as fact.
 */
export type HealthConfidence = 'high' | 'medium' | 'low' | 'preliminary';

/** One weighted contributor to `HealthScore.score`. */
export interface HealthComponent {
  key: string;
  label: string;
  /** Normalized component score in [0, 1]. */
  score: number;
  /** Weight used by the weighted sum; component weights sum to 1. */
  weight: number;
}

/** 0–100 composite health score with grade, explainability, and confidence. */
export interface HealthScore {
  /** 0–100 composite score. */
  score: number;
  grade: HealthGrade;
  components: HealthComponent[];
  confidence: HealthConfidence;
  /** One-line, human-readable reason for the score (also lists fallbacks used). */
  explanation: string;
  /**
   * True when there are fewer than 14 samples or no complete 30-day window.
   * Appended by Phase 2 (P2-01) so the UI can show "Preliminary — more history
   * needed" without re-deriving the rule; `confidence` is `preliminary` exactly
   * when this is true.
   */
  insufficientData: boolean;
}

export type KpiDeltaTone = 'positive' | 'negative' | 'neutral';

/** One KPI card. `value` and `delta` arrive pre-formatted for display. */
export interface Kpi {
  id: string;
  label: string;
  value: string;
  delta?: string;
  deltaTone?: KpiDeltaTone;
  tooltip?: string;
  /**
   * Documented measure behind the card (see `src/metrics/measureDocs.ts`).
   * When set, `KpiStrip` renders the explanation — what the number measures and
   * how it is computed — next to the label.
   */
  measure?: MeasureKey;
}

/** Milestone crossing for a fixed install target. */
export interface Milestone {
  target: number;
  reached: boolean;
  /** ISO 8601 crossing time, interpolated between the surrounding samples. */
  crossedAt?: string;
  /** Days from the first collected point to the crossing. */
  daysFromStart?: number;
  /** 0–100 progress toward `target`; 100 once reached. */
  progressPct: number;
}

export type InsightPriority = 'critical' | 'high' | 'medium' | 'low';

export type InsightCategory =
  | 'growth'
  | 'releases'
  | 'github'
  | 'benchmarks'
  | 'forecast'
  | 'data';

/** Deterministic, rule-based insight rendered by `InsightList` / `InsightCard`. */
export interface Insight {
  id: string;
  priority: InsightPriority;
  category: InsightCategory;
  title: string;
  description: string;
  /** Concrete numbers backing the insight; never a restatement of the title. */
  evidence: string;
  actionLabel?: string;
  actionHref?: string;
}

/**
 * Reference point for every derived metric: the latest collected sample, not
 * wall-clock time. A paused collector must not produce empty charts, and tests
 * must be able to inject a fixed clock so metric output is deterministic.
 */
export interface MetricClock {
  /** `DataPoint.ts` of the latest sample, used as "now". */
  asOf: string;
  /** Same instant as epoch milliseconds. */
  asOfMs: number;
  /** Hours between `asOf` and wall-clock time at render. */
  hoursSinceLatestPoint: number;
}
