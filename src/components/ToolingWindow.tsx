import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { getCatalog } from '../model/cutters'
import { toolingReport } from '../model/tooling'
import { toolingCsv, toolingHtml, toolingRows } from '../model/toolingExport'
import { useStore } from '../state/store'
import { download } from './download'
import { Button } from './ui'

const GRADE_STYLE: Record<string, string> = {
  standard: 'text-emerald-300',
  'standard (2nd choice)': 'text-emerald-200/80',
  specialty: 'text-amber-300',
  custom: 'text-red-300',
}

/** Floating, draggable cutter-list window, toggled from the header. */
export default function ToolingWindow({ onClose }: { onClose: () => void }) {
  const { state } = useStore()
  const d = state.design
  const catalog = getCatalog(d.cutterCatalog)
  const report = toolingReport(d)
  const rows = toolingRows(d)
  // Open over the left part of the canvas. If it would still cover the play/view
  // controls in the canvas's top-right corner, open just below them instead.
  const [pos, setPos] = useState(() => {
    const x = Math.max(8, Math.min(304, window.innerWidth - 536))
    const controls = document.querySelector('[data-view-controls]')?.getBoundingClientRect()
    const covers = controls && x + 520 > controls.left - 8
    return { x, y: covers ? Math.min(controls.bottom + 8, window.innerHeight - 200) : 64 }
  })
  const drag = useRef<{ dx: number; dy: number } | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const onDown = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y }
  }
  const onMove = (e: ReactPointerEvent) => {
    if (!drag.current) return
    setPos({
      x: Math.min(window.innerWidth - 120, Math.max(0, e.clientX - drag.current.dx)),
      y: Math.min(window.innerHeight - 48, Math.max(0, e.clientY - drag.current.dy)),
    })
  }

  const printPdf = () => {
    const html = toolingHtml(d)
    const w = window.open('', '_blank')
    if (!w) {
      // Pop-ups blocked: hand over the page instead; it prints the same way.
      download('cutter-list.html', html, 'text/html')
      return
    }
    w.document.open()
    w.document.write(html)
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 250)
  }

  return (
    <div
      role="dialog"
      aria-label="Tooling"
      className="fixed z-50 flex max-h-[80vh] w-[520px] flex-col rounded-xl border border-white/10 bg-stone-950 shadow-2xl shadow-black/60"
      style={{ left: pos.x, top: pos.y }}
    >
      <div
        className="flex cursor-move select-none items-center justify-between rounded-t-xl border-b border-white/10 px-4 py-2.5"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={() => (drag.current = null)}
      >
        <div>
          <h2 className="text-sm font-semibold text-stone-100">Tooling</h2>
          <p className="text-[11px] text-stone-500">{catalog.name}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button onClick={() => download('cutter-list.csv', '\uFEFF' + toolingCsv(d), 'text/csv;charset=utf-8')} disabled={catalog.kind === 'free'}>
            Export CSV
          </Button>
          <Button onClick={printPdf} disabled={catalog.kind === 'free'} title="Opens a printable page: choose Save as PDF">
            Print / PDF
          </Button>
          <Button variant="ghost" onClick={onClose} title="Close (Esc)">
            ✕
          </Button>
        </div>
      </div>

      <div className="overflow-y-auto px-4 py-3">
        {catalog.kind === 'free' ? (
          <p className="text-xs leading-relaxed text-stone-400">
            Free modules: every mesh needs a custom cutter. Pick a cutter catalogue under Modules to design for real tooling.
          </p>
        ) : (
          <>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-stone-500">
                  <th className="pb-1.5 text-left font-normal">Cutter</th>
                  <th className="pb-1.5 text-left font-normal">Grade</th>
                  <th className="pb-1.5 text-left font-normal">Cuts</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t border-white/5 align-top">
                    <td className={`py-1.5 pr-3 font-mono ${r.available ? 'text-stone-200' : 'text-red-300'}`}>
                      {r.cutter}
                      {!r.available && ' ✕'}
                    </td>
                    <td className={`py-1.5 pr-3 ${GRADE_STYLE[r.grade]}`}>{r.grade}</td>
                    <td className="py-1.5 text-stone-400">{r.cuts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-stone-300">
              {report.needs.length} cutters
              {report.cost &&
                ` · about ${report.cost.currency}${Math.round(report.cost.min)}–${report.cost.currency}${Math.round(report.cost.max)} ${catalog.pricePerCutter!.note.split(',')[0]}`}
              <span className="text-stone-500"> · escape wheel cutter not included</span>
            </p>
            {report.problems.length > 0 && (
              <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-red-300">
                {report.problems.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            )}
            <ul className="mt-3 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-stone-500">
              {catalog.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
              {catalog.sources.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="text-amber-300/80 underline decoration-dotted hover:text-amber-200">
                  {s.label}
                </a>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
