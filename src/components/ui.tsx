import { useEffect, useId, useState, type ReactNode } from 'react'

export function Section({
  title,
  children,
  action,
  collapsible = false,
  defaultOpen = true,
}: {
  title: string
  children: ReactNode
  action?: ReactNode
  collapsible?: boolean
  defaultOpen?: boolean
}) {
  const key = `wtb:section:${title}`
  const [open, setOpen] = useState(() => {
    if (!collapsible) return true
    try {
      const v = localStorage.getItem(key)
      return v === null ? defaultOpen : v === '1'
    } catch {
      return defaultOpen
    }
  })
  const toggle = () => {
    setOpen((o) => {
      try {
        localStorage.setItem(key, o ? '0' : '1')
      } catch {
        // ignore
      }
      return !o
    })
  }
  const heading = <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-400">{title}</h2>
  return (
    <section className={`border-b border-white/5 px-4 ${open ? 'py-4' : 'py-3'}`}>
      <div className={`flex items-center justify-between ${open ? 'mb-3' : ''}`}>
        {collapsible ? (
          <button type="button" onClick={toggle} aria-expanded={open} className="group flex items-center gap-1.5 text-left">
            <span className={`text-[10px] text-stone-500 transition-transform group-hover:text-stone-300 ${open ? 'rotate-90' : ''}`}>▶</span>
            {heading}
          </button>
        ) : (
          heading
        )}
        {open && action}
      </div>
      {open && children}
    </section>
  )
}

/**
 * Number input that lets you type freely and only commits a valid value on
 * blur or Enter, so half-typed numbers never reach the model.
 */
export function NumberField({
  label,
  value,
  onCommit,
  step = 1,
  min,
  max,
  unit,
  digits,
  invalid,
  title,
}: {
  label: string
  value: number
  onCommit: (v: number) => void
  step?: number
  min?: number
  max?: number
  unit?: string
  digits?: number
  invalid?: boolean
  title?: string
}) {
  const id = useId()
  const format = (v: number) => (digits === undefined ? String(v) : v.toFixed(digits))
  const [text, setText] = useState(format(value))
  useEffect(() => setText(format(value)), [value]) // eslint-disable-line react-hooks/exhaustive-deps

  const commit = () => {
    const v = parseFloat(text)
    const ok = Number.isFinite(v) && (min === undefined || v >= min) && (max === undefined || v <= max)
    if (ok && v !== value) onCommit(v)
    else setText(format(value))
  }

  return (
    <label htmlFor={id} className="flex items-center justify-between gap-2 text-sm" title={title}>
      <span className="text-stone-300">{label}</span>
      <span className="flex items-center gap-1">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={text}
          step={step}
          min={min}
          max={max}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
            if (e.key === 'Escape') {
              setText(format(value))
              ;(e.target as HTMLInputElement).blur()
            }
          }}
          className={`w-20 rounded-md border bg-stone-900 px-2 py-1 text-right font-mono text-[13px] text-stone-100 outline-none transition focus:border-amber-400/70 ${
            invalid ? 'border-red-500/70' : 'border-white/10'
          }`}
        />
        {unit && <span className="w-7 text-xs text-stone-500">{unit}</span>}
      </span>
    </label>
  )
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-stone-300">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-amber-400" />
      {label}
    </label>
  )
}

export function Button({
  children,
  onClick,
  disabled,
  variant = 'default',
  title,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  variant?: 'default' | 'primary' | 'ghost'
  title?: string
}) {
  const styles = {
    default: 'border-white/10 bg-stone-800 text-stone-200 hover:bg-stone-700',
    primary: 'border-amber-400/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25',
    ghost: 'border-transparent text-stone-400 hover:bg-white/5 hover:text-stone-200',
  }[variant]
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${styles}`}
    >
      {children}
    </button>
  )
}
