import { memo, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { arborParts, DRIVER_OF, geometryIssues, type ArborParts } from '../model/geometry'
import { arborSpeeds, ROTATION_SENSE } from '../model/kinematics'
import { crossingsPath, escapeWheelPath, pinionPath, wheelPath } from '../model/teeth'
import { ARBOR_IDS, ARBOR_LABELS, type ArborId, type Point, type TrainDesign } from '../model/types'
import { useStore, type ViewOptions } from '../state/store'
import { Button, Toggle } from './ui'

const WHEEL_COLORS: Record<ArborId, string> = {
  barrel: '#b8862f',
  center: '#d4a54a',
  third: '#c9973c',
  fourth: '#ddb45c',
  escape: '#a9b7c4',
}
const PINION_COLOR = '#cdd5dc'
const ERROR_COLOR = '#f87171'

const deg = (r: number) => (r * 180) / Math.PI
const rad = (d: number) => (d * Math.PI) / 180

/**
 * Static phase of each arbor's wheel and pinion (radians), chosen so that
 * at rotation 0 a wheel tooth points straight at the pinion it drives and a
 * gap of that pinion faces it. Rolling both by the gear ratio from there
 * keeps the teeth interleaved.
 */
function phases(design: TrainDesign) {
  const t = design.teeth
  const meshDir: Record<'barrel' | 'center' | 'third' | 'fourth', number> = {
    barrel: rad(design.angles.barrel + 180), // barrel → center
    center: rad(design.angles.third),
    third: rad(design.angles.fourth),
    fourth: rad(design.angles.escape),
  }
  const pinionPhase = (dir: number, leaves: number) => dir + Math.PI + Math.PI / leaves
  return {
    wheel: { barrel: meshDir.barrel, center: meshDir.center, third: meshDir.third, fourth: meshDir.fourth, escape: 0 } as Record<ArborId, number>,
    pinion: {
      barrel: 0,
      center: pinionPhase(meshDir.barrel, t.centerPinion),
      third: pinionPhase(meshDir.center, t.thirdPinion),
      fourth: pinionPhase(meshDir.third, t.fourthPinion),
      escape: pinionPhase(meshDir.fourth, t.escapePinion),
    } as Record<ArborId, number>,
  }
}

interface Viewport {
  cx: number
  cy: number
  zoom: number
}

export default function TrainCanvas() {
  const { state, dispatch } = useStore()
  const { design, view } = state
  const svgRef = useRef<SVGSVGElement>(null)
  const [viewport, setViewport] = useState<Viewport>({ cx: 0, cy: 0, zoom: 1 })
  const [hover, setHover] = useState<ArborId | null>(null)
  const [dragging, setDragging] = useState<ArborId | null>(null)
  const panRef = useRef<{ x: number; y: number; vp: Viewport } | null>(null)

  // --- animation -------------------------------------------------------
  const [simHours, setSimHours] = useState(0)
  const timeScaleRef = useRef(view.timeScale)
  timeScaleRef.current = view.timeScale
  useEffect(() => {
    if (!view.animate) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      setSimHours((h) => h + (dt * timeScaleRef.current) / 3600)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [view.animate])

  // Space toggles play/pause, unless you're typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      const el = e.target as HTMLElement
      if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(el.tagName) || el.isContentEditable) return
      e.preventDefault()
      dispatch({ type: 'view', patch: { animate: !view.animate } })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch, view.animate])

  // --- model -----------------------------------------------------------
  const parts = useMemo(() => arborParts(design), [design])
  const issues = useMemo(() => geometryIssues(design, parts), [design, parts])
  const inError = useMemo(() => new Set(issues.filter((i) => i.level === 'error').flatMap((i) => i.arbors)), [issues])
  const speeds = arborSpeeds(design.teeth, design.bph)
  const ph = phases(design)
  const rotation = (id: ArborId) => ROTATION_SENSE[id] * 2 * Math.PI * speeds[id] * simHours

  // --- coordinates -----------------------------------------------------
  const R = design.movementDiameter / 2
  const size = (design.movementDiameter * 1.18) / viewport.zoom
  const viewBox = `${viewport.cx - size / 2} ${viewport.cy - size / 2} ${size} ${size}`

  const toSvg = (clientX: number, clientY: number): Point => {
    const svg = svgRef.current!
    const ctm = svg.getScreenCTM()
    if (!ctm) return { x: 0, y: 0 }
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
    return { x: p.x, y: p.y }
  }

  // --- interaction -----------------------------------------------------
  const onArborDown = (id: ArborId) => (e: ReactPointerEvent) => {
    if (id === 'center' || e.button !== 0) return
    e.stopPropagation()
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    dispatch({ type: 'checkpoint' })
    setDragging(id)
  }

  const onPointerMove = (e: ReactPointerEvent) => {
    if (dragging && dragging !== 'center') {
      const p = toSvg(e.clientX, e.clientY)
      const driver = parts[DRIVER_OF[dragging]].pos
      dispatch({ type: 'angle', id: dragging, deg: Math.round(deg(Math.atan2(p.y - driver.y, p.x - driver.x)) * 10) / 10 })
    } else if (panRef.current) {
      const svg = svgRef.current!
      const scale = size / svg.getBoundingClientRect().width
      const { x, y, vp } = panRef.current
      setViewport({ ...vp, cx: vp.cx - (e.clientX - x) * scale, cy: vp.cy - (e.clientY - y) * scale })
    }
  }

  const onPointerUp = () => {
    setDragging(null)
    panRef.current = null
  }

  const onBackgroundDown = (e: ReactPointerEvent) => {
    if (e.button !== 0) return
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    panRef.current = { x: e.clientX, y: e.clientY, vp: viewport }
  }

  // Wheel zoom about the cursor. Attached natively so preventDefault works.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = toSvg(e.clientX, e.clientY)
      setViewport((vp) => {
        const zoom = Math.min(40, Math.max(0.5, vp.zoom * Math.exp(-e.deltaY * 0.0015)))
        const k = vp.zoom / zoom
        return { zoom, cx: p.x + (vp.cx - p.x) * k, cy: p.y + (vp.cy - p.y) * k }
      })
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  })

  const stroke = { vectorEffect: 'non-scaling-stroke' as const }
  const meshPairs: [ArborId, ArborId][] = [
    ['barrel', 'center'],
    ['center', 'third'],
    ['third', 'fourth'],
    ['fourth', 'escape'],
  ]

  return (
    <div className="relative h-full w-full">
      <svg
        ref={svgRef}
        id="train-svg"
        xmlns="http://www.w3.org/2000/svg"
        viewBox={viewBox}
        className={`h-full w-full touch-none select-none ${panRef.current ? 'cursor-grabbing' : 'cursor-default'}`}
        onPointerDown={onBackgroundDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <defs>
          <radialGradient id="plate" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#2a2622" />
            <stop offset="100%" stopColor="#1a1816" />
          </radialGradient>
          <pattern id="perlage" width={R * 0.12} height={R * 0.12} patternUnits="userSpaceOnUse">
            <circle cx={R * 0.06} cy={R * 0.06} r={R * 0.055} fill="none" stroke="#ffffff" strokeOpacity={0.025} strokeWidth={R * 0.02} />
          </pattern>
        </defs>

        {/* movement plate */}
        <circle r={R} fill="url(#plate)" stroke="#57514a" strokeWidth={1.2} {...stroke} />
        <circle r={R} fill="url(#perlage)" />
        <circle r={R - 0.3} fill="none" stroke="#ffffff" strokeOpacity={0.06} strokeDasharray="2 3" strokeWidth={1} {...stroke} />
        {[0, 90, 180, 270].map((a) => (
          <line
            key={a}
            x1={(R - R * 0.04) * Math.cos(rad(a))}
            y1={(R - R * 0.04) * Math.sin(rad(a))}
            x2={R * Math.cos(rad(a))}
            y2={R * Math.sin(rad(a))}
            stroke="#ffffff"
            strokeOpacity={0.2}
            strokeWidth={1}
            {...stroke}
          />
        ))}

        {/* Wheels, escape first: each driving wheel is drawn over the next
            arbor's wheel so its teeth stay visible where it meshes. */}
        {[...ARBOR_IDS].reverse().map((id) => (
          <g
            key={id}
            onPointerDown={onArborDown(id)}
            onPointerEnter={() => setHover(id)}
            onPointerLeave={() => setHover((h) => (h === id ? null : h))}
            style={{ cursor: id === 'center' ? 'not-allowed' : dragging === id ? 'grabbing' : 'grab' }}
            opacity={hover && hover !== id && !dragging ? 0.75 : 1}
          >
            <WheelShape
              id={id}
              part={parts[id]}
              view={view}
              error={inError.has(id)}
              angle={ph.wheel[id] + rotation(id)}
              escapeSense={ROTATION_SENSE.escape}
            />
          </g>
        ))}

        {/* mesh lines */}
        {view.showMeshLines &&
          meshPairs.map(([a, b]) => (
            <line
              key={a + b}
              x1={parts[a].pos.x}
              y1={parts[a].pos.y}
              x2={parts[b].pos.x}
              y2={parts[b].pos.y}
              stroke="#f5e6c8"
              strokeOpacity={0.35}
              strokeDasharray="4 3"
              strokeWidth={1}
              pointerEvents="none"
              {...stroke}
            />
          ))}

        {/* pinions on top, so each mesh is visible */}
        {ARBOR_IDS.map((id) =>
          parts[id].pinion ? (
            <g key={id} pointerEvents="none">
              <PinionShape part={parts[id]} view={view} angle={ph.pinion[id] + rotation(id)} />
            </g>
          ) : null,
        )}

        {/* arbors and labels */}
        {ARBOR_IDS.map((id) => {
          const p = parts[id]
          const jewel = Math.max(R * 0.018, (p.pinion?.pitchRadius ?? p.wheel.pitchRadius * 0.2) * 0.35)
          return (
            <g key={id} pointerEvents="none">
              <circle cx={p.pos.x} cy={p.pos.y} r={jewel} fill="#9b1c3a" stroke="#f1d3da" strokeOpacity={0.5} strokeWidth={0.8} {...stroke} />
              <circle cx={p.pos.x} cy={p.pos.y} r={jewel * 0.35} fill="#1a1816" />
              {view.showLabels && (
                <text
                  data-label-y0={p.pos.y + jewel}
                  x={p.pos.x}
                  y={p.pos.y + jewel + (R * 0.075) / viewport.zoom}
                  textAnchor="middle"
                  fontSize={(R * 0.06) / viewport.zoom}
                  fontFamily="Inter, system-ui, sans-serif"
                  fontWeight={600}
                  fill="#f6efe2"
                  stroke="#14120f"
                  strokeWidth={(R * 0.018) / viewport.zoom}
                  paintOrder="stroke"
                >
                  {ARBOR_LABELS[id]}
                </text>
              )}
            </g>
          )
        })}
      </svg>

      {state.notice && <Notice text={state.notice} onClose={() => dispatch({ type: 'dismissNotice' })} />}
      <ViewToolbar
        view={view}
        onChange={(patch) => dispatch({ type: 'view', patch })}
        onResetView={() => setViewport({ cx: 0, cy: 0, zoom: 1 })}
        onRewind={() => setSimHours(0)}
      />
      <div className="pointer-events-none absolute bottom-3 left-3 rounded bg-black/40 px-2 py-1 font-mono text-[11px] text-stone-400">
        {dragging && dragging !== 'center'
          ? `${ARBOR_LABELS[dragging]} at ${design.angles[dragging].toFixed(1)}° from ${ARBOR_LABELS[DRIVER_OF[dragging]].toLowerCase()}`
          : `1 unit = 1 mm · scroll to zoom · drag empty space to pan${view.animate ? ` · t = ${formatSim(simHours)}` : ''}`}
      </div>
    </div>
  )
}

