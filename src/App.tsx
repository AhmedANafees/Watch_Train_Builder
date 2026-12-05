import { useEffect, useState, type ReactNode } from 'react'
import AnalysisPanel from './components/AnalysisPanel'
import DesignPanel from './components/DesignPanel'
import Header from './components/Header'
import ToolingWindow from './components/ToolingWindow'
import TrainCanvas from './components/TrainCanvas'
import { StoreProvider, useStore } from './state/store'

function Shortcuts() {
  const { dispatch } = useStore()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'SELECT') return
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault()
        dispatch({ type: 'undo' })
      } else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) {
        e.preventDefault()
        dispatch({ type: 'redo' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch])
  return null
}

function usePersistentFlag(key: string, initial: boolean) {
  const [value, setValue] = useState(() => {
    try {
      const v = localStorage.getItem(key)
      return v === null ? initial : v === '1'
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, value ? '1' : '0')
    } catch {
      // ignore
    }
  }, [key, value])
  return [value, setValue] as const
}

function PanelIcon({ side, open }: { side: 'left' | 'right'; open: boolean }) {
  // A panel outline with the sidebar strip filled; the chevron shows which way it will move.
  const strip = side === 'left' ? 'M2.5 3h3.5v10H2.5z' : 'M10 3h3.5v10H10z'
  const pointsLeft = (side === 'left') === open
  return (
    <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
      <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
      <path d={strip} fill="currentColor" stroke="none" opacity="0.5" />
      <path d={pointsLeft ? 'M9.5 6 7.5 8l2 2' : 'M7 6l2 2-2 2'} transform={side === 'right' ? 'translate(-2.5 0)' : 'translate(1 0)'} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** A side panel that collapses to a slim labelled rail. */
function SidePanel({
  side,
  title,
  open,
  onToggle,
  width,
  children,
}: {
  side: 'left' | 'right'
  title: string
  open: boolean
  onToggle: () => void
  width: string
  children: ReactNode
}) {
  const border = side === 'left' ? 'border-r' : 'border-l'
  if (!open)
    return (
      <button
        type="button"
        onClick={onToggle}
        title={`Show ${title.toLowerCase()}`}
        aria-label={`Show ${title.toLowerCase()}`}
        className={`group flex w-10 flex-shrink-0 flex-col items-center gap-3 ${border} border-white/10 bg-stone-950/60 pt-3 text-stone-400 transition hover:bg-stone-900 hover:text-amber-200`}
      >
        <span className="rounded-md border border-white/10 p-1 group-hover:border-amber-400/40">
          <PanelIcon side={side} open={false} />
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ writingMode: 'vertical-rl' }}>
          {title}
        </span>
      </button>
    )
  return (
    <aside className={`flex ${width} flex-shrink-0 flex-col ${border} border-white/10 bg-stone-950/60`}>
      <div className={`flex items-center justify-between border-b border-white/10 px-3 py-2 ${side === 'right' ? 'flex-row-reverse' : ''}`}>
        <span className="px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-300">{title}</span>
        <button
          type="button"
          onClick={onToggle}
          title={`Hide ${title.toLowerCase()}`}
          aria-label={`Hide ${title.toLowerCase()}`}
          className="flex items-center gap-1.5 rounded-md border border-white/10 px-2 py-1 text-[11px] text-stone-300 transition hover:border-amber-400/40 hover:text-amber-200"
        >
          <PanelIcon side={side} open />
          Hide
        </button>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </aside>
  )
}

export default function App() {
  const [leftOpen, setLeftOpen] = usePersistentFlag('wtb:sidebar', true)
  const [rightOpen, setRightOpen] = usePersistentFlag('wtb:analysis', true)
  const [toolingOpen, setToolingOpen] = useState(false)

  return (
    <StoreProvider>
      <Shortcuts />
      <div className="flex h-screen flex-col bg-stone-900 text-stone-100">
        <Header toolingOpen={toolingOpen} onToggleTooling={() => setToolingOpen((o) => !o)} />
        <div className="flex min-h-0 flex-1">
          <SidePanel side="left" title="Settings" open={leftOpen} onToggle={() => setLeftOpen((o) => !o)} width="w-72">
            <DesignPanel />
          </SidePanel>
          <main className="min-w-0 flex-1 bg-[#141210]">
            <TrainCanvas />
          </main>
          <SidePanel side="right" title="Analysis" open={rightOpen} onToggle={() => setRightOpen((o) => !o)} width="w-80">
            <AnalysisPanel />
          </SidePanel>
        </div>
        {toolingOpen && <ToolingWindow onClose={() => setToolingOpen(false)} />}
      </div>
    </StoreProvider>
  )
}
