import type { ReactNode } from 'react'
import { MEASURE_DOCS, type MeasureDoc, type MeasureKey } from '../../metrics/measureDocs'
import FormulaTooltip from './FormulaTooltip'

interface Props {
  /** Which documented measure to explain. */
  measure: MeasureKey
  /**
   * The visible label/value the tooltip belongs to. Omit it to render only the
   * info icon — used when the label already lives next to it (card headings,
   * table columns).
   */
  children?: ReactNode
}

/**
 * Renders a measure's explanation from `MEASURE_DOCS`.
 *
 * Use this instead of hand-writing tooltip copy so every surface describes a
 * metric the same way: what it measures (`description`) and how it is computed
 * (`formula`).
 */
export default function MeasureTooltip({ measure, children = null }: Props) {
  const doc: MeasureDoc = MEASURE_DOCS[measure]

  return (
    <FormulaTooltip label={doc.label} formula={doc.formula} description={doc.description}>
      {children}
    </FormulaTooltip>
  )
}
