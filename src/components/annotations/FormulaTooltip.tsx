import { useState, useRef, useEffect } from 'react'

interface Props {
  label: string          // "Velocity"
  formula?: string       // "Δinstalls / Δtime"
  description: string    // "How fast installs are growing per hour"
  children?: React.ReactNode   // The value being displayed
}

export default function FormulaTooltip({ label, formula, description, children }: Props) {
  const [visible, setVisible] = useState(false)
  const wrapperRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setVisible(false)
      }
    }
    if (visible) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [visible])

  return (
    <span className="formula-tooltip-wrapper" ref={wrapperRef}>
      {children}
      <span
        className="formula-tooltip-icon"
        role="button"
        tabIndex={0}
        aria-label={`Info about ${label}`}
        data-tooltip-ignore=""
        onMouseEnter={() => setVisible(true)}
        onMouseLeave={() => setVisible(false)}
        onFocus={() => setVisible(true)}
        onBlur={() => setVisible(false)}
        onClick={(e) => {
          // The icon is often nested inside a clickable header (sortable table
          // column, link card) — toggling the popover must not also trigger the
          // surrounding action.
          e.stopPropagation()
          setVisible((v) => !v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            e.stopPropagation()
            setVisible((v) => !v)
          }
        }}
      >
        ⓘ
      </span>
      {visible && (
        <div className="formula-tooltip-popover" role="tooltip">
          <div className="formula-tooltip-label">{label}</div>
          {formula && <div className="formula-tooltip-formula">{formula}</div>}
          <div className="formula-tooltip-desc">{description}</div>
        </div>
      )}
    </span>
  )
}