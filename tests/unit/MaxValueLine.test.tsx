import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import MaxValueLine, {
  MAX_VALUE_COLOR,
  MaxValueLabel,
  findMaxValue,
} from '../../src/components/charts/MaxValueLine'

interface MockLabelProps {
  viewBox?: { x?: number; y?: number; width?: number; height?: number }
}

vi.mock('recharts', () => ({
  ReferenceLine: ({
    y,
    yAxisId,
    stroke,
    label,
  }: {
    y?: number
    yAxisId?: string
    stroke?: string
    label?: (props: MockLabelProps) => ReactNode
  }) => (
    <div
      data-testid="max-line"
      data-y={y}
      data-axis={yAxisId ?? ''}
      data-stroke={stroke}
    >
      <svg>
        {typeof label === 'function'
          ? label({ viewBox: { x: 10, y: 20, width: 300, height: 0 } })
          : null}
      </svg>
    </div>
  ),
}))

describe('findMaxValue', () => {
  it('returns null when no finite value is plotted', () => {
    expect(findMaxValue([])).toBeNull()
    expect(findMaxValue([null, undefined, Number.NaN])).toBeNull()
  })

  it('ignores missing values and resolves ties to the first occurrence', () => {
    expect(findMaxValue([5, null, 12, undefined, 12, 3])).toEqual({
      value: 12,
      index: 2,
    })
  })
})

describe('MaxValueLabel', () => {
  it('keeps a single non-wrapping line and truncates it inside the plot width', () => {
    const { container } = render(
      <svg>
        <MaxValueLabel
          viewBox={{ x: 10, y: 20, width: 80, height: 0 }}
          text="Max 1,234,567 installs"
          title="Highest value: 1,234,567 installs on Jun 2"
        />
      </svg>
    )

    const rect = container.querySelector('rect')
    const text = container.querySelector('text')
    expect(rect).not.toBeNull()
    expect(text).not.toBeNull()
    expect(Number(rect?.getAttribute('width'))).toBeLessThanOrEqual(72)
    expect(text).toHaveTextContent(/…$/)
    expect(text).toHaveStyle({ whiteSpace: 'nowrap' })
    expect(
      screen.getByRole('note', {
        name: 'Highest value: 1,234,567 installs on Jun 2',
      })
    ).toBeInTheDocument()
  })
})

describe('MaxValueLine', () => {
  it('labels the highest value compactly and keeps the bucket in the title', () => {
    render(
      <MaxValueLine
        values={[10, 40, 25]}
        labels={['Jun 1', 'Jun 2', 'Jun 3']}
        name="installs"
        yAxisId="left"
      />
    )

    const line = screen.getByTestId('max-line')
    expect(line).toHaveAttribute('data-y', '40')
    expect(line).toHaveAttribute('data-axis', 'left')
    expect(line).toHaveAttribute('data-stroke', MAX_VALUE_COLOR)
    expect(line).toHaveTextContent('Max 40 installs')
    expect(
      screen.getByRole('note', {
        name: 'Highest value: 40 installs on Jun 2',
      })
    ).toBeInTheDocument()
  })

  it('supports a custom value formatter', () => {
    render(
      <MaxValueLine
        values={[4.5678]}
        name="rating"
        formatValue={(value) => value.toFixed(2)}
      />
    )

    expect(screen.getByTestId('max-line')).toHaveTextContent('Max 4.57 rating')
  })

  it('renders nothing when every value is missing', () => {
    const { container } = render(
      <MaxValueLine values={[null, undefined, Number.NaN]} name="installs" />
    )
    expect(container).toBeEmptyDOMElement()
  })
})
