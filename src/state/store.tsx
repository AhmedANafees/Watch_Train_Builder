import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react'
import { buildDesign, MODULE_PROPORTIONS, resolveConflicts, type Resolution } from '../model/defaults'
import { getCatalog } from '../model/cutters'
import { rankSolutions } from '../model/rank'
import { autoArrange, fitModules } from '../model/geometry'
import { DEFAULT_SOLVER_OPTIONS, solveTrain, type SolverOptions } from '../model/solver'
import type { ArborId, Teeth, TrainDesign } from '../model/types'

export interface ViewOptions {
  showPitch: boolean
  showTeeth: boolean
  showMeshLines: boolean
  showLabels: boolean
  animate: boolean
  /** Simulated seconds per real second. */
  timeScale: number
}

export type SolverSettings = Omit<SolverOptions, 'bph' | 'escapeTeeth' | 'moduleProportions'>

export interface AppState {
  design: TrainDesign
  past: TrainDesign[]
  future: TrainDesign[]
  solver: SolverSettings
  view: ViewOptions
  /** Short message about something the app did on its own, e.g. re-folding the train. */
  notice: string | null
}

type Action =
  | { type: 'set'; patch: Partial<TrainDesign>; history?: boolean }
  | { type: 'teeth'; key: keyof Teeth; value: number }
  | { type: 'module'; index: number; value: number }
  | { type: 'angle'; id: Exclude<ArborId, 'center'>; deg: number }
  | { type: 'movementDiameter'; value: number }
  | { type: 'checkpoint' }
  | { type: 'applyTeeth'; teeth: Teeth }
  | { type: 'applyDesign'; design: TrainDesign }
  | { type: 'autoFit' }
  | { type: 'catalog'; id: string }
  | { type: 'autoArrange'; seed: number }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset' }
  | { type: 'load'; design: TrainDesign }
  | { type: 'solver'; patch: Partial<SolverSettings> }
  | { type: 'view'; patch: Partial<ViewOptions> }
  | { type: 'dismissNotice' }

const HISTORY_LIMIT = 100

function commit(state: AppState, design: TrainDesign, notice: string | null = null): AppState {
  return { ...state, design, notice, past: [...state.past, state.design].slice(-HISTORY_LIMIT), future: [] }
}

function describe(r: Resolution, cause: string): string | null {
  if (!r.action) return r.errorsAfter > 0 ? `${cause} left ${r.errorsAfter} conflict${r.errorsAfter > 1 ? 's' : ''} that re-folding could not fix.` : null
  const what = r.action === 'rearranged' ? 'Re-arranged the wheels' : 'Re-fitted the modules'
  return r.errorsAfter === 0
    ? `${cause} caused ${r.errorsBefore} conflict${r.errorsBefore > 1 ? 's' : ''}. ${what} to clear ${r.errorsBefore > 1 ? 'them' : 'it'}.`
    : `${cause} caused ${r.errorsBefore} conflicts. ${what}; ${r.errorsAfter} remain, and those come from the tooth counts themselves, so no layout can fix them.`
}

/** Commit a tooth change, re-folding the train first if it now collides or overflows. */
function commitResolved(state: AppState, design: TrainDesign, cause: string): AppState {
  const r = resolveConflicts(design)
  return commit(state, r.design, describe(r, cause))
}

function teethInRange(t: Teeth, o: SolverSettings): boolean {
  const wheels = [t.centerWheel, t.thirdWheel, t.fourthWheel]
  const pinions = [t.centerPinion, t.thirdPinion, t.fourthPinion, t.escapePinion]
  return (
    wheels.every((w) => w >= o.wheelMin && w <= o.wheelMax + (w === t.fourthWheel ? 40 : 0)) &&
    t.barrelWheel >= o.wheelMin &&
    t.barrelWheel <= o.barrelWheelMax &&
    pinions.every((p) => p >= o.pinionMin && p <= Math.max(o.pinionMax, p === t.centerPinion ? 16 : 0))
  )
}