function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 7000)
    return () => clearTimeout(t)
  }, [text, onClose])
  return (
    <div role="status" className="absolute bottom-3 right-3 flex max-w-sm items-start gap-3 rounded-lg border border-amber-400/30 bg-stone-950/95 px-3 py-2.5 text-xs leading-relaxed text-amber-100 shadow-xl">
      <span>{text}</span>
      <button type="button" onClick={onClose} className="text-stone-500 hover:text-stone-200" aria-label="Dismiss">
        ✕
      </button>
    </div>
  )
}

function formatSim(h: number) {
  const s = Math.floor(h * 3600)
  const hh = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = s % 60
  return `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}

const WheelShape = memo(function WheelShape({
  id,
  part,
  view,
  error,
  angle,
  escapeSense,
}: {
  id: ArborId
  part: ArborParts
  view: ViewOptions
  error: boolean
  angle: number
  escapeSense: 1 | -1
}) {
  const w = part.wheel
  const color = WHEEL_COLORS[id]
  const toothPath = useMemo(() => {
    if (!view.showTeeth) return ''
    const outline = id === 'escape' ? escapeWheelPath(w.teeth, w.outerRadius * 2, escapeSense) : wheelPath(w.teeth, w.matingLeaves!, w.module!)
    if (id === 'barrel') return outline
    const rimInner = w.rootRadius - w.pitchRadius * 0.13
    const hub = Math.max((part.pinion?.outerRadius ?? 0) * 1.15, w.pitchRadius * 0.2)
    return outline + crossingsPath(rimInner, hub, id === 'escape' ? 4 : 5, w.pitchRadius * 0.09, Math.PI / 10)
  }, [view.showTeeth, id, w.teeth, w.matingLeaves, w.module, w.outerRadius, w.rootRadius, w.pitchRadius, part.pinion?.outerRadius, escapeSense])

  const edge = error ? ERROR_COLOR : '#120f0c'
  return (
    <g transform={`translate(${part.pos.x} ${part.pos.y})`}>
      {/* invisible hit area so the whole disc is draggable */}
      <circle r={w.outerRadius} fill="transparent" />
      {view.showTeeth && (
        <g transform={`rotate(${deg(angle)})`}>
          <path d={toothPath} fill={color} fillOpacity={0.88} fillRule="evenodd" stroke={edge} strokeWidth={error ? 1.6 : 0.6} vectorEffect="non-scaling-stroke" />
          {id === 'barrel' && (
            <>
              <circle r={w.rootRadius * 0.9} fill="#8f6a26" stroke="#120f0c" strokeOpacity={0.6} strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
              <circle r={w.pitchRadius * 0.3} fill="#5f5a54" stroke="#120f0c" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
              <rect x={-w.pitchRadius * 0.06} y={-w.pitchRadius * 0.22} width={w.pitchRadius * 0.12} height={w.pitchRadius * 0.44} fill="#3b3732" />
            </>
          )}
        </g>
      )}
      {view.showPitch && (
        <>
          {!view.showTeeth && <circle r={w.pitchRadius} fill={color} fillOpacity={0.14} />}
          <circle r={w.outerRadius} fill="none" stroke={error ? ERROR_COLOR : color} strokeOpacity={0.35} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <circle
            r={w.pitchRadius}
            fill="none"
            stroke={error ? ERROR_COLOR : color}
            strokeWidth={error ? 2 : 1.4}
            strokeDasharray={view.showTeeth ? '5 4' : undefined}
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
    </g>
  )
})

const PinionShape = memo(function PinionShape({ part, view, angle }: { part: ArborParts; view: ViewOptions; angle: number }) {
  const p = part.pinion!
  const path = useMemo(() => (view.showTeeth ? pinionPath(p.leaves, p.matingTeeth, p.module) : ''), [view.showTeeth, p.leaves, p.matingTeeth, p.module])
  return (
    <g transform={`translate(${part.pos.x} ${part.pos.y})`}>
      {view.showTeeth && (
        <path d={path} transform={`rotate(${deg(angle)})`} fill={PINION_COLOR} fillOpacity={0.95} stroke="#120f0c" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
      )}
      {view.showPitch && (
        <circle r={p.pitchRadius} fill={view.showTeeth ? 'none' : PINION_COLOR} fillOpacity={0.25} stroke={PINION_COLOR} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
      )}
    </g>
  )
})

function PlayIcon({ playing }: { playing: boolean }) {
  return playing ? (
    <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <rect x="3.5" y="2.5" width="3" height="11" rx="0.8" />
      <rect x="9.5" y="2.5" width="3" height="11" rx="0.8" />
    </svg>
  ) : (
    <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <path d="M4.5 2.6v10.8c0 .5.5.8.9.5l8.3-5.4a.6.6 0 0 0 0-1L5.4 2.1c-.4-.3-.9 0-.9.5Z" />
    </svg>
  )
}

function ViewToolbar({
  view,
  onChange,
  onResetView,
  onRewind,
}: {
  view: ViewOptions
  onChange: (p: Partial<ViewOptions>) => void
  onResetView: () => void
  onRewind: () => void
}) {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem('wtb:view-toolbar') !== '0'
    } catch {
      return true
    }
  })
  const toggleOpen = () =>
    setOpen((o) => {
      try {
        localStorage.setItem('wtb:view-toolbar', o ? '0' : '1')
      } catch {
        // ignore
      }
      return !o
    })
  const play = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => onChange({ animate: !view.animate })}
        title={view.animate ? 'Pause (Space)' : 'Play (Space)'}
        aria-label={view.animate ? 'Pause animation' : 'Play animation'}
        aria-pressed={view.animate}
        className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
          view.animate ? 'border-amber-300/60 bg-amber-400 text-stone-950 hover:bg-amber-300' : 'border-amber-400/50 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
        }`}
      >
        <PlayIcon playing={view.animate} />
      </button>
      <button
        type="button"
        onClick={onRewind}
        title="Back to t = 0"
        aria-label="Rewind animation"
        className="flex h-7 w-7 items-center justify-center rounded-full text-stone-400 hover:bg-white/5 hover:text-stone-100"
      >
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
          <rect x="2.5" y="3" width="2" height="10" rx="0.6" />
          <path d="M13.5 3.6v8.8c0 .5-.5.8-.9.5L6.2 8.5a.6.6 0 0 1 0-1l6.4-4.4c.4-.3.9 0 .9.5Z" />
        </svg>
      </button>
    </div>
  )
  return (
    <div data-view-controls className="absolute right-3 top-3 w-48 rounded-lg border border-white/10 bg-stone-950/90 shadow-xl backdrop-blur">
      <div className={`flex items-center justify-between px-3 py-2 ${open ? 'border-b border-white/10' : ''}`}>
        {play}
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          title={open ? 'Hide view options' : 'Show view options'}
          className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-400 hover:bg-white/5 hover:text-stone-100"
        >
          View <span className={`text-[9px] transition-transform ${open ? 'rotate-90' : ''}`}>▶</span>
        </button>
      </div>
      <label className="flex flex-col gap-1 px-3 pt-2 text-xs text-stone-400">
        <span>
          Speed <span className="font-mono text-stone-200">{view.timeScale >= 60 ? `${Math.round(view.timeScale / 60)} min/s` : `${view.timeScale} s/s`}</span>
        </span>
        <input
          type="range"
          min={0}
          max={Math.log(3600)}
          step={0.01}
          value={Math.log(view.timeScale)}
          onChange={(e) => onChange({ timeScale: Math.max(1, Math.round(Math.exp(Number(e.target.value)))) })}
          className="accent-amber-400"
          aria-label="Animation speed"
        />
      </label>
      {open ? (
        <div className="flex flex-col gap-2 px-3 pb-3 pt-2">
          <div className="h-px bg-white/10" />
          <Toggle label="Pitch circles" checked={view.showPitch} onChange={(v) => onChange({ showPitch: v })} />
          <Toggle label="Real teeth" checked={view.showTeeth} onChange={(v) => onChange({ showTeeth: v })} />
          <Toggle label="Mesh lines" checked={view.showMeshLines} onChange={(v) => onChange({ showMeshLines: v })} />
          <Toggle label="Labels" checked={view.showLabels} onChange={(v) => onChange({ showLabels: v })} />
          <Button variant="ghost" onClick={onResetView}>
            Reset view
          </Button>
        </div>
      ) : (
        <div className="pb-2" />
      )}
    </div>
  )
}
