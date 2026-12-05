import { useRef } from 'react'
import { useStore, isTrainDesign } from '../state/store'
import { toolingReport } from '../model/tooling'
import { download } from './download'
import { Button } from './ui'

export default function Header({ toolingOpen, onToggleTooling }: { toolingOpen: boolean; onToggleTooling: () => void }) {
  const { state, dispatch } = useStore()
  const fileRef = useRef<HTMLInputElement>(null)
  const tooling = toolingReport(state.design)
  const cutters = tooling.needs.length
  const problems = tooling.problems.length

  const exportSvg = () => {
    const svg = document.getElementById('train-svg')
    if (!svg) return
    const clone = svg.cloneNode(true) as SVGSVGElement
    const R = state.design.movementDiameter / 2
    const size = R * 2.36
    clone.setAttribute('viewBox', `${-size / 2} ${-size / 2} ${size} ${size}`)
    clone.setAttribute('width', `${size}mm`)
    clone.setAttribute('height', `${size}mm`)
    download('watch-train.svg', new XMLSerializer().serializeToString(clone), 'image/svg+xml')
  }

  const importJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text())
      if (isTrainDesign(parsed)) dispatch({ type: 'load', design: parsed })
      else alert('That file is not a Watch Train Builder design.')
    } catch {
      alert('Could not read that file as JSON.')
    }
  }

  return (
    <header className="flex h-12 flex-shrink-0 items-center justify-between border-b border-white/10 bg-stone-950 px-4">
      <div className="flex items-baseline gap-3">
        <h1 className="font-semibold tracking-tight text-stone-100">
          Watch Train <span className="text-amber-400">Builder</span>
        </h1>
        <span className="hidden text-xs text-stone-500 md:inline">Going-train designer · barrel → escape</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Button variant="ghost" onClick={() => dispatch({ type: 'undo' })} disabled={!state.past.length} title="Undo (Ctrl+Z)">
          Undo
        </Button>
        <Button variant="ghost" onClick={() => dispatch({ type: 'redo' })} disabled={!state.future.length} title="Redo (Ctrl+Y)">
          Redo
        </Button>
        <div className="mx-1 h-5 w-px bg-white/10" />
        <Button variant={toolingOpen ? 'primary' : 'default'} onClick={onToggleTooling} title="Cutter list (toggle)">
          Tooling
          <span className={`ml-1.5 rounded px-1 font-mono ${problems ? 'bg-red-500/20 text-red-200' : 'bg-white/10 text-stone-300'}`}>
            {problems ? `${problems}!` : cutters}
          </span>
        </Button>
        <Button onClick={() => download('watch-train.json', JSON.stringify(state.design, null, 2), 'application/json')}>Save JSON</Button>
        <Button onClick={() => fileRef.current?.click()}>Open JSON</Button>
        <Button onClick={exportSvg}>Export SVG</Button>
        <Button variant="ghost" onClick={() => dispatch({ type: 'reset' })} title="Rebuild the default train for this diameter and beat rate">
          Reset
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) importJson(f)
            e.target.value = ''
          }}
        />
      </div>
    </header>
  )
}
