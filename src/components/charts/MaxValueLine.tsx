import { ReferenceLine } from 'recharts'

/**
 * Horizontal “highest value” marker shared by every numeric chart.
 *
 * A chart can show a trend without ever saying how large its best point was.
 * This line sits exactly on the highest plotted value and carries a compact
 * chip label such as `Max 1,240 installs`. The chip has an opaque background,
 * is truncated instead of wrapped, and keeps the full value/bucket context in
 * an SVG `<title>` so it can never spill across the plot or obscure other
 * labels.
 */

/** Amber, matching the existing peak markers across the app. */
export const MAX_VALUE_COLOR = '#fbbf24'

/** Opaque chip so grid and data lines cannot run through the label text. */
export const MAX_VALUE_LABEL_BACKGROUND = 'rgba(15, 23, 42, 0.94)'

const LABEL_FONT_SIZE = 10
const LABEL_CHIP_HEIGHT = 14
const LABEL_PADDING_X = 5
/** Conservative average glyph width at 10px; used only for chip sizing. */
const LABEL_CHAR_WIDTH = 5.8

/** The highest finite value and the index it first appears at. */
export interface MaxValuePoint {
  value: number
  index: number
}

/**
 * Finds the highest finite value in a plotted series. `null`, `undefined`, and
 * `NaN` entries are ignored so a missing channel never becomes a fake zero.
 * Ties resolve to the first occurrence, keeping the label stable across renders.
 */
export function findMaxValue(
  values: readonly (number | null | undefined)[]
): MaxValuePoint | null {
  let max: MaxValuePoint | null = null

  values.forEach((value, index) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return
    if (max === null || value > max.value) max = { value, index }
  })

  return max
}

export type MaxValueLabelPosition =
  | 'insideTopLeft'
  | 'insideTopRight'
  | 'insideBottomLeft'
  | 'insideBottomRight'
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'

interface LabelViewBox {
  x?: number
  y?: number
  width?: number
  height?: number
}

interface MaxValueLabelProps {
  viewBox?: LabelViewBox
  /** Compact text shown on the chart. */
  text: string
  /** Full context shown on hover/assistive tech. */
  title: string
  color?: string
  labelPosition?: MaxValueLabelPosition
}

/**
 * Compact SVG chip used as the reference-line label.
 *
 * The label never wraps: it is a single `<text>` node, sized from the plot
 * width and truncated with an ellipsis when necessary. The chip is drawn below
 * the max line by default so a line near the top of the chart cannot push the
 * text outside the SVG.
 */
export function MaxValueLabel({
  viewBox,
  text,
  title,
  color = MAX_VALUE_COLOR,
  labelPosition = 'insideBottomLeft',
}: MaxValueLabelProps) {
  const boxX = viewBox?.x
  const boxY = viewBox?.y
  const boxWidth = viewBox?.width
  if (!Number.isFinite(boxX) || !Number.isFinite(boxY)) return null

  const plotWidth =
    Number.isFinite(boxWidth) && (boxWidth as number) > 0
      ? (boxWidth as number)
      : 200
  const above = labelPosition.startsWith('insideTop')
  const alignRight = labelPosition.endsWith('Right')

  const maxChipWidth = Math.max(36, plotWidth - 8)
  const desiredWidth = text.length * LABEL_CHAR_WIDTH + LABEL_PADDING_X * 2
  const chipWidth = Math.min(maxChipWidth, desiredWidth)
  const maxChars = Math.max(
    5,
    Math.floor((chipWidth - LABEL_PADDING_X * 2) / LABEL_CHAR_WIDTH)
  )
  const visibleText =
    text.length > maxChars
      ? `${text.slice(0, Math.max(1, maxChars - 1))}…`
      : text

  const chipX = (boxX as number) + (alignRight ? plotWidth - chipWidth - 4 : 4)
  const chipY = (boxY as number) + (above ? -LABEL_CHIP_HEIGHT - 3 : 3)

  return (
    <g role="note" aria-label={title}>
      <title>{title}</title>
      <rect
        x={chipX}
        y={chipY}
        width={chipWidth}
        height={LABEL_CHIP_HEIGHT}
        rx={3}
        fill={MAX_VALUE_LABEL_BACKGROUND}
        stroke={color}
        strokeOpacity={0.75}
      />
      <text
        x={chipX + LABEL_PADDING_X}
        y={chipY + 10}
        fill={color}
        fontSize={LABEL_FONT_SIZE}
        fontFamily="inherit"
        textAnchor="start"
        style={{ whiteSpace: 'nowrap' }}
      >
        {visibleText}
      </text>
    </g>
  )
}

interface Props {
  /** Values currently plotted; null/undefined/NaN entries are ignored. */
  values: readonly (number | null | undefined)[]
  /** Optional per-index context (date, month, version, week) for the label. */
  labels?: readonly (string | null | undefined)[]
  /** Human name of the series, e.g. `installs`. */
  name?: string
  /** Value formatter; defaults to an en-US number with at most one decimal. */
  formatValue?: (value: number) => string
  /** Recharts Y axis the line belongs to. Omit when the chart has one axis. */
  yAxisId?: string
  /** Line and label color. */
  color?: string
  /** Which corner of the plot the chip anchors to. Defaults to below-left. */
  labelPosition?: MaxValueLabelPosition
}

function defaultFormatValue(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 1 })
}

export default function MaxValueLine({
  values,
  labels,
  name,
  formatValue = defaultFormatValue,
  yAxisId,
  color = MAX_VALUE_COLOR,
  labelPosition = 'insideBottomLeft',
}: Props) {
  const max = findMaxValue(values)
  if (!max) return null

  const context = labels?.[max.index]
  const valueText = formatValue(max.value)
  const visibleText = [`Max ${valueText}`, name].filter(Boolean).join(' ')
  const title = [
    `Highest value: ${valueText}`,
    name,
    context ? `on ${context}` : null,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <ReferenceLine
      y={max.value}
      yAxisId={yAxisId}
      stroke={color}
      strokeDasharray="4 4"
      ifOverflow="extendDomain"
      label={(props: { viewBox?: LabelViewBox }) => (
        <MaxValueLabel
          viewBox={props?.viewBox}
          text={visibleText}
          title={title}
          color={color}
          labelPosition={labelPosition}
        />
      )}
    />
  )
}
