import {
  MOMENTUM_BAND_LABELS,
  MOMENTUM_BAND_ORDER,
  type MomentumGaugeValue,
} from '../../metrics/momentumGauge';
import MeasureTooltip from '../annotations/MeasureTooltip';

interface Props {
  momentum: MomentumGaugeValue;
  /** Optional tooltip: how the score is built. */
  tooltip?: string;
}

const FORMULA_HINT =
  'Momentum blends recent install velocity, acceleration, and data recency, then maps the signed result onto 0–100.';

/**
 * Five-band momentum gauge: Declining → Slowing → Stable → Growing → Explosive
 * Growth, with a marker at the current score.
 *
 * The gauge reports its value through `role="img"` + `aria-label`; the band
 * labels stay visible so color is never the only signal.
 */
export default function MomentumGauge({ momentum, tooltip }: Props) {
  const score = Math.round(Math.max(0, Math.min(100, momentum.score)));

  return (
    <div
      className={`momentum-gauge momentum-gauge--${momentum.band}`}
      role="img"
      aria-label={`Momentum ${score} out of 100 — ${momentum.label}`}
      data-tooltip={tooltip ?? FORMULA_HINT}
    >
      <div className="momentum-gauge__header">
        <div className="momentum-gauge__title-row">
          <span className="momentum-gauge__label">Momentum</span>
          <MeasureTooltip measure="momentumScore" />
        </div>
        <span className="momentum-gauge__score">{score}</span>
      </div>
      <div className="momentum-gauge__track" aria-hidden="true">
        {MOMENTUM_BAND_ORDER.map((band) => (
          <span
            key={band}
            className={`momentum-gauge__segment momentum-gauge__segment--${band}`}
            data-active={band === momentum.band ? 'true' : 'false'}
          />
        ))}
        <span className="momentum-gauge__marker" style={{ left: `${score}%` }} />
      </div>
      <p className="momentum-gauge__band">{momentum.label}</p>
      <p className="momentum-gauge__scale" aria-hidden="true">
        <span>{MOMENTUM_BAND_LABELS.declining}</span>
        <span>{MOMENTUM_BAND_LABELS['explosive-growth']}</span>
      </p>
    </div>
  );
}
