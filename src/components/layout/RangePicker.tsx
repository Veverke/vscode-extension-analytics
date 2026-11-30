import type { RangeKey } from '../../types/analytics';
import { RANGE_OPTIONS, rangeOptionAriaLabel } from '../../utils/range';

interface Props {
  value: RangeKey;
  onChange: (range: RangeKey) => void;
}

/**
 * Presentational range selector. Ownership of the value lives in
 * `useRangeParam` so the selection is always reflected in the URL.
 */
export default function RangePicker({ value, onChange }: Props) {
  return (
    <div className="range-picker" role="group" aria-label="Time range">
      {RANGE_OPTIONS.map((option) => {
        const selected = option.key === value;
        return (
          <button
            key={option.key}
            type="button"
            className={[
              'range-picker__button',
              selected ? 'range-picker__button--active' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-pressed={selected}
            aria-label={rangeOptionAriaLabel(option)}
            onClick={() => onChange(option.key)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
