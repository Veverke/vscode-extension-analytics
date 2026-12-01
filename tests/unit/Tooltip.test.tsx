import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import TooltipLayer, {
  computeArrowOffset,
  computeTooltipPosition,
  findTooltipTrigger,
  parseTooltipContent,
} from '../../src/components/ui/Tooltip'

describe('parseTooltipContent', () => {
  it('keeps a plain sentence as a single body line', () => {
    expect(parseTooltipContent('Rising')).toEqual({ body: 'Rising' })
  })

  it('returns nothing for blank content', () => {
    expect(parseTooltipContent('   ')).toEqual({})
  })

  it('splits a label, description, and formula chip', () => {
    expect(
      parseTooltipContent('Velocity — Installs gained per hour. Formula: Δinstalls / Δtime')
    ).toEqual({
      title: 'Velocity',
      body: 'Installs gained per hour.',
      formula: 'Δinstalls / Δtime',
    })
  })

  it('splits a label from its description when there is no formula', () => {
    expect(parseTooltipContent('Growth — How fast installs move')).toEqual({
      title: 'Growth',
      body: 'How fast installs move',
    })
  })

  it('drops an empty body when the copy only has a formula', () => {
    expect(parseTooltipContent('Velocity — Formula: Δinstalls / Δtime')).toEqual({
      title: 'Velocity',
      formula: 'Δinstalls / Δtime',
    })
  })

  it('trims surrounding whitespace', () => {
    expect(parseTooltipContent('   Rising   ')).toEqual({ body: 'Rising' })
  })

  it('keeps extra separators inside the description', () => {
    expect(parseTooltipContent('Label — one — two')).toEqual({
      title: 'Label',
      body: 'one — two',
    })
  })
})

describe('computeTooltipPosition', () => {
  const size = { width: 200, height: 60 }

  it('sits above the anchor when there is room', () => {
    const position = computeTooltipPosition(
      { top: 300, bottom: 320, left: 400, width: 100 },
      size,
      1000
    )

    expect(position.placement).toBe('top')
    expect(position.top).toBe(300 - 60 - 8)
    expect(position.left).toBe(400 + 50 - 100)
  })

  it('flips below the anchor when the viewport top is too close', () => {
    const position = computeTooltipPosition(
      { top: 10, bottom: 30, left: 400, width: 100 },
      size,
      1000
    )

    expect(position.placement).toBe('bottom')
    expect(position.top).toBe(30 + 8)
  })

  it('clamps to the left edge of the viewport', () => {
    const position = computeTooltipPosition(
      { top: 300, bottom: 320, left: 0, width: 10 },
      size,
      1000
    )

    expect(position.left).toBe(8)
  })

  it('clamps to the right edge of the viewport', () => {
    const position = computeTooltipPosition(
      { top: 300, bottom: 320, left: 980, width: 20 },
      size,
      1000
    )

    expect(position.left).toBe(1000 - 8 - 200)
  })

  it('keeps a bubble wider than the viewport on screen', () => {
    const position = computeTooltipPosition(
      { top: 300, bottom: 320, left: 100, width: 20 },
      { width: 900, height: 60 },
      500
    )

    expect(position.left).toBe(8)
  })
})

describe('computeArrowOffset', () => {
  it('points at the anchor centre', () => {
    expect(computeArrowOffset(150, 100, 200)).toBe(50)
  })

  it('never drifts past the bubble corners', () => {
    expect(computeArrowOffset(-500, 100, 200)).toBe(12)
    expect(computeArrowOffset(5000, 100, 200)).toBe(188)
  })

  it('stays inside a bubble narrower than two insets', () => {
    expect(computeArrowOffset(5000, 0, 10)).toBe(12)
  })
})


describe('findTooltipTrigger', () => {
  it('ignores non-element targets and untriggered elements', () => {
    expect(findTooltipTrigger(null)).toBeNull()

    const plain = document.createElement('span')
    document.body.appendChild(plain)
    expect(findTooltipTrigger(plain)).toBeNull()
    plain.remove()
  })

  it('resolves the innermost trigger', () => {
    const outer = document.createElement('section')
    outer.setAttribute('data-tooltip', 'outer')
    const inner = document.createElement('span')
    inner.setAttribute('data-tooltip', 'inner')
    const leaf = document.createElement('b')
    inner.appendChild(leaf)
    outer.appendChild(inner)
    document.body.appendChild(outer)

    expect(findTooltipTrigger(leaf)).toBe(inner)
    outer.remove()
  })

  it('lets a rich popover opt its subtree out', () => {
    const outer = document.createElement('section')
    outer.setAttribute('data-tooltip', 'outer')
    const icon = document.createElement('span')
    icon.setAttribute('data-tooltip-ignore', '')
    outer.appendChild(icon)
    document.body.appendChild(outer)

    expect(findTooltipTrigger(icon)).toBeNull()
    outer.remove()
  })
})