function reducer(state: AppState, action: Action): AppState {
  const d = state.design
  switch (action.type) {
    case 'set':
      return action.history === false ? { ...state, design: { ...d, ...action.patch } } : commit(state, { ...d, ...action.patch })
    case 'teeth':
      if (!Number.isFinite(action.value) || action.value < 3) return state
      return commitResolved(state, { ...d, teeth: { ...d.teeth, [action.key]: Math.round(action.value) } }, 'That tooth count')
    case 'module': {
      if (!Number.isFinite(action.value) || action.value <= 0) return state
      const modules = [...d.modules] as TrainDesign['modules']
      modules[action.index] = action.value
      return commit(state, { ...d, modules })
    }
    case 'angle':
      // Dragging: no history entry per pointer move; the drag start makes one checkpoint.
      return { ...state, design: { ...d, angles: { ...d.angles, [action.id]: ((action.deg % 360) + 360) % 360 } } }
    case 'checkpoint':
      return { ...state, past: [...state.past, d].slice(-HISTORY_LIMIT), future: [] }
    case 'movementDiameter': {
      if (!Number.isFinite(action.value) || action.value < 6 || action.value > 80) return state
      // Scale the whole design so the layout keeps its proportions.
      const k = action.value / d.movementDiameter
      const scaled: TrainDesign = {
        ...d,
        movementDiameter: action.value,
        modules: d.modules.map((m) => Math.round(m * k * 1000) / 1000) as TrainDesign['modules'],
        escapeWheelDiameter: Math.round(d.escapeWheelDiameter * k * 100) / 100,
      }
      // With a cutter catalogue, scaled modules would fall between cutter sizes: re-fit.
      return commit(state, getCatalog(d.cutterCatalog).kind === 'free' ? scaled : { ...scaled, modules: fitModules(scaled) })
    }
    case 'applyTeeth': {
      const next = { ...d, teeth: action.teeth }
      return commitResolved(state, { ...next, modules: fitModules(next) }, 'The new tooth counts')
    }
    case 'applyDesign':
      // A ranked solver solution, already laid out with the cutters it was ranked on.
      return commitResolved(state, action.design, 'That train')
    case 'autoFit':
      return commit(state, { ...d, modules: fitModules(d) })
    case 'catalog': {
      const next = { ...d, cutterCatalog: action.id }
      return commit(state, { ...next, modules: fitModules(next) })
    }
    case 'autoArrange': {
      const arranged = { ...d, angles: autoArrange(d, action.seed) }
      return commit(state, { ...arranged, modules: fitModules(arranged) })
    }
    case 'undo': {
      const prev = state.past[state.past.length - 1]
      if (!prev) return state
      return { ...state, design: prev, past: state.past.slice(0, -1), future: [d, ...state.future], notice: null }
    }
    case 'redo': {
      const [next, ...rest] = state.future
      if (!next) return state
      return { ...state, design: next, past: [...state.past, d], future: rest, notice: null }
    }
    case 'reset':
      return commit(state, buildDesign(d.movementDiameter, d.bph, d.teeth.escapeWheel, d.cutterCatalog))
    case 'load':
      return commit(state, action.design)
    case 'solver': {
      const solver = { ...state.solver, ...action.patch }
      const next = { ...state, solver }
      // If the current train no longer fits the new tooth range, switch to the best one that does.
      if (!teethInRange(d.teeth, solver)) {
        const cat = getCatalog(d.cutterCatalog)
        const solutions = solveTrain(
          { ...solver, bph: d.bph, escapeTeeth: d.teeth.escapeWheel, moduleProportions: MODULE_PROPORTIONS, allowedLeaves: cat.pinionLeaves },
          12,
        )
        // Rank by what each train takes to build (conflict-free first, then common
        // cutter sizes), and take the best one that can be laid out cleanly.
        let pick: { design: TrainDesign; r: Resolution } | null = null
        for (const ranked of rankSolutions(d, solutions).slice(0, 6)) {
          const candidate = { ...d, teeth: ranked.teeth, modules: fitModules({ ...d, teeth: ranked.teeth }) }
          const r = resolveConflicts(candidate)
          if (!pick || r.errorsAfter < pick.r.errorsAfter) pick = { design: candidate, r }
          if (r.errorsAfter === 0) break
        }
        if (pick) return commit(next, pick.r.design, describe(pick.r, 'The new tooth range') ?? 'Switched to a train inside the new tooth range.')
        return { ...next, notice: 'No train fits the new tooth range; kept the current one.' }
      }
      // Same teeth, but tidy up any conflicts that are already there.
      const r = resolveConflicts(d)
      return r.action ? commit(next, r.design, describe(r, 'The current layout')) : { ...next, notice: null }
    }
    case 'dismissNotice':
      return { ...state, notice: null }
    case 'view':
      return { ...state, view: { ...state.view, ...action.patch } }
  }
}

const STORAGE_KEY = 'watch-train-builder:v1'

export function isTrainDesign(x: unknown): x is TrainDesign {
  if (!x || typeof x !== 'object') return false
  const d = x as Record<string, unknown>
  const t = d.teeth as Record<string, unknown> | undefined
  const a = d.angles as Record<string, unknown> | undefined
  return (
    typeof d.movementDiameter === 'number' &&
    typeof d.bph === 'number' &&
    typeof d.barrelTurns === 'number' &&
    typeof d.escapeWheelDiameter === 'number' &&
    Array.isArray(d.modules) &&
    d.modules.length === 4 &&
    d.modules.every((m) => typeof m === 'number' && m > 0) &&
    !!t &&
    ['barrelWheel', 'centerPinion', 'centerWheel', 'thirdPinion', 'thirdWheel', 'fourthPinion', 'fourthWheel', 'escapePinion', 'escapeWheel'].every(
      (k) => typeof t[k] === 'number' && (t[k] as number) >= 3,
    ) &&
    !!a &&
    ['barrel', 'third', 'fourth', 'escape'].every((k) => typeof a[k] === 'number') &&
    (d.cutterCatalog === undefined || typeof d.cutterCatalog === 'string')
  )
}

function initialState(): AppState {
  let design: TrainDesign | null = null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (isTrainDesign(parsed)) design = parsed
  } catch {
    // storage unavailable or corrupt: start fresh
  }
  return {
    design: design ?? buildDesign(),
    past: [],
    future: [],
    solver: { ...DEFAULT_SOLVER_OPTIONS },
    view: { showPitch: true, showTeeth: false, showMeshLines: true, showLabels: true, animate: false, timeScale: 60 },
    notice: null,
  }
}

const Ctx = createContext<{ state: AppState; dispatch: Dispatch<Action> } | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.design))
    } catch {
      // ignore quota / privacy-mode errors
    }
  }, [state.design])
  return <Ctx.Provider value={{ state, dispatch }}>{children}</Ctx.Provider>
}

export function useStore() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>')
  return ctx
}

