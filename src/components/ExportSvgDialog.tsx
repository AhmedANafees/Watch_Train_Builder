import { useEffect, useState } from 'react'
import { EXPORT_SCALES, exportSize, formatScale, isValidScale } from '../model/svgExport'
import { useStore } from '../state/store'
import { download } from './download'
import { buildExportSvg } from './exportSvg'
import { Button } from './ui'

const STORAGE_KEY = 'wtb:svg-scale'

const PRESET_NOTES: Record<number, string> = {
  1: 'True size: for CAD, laser cutting or a 1:1 print',
  2: '',
  5: '',
  10: 'Good on screen and in documents',
  20: 'Large poster or close-up detail',
}

function loadScale(): number {
  try {
    const v = Number(localStorage.getItem(STORAGE_KEY))
    return isValidScale(v) ? v : 10
  } catch {
    return 10
  }
}

export default function ExportSvgDialog({ onClose }: { onClose: () => void }) {
  const { state } = useStore()
  const D = state.design.movementDiameter
  const [scale, setScale] = useState(loadScale)
  const isPreset = (EXPORT_SCALES as readonly number[]).includes(scale)
  const [custom, setCustom] = useState(isPreset ? '' : String(scale))
  const customValue = Number(custom)
  const customOk = custom !== '' && isValidScale(customValue)
  // A custom value, once typed, wins over the selected preset.
  const effective = custom ? (customOk ? customValue : NaN) : scale
  const ok = isValidScale(effective)
  const size = ok ? exportSize(D, effective) : null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const doExport = () => {
    const svg = document.getElementById('train-svg') as SVGSVGElement | null
    if (!svg || !ok) return
    try {
      localStorage.setItem(STORAGE_KEY, String(effective))
    } catch {
      // ignore
    }
    const name = effective === 1 ? 'watch-train-true-size.svg' : `watch-train-${+effective.toFixed(2)}x.svg`
    download(name, buildExportSvg(svg, D, effective), 'image/svg+xml')
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-24" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label="Export SVG" className="w-[400px] rounded-xl border border-white/10 bg-stone-950 shadow-2xl shadow-black/60">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="text-sm font-semibold text-stone-100">Export SVG</h2>
          <Button variant="ghost" onClick={onClose} title="Close (Esc)">
            ✕
          </Button>
        </div>

        <div className="space-y-1 px-4 py-3">
          <p className="mb-2 text-xs leading-relaxed text-stone-400">
            Scale of the drawing. The movement is Ø {D} mm; the frame adds a margin around it.
          </p>
          {EXPORT_SCALES.map((s) => {
            const sz = exportSize(D, s)
            const checked = isPreset && scale === s && !custom
            return (
              <label
                key={s}
                className={`flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm transition ${
                  checked ? 'border-amber-400/50 bg-amber-400/10' : 'border-transparent hover:bg-white/5'
                }`}
              >
                <input
                  type="radio"
                  name="svg-scale"
                  checked={checked}
                  onChange={() => {
                    setScale(s)
                    setCustom('')
                  }}
                  className="accent-amber-400"
                />
                <span className="w-10 font-mono text-stone-100">{formatScale(s)}</span>
                <span className="flex-1 text-xs text-stone-400">
                  {sz.mm.toFixed(0)} mm · {Math.round(sz.px).toLocaleString()} px
                  {PRESET_NOTES[s] && <span className="block text-[11px] text-stone-500">{PRESET_NOTES[s]}</span>}
                </span>
              </label>
            )
          })}
          <label
            className={`flex items-center gap-3 rounded-md border px-3 py-2 text-sm ${
              custom ? 'border-amber-400/50 bg-amber-400/10' : 'border-transparent'
            }`}
          >
            <input type="radio" name="svg-scale" checked={!!custom} readOnly className="accent-amber-400" tabIndex={-1} />
            <span className="text-stone-300">Custom</span>
            <input
              type="number"
              inputMode="decimal"
              min={0.1}
              max={200}
              step={0.5}
              placeholder="e.g. 15"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              aria-label="Custom scale"
              className={`w-20 rounded-md border bg-stone-900 px-2 py-1 text-right font-mono text-[13px] text-stone-100 outline-none focus:border-amber-400/70 ${
                custom && !customOk ? 'border-red-500/70' : 'border-white/10'
              }`}
            />
            <span className="font-mono text-xs text-stone-500">: 1</span>
          </label>
          {custom && !customOk && <p className="px-3 text-[11px] text-red-300">Enter a scale between 0.1 and 200.</p>}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
          <p className="text-xs text-stone-400">
            {size ? (
              <>
                <span className="font-mono text-stone-200">
                  {size.mm.toFixed(1)} × {size.mm.toFixed(1)} mm
                </span>
                <span className="block text-[11px] text-stone-500">{Math.round(size.px).toLocaleString()} px at 96 dpi · whole movement, any zoom</span>
              </>
            ) : (
              'Choose a scale'
            )}
          </p>
          <Button variant="primary" onClick={doExport} disabled={!ok}>
            Export
          </Button>
        </div>
      </div>
    </div>
  )
}