describe('TooltipLayer', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function renderTrigger(
    content: string | null = 'Installs — Latest count Formula: sum(installs)'
  ) {
    const view = render(
      <>
        <TooltipLayer />
        <button type="button" {...(content === null ? {} : { 'data-tooltip': content })}>
          Hover me
        </button>
      </>
    )
    return { ...view, trigger: screen.getByRole('button', { name: 'Hover me' }) }
  }

  it('renders nothing until a trigger is hovered', () => {
    renderTrigger()
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('shows the styled bubble after the hover delay', () => {
    const { trigger } = renderTrigger()

    fireEvent.mouseOver(trigger)
    expect(screen.queryByRole('tooltip')).toBeNull()

    act(() => {
      vi.advanceTimersByTime(200)
    })

    const bubble = screen.getByRole('tooltip')
    expect(bubble).toHaveClass('app-tooltip')
    expect(bubble).toHaveTextContent('Installs')
    expect(bubble).toHaveTextContent('Latest count')
    expect(bubble.querySelector('.app-tooltip__formula')).toHaveTextContent('sum(installs)')
    expect(bubble.querySelector('.app-tooltip__arrow')).toBeInTheDocument()
    expect(trigger).toHaveAttribute('aria-describedby', bubble.id)
  })

  it('ignores repeated mouseover on the same trigger', () => {
    const { trigger } = renderTrigger()

    fireEvent.mouseOver(trigger)
    fireEvent.mouseOver(trigger)
    act(() => {
      vi.advanceTimersByTime(200)
    })

    expect(screen.getAllByRole('tooltip')).toHaveLength(1)
  })

  it('hides after leaving the trigger and restores aria-describedby', () => {
    const { trigger } = renderTrigger()

    fireEvent.mouseOver(trigger)
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    fireEvent.mouseOut(trigger)
    act(() => {
      vi.advanceTimersByTime(80)
    })

    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(trigger).not.toHaveAttribute('aria-describedby')
  })

  it('does not hide when the pointer moves between children of the trigger', () => {
    const { trigger } = renderTrigger()

    fireEvent.mouseOver(trigger)
    act(() => {
      vi.advanceTimersByTime(200)
    })

    const child = trigger.firstChild as HTMLElement
    fireEvent.mouseOut(trigger, { relatedTarget: child })
    act(() => {
      vi.advanceTimersByTime(200)
    })

    expect(screen.getByRole('tooltip')).toBeInTheDocument()
  })

  it('shows immediately on keyboard focus', () => {
    const { trigger } = renderTrigger()

    fireEvent.focusIn(trigger)

    expect(screen.getByRole('tooltip')).toBeInTheDocument()
  })

  it('closes on Escape and on blur', () => {
    const { trigger } = renderTrigger()

    fireEvent.focusIn(trigger)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()

    fireEvent.focusIn(trigger)
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    fireEvent.focusOut(trigger)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('ignores a trigger with empty content', () => {
    const { trigger } = renderTrigger('   ')

    fireEvent.mouseOver(trigger)
    act(() => {
      vi.advanceTimersByTime(200)
    })

    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('ignores elements without a trigger attribute', () => {
    const { trigger } = renderTrigger(null)

    fireEvent.mouseOver(trigger)
    act(() => {
      vi.advanceTimersByTime(200)
    })

    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('keeps the bubble open across a scroll', () => {
    const { trigger } = renderTrigger()

    fireEvent.focusIn(trigger)
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    fireEvent.scroll(window)
    fireEvent(window, new Event('resize'))

    expect(screen.getByRole('tooltip')).toBeInTheDocument()
  })

  it('closes when the anchor leaves the document', () => {
    const { unmount } = render(<TooltipLayer />)
    const anchor = document.createElement('button')
    anchor.setAttribute('data-tooltip', 'Detached hint')
    document.body.appendChild(anchor)

    fireEvent.focusIn(anchor)
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    anchor.remove()
    fireEvent.scroll(window)

    expect(screen.queryByRole('tooltip')).toBeNull()
    unmount()
  })
})

