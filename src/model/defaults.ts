import { getCatalog, DEFAULT_CATALOG_ID } from './cutters'
import { autoArrange, fitModules } from './geometry'
import { solveTrain, DEFAULT_SOLVER_OPTIONS } from './solver'
import { designErrorCount, rankSolutions } from './rank'
import type { TrainDesign } from './types'

/** Relative module sizes per mesh: the barrel mesh carries the most torque. */
export const MODULE_PROPORTIONS: TrainDesign['modules'] = [1.7, 1.15, 1.0, 0.85]

export function defaultEscapeDiameter(movementDiameter: number): number {
  return Math.round(movementDiameter * 0.17 * 100) / 100
}

function arrangeAndFit(base: TrainDesign): TrainDesign {
  let design = { ...base, modules: fitModules(base) }
  design = { ...design, angles: autoArrange(design) }
  return { ...design, modules: fitModules(design) }
}

export { designErrorCount }
const errorCount = designErrorCount

export interface Resolution {
  design: TrainDesign
  /** What was done, for the UI; null if nothing needed doing. */
  action: 'refit' | 'rearranged' | null
  errorsBefore: number
  errorsAfter: number
}

/**
 * If a design has layout or tooling errors, fix them without touching the
 * tooth counts. First it re-folds the wheels (several auto-arrange seeds)
 * keeping the modules; if that clears everything it stops there. Otherwise
 * it also considers a module re-fit and re-folded + re-fitted layouts, and
 * keeps the one with the fewest errors, then the biggest teeth.
 */
export function resolveConflicts(design: TrainDesign): Resolution {
  const before = errorCount(design)
  if (before === 0) return { design, action: null, errorsBefore: 0, errorsAfter: 0 }
  // 1. Re-fold the wheels and keep the modules (and so the cutters) as they are.
  for (let seed = 1; seed <= 4; seed++) {
    const d = { ...design, angles: autoArrange(design, seed) }
    if (errorCount(d) === 0) return { design: d, action: 'rearranged', errorsBefore: before, errorsAfter: 0 }
  }
  // 2. Otherwise re-fold and re-fit the modules together (a plain re-fit is the last resort).
  const strength = (d: TrainDesign) => d.modules.reduce((s, m) => s + Math.log(m), 0)
  const refit = { ...design, modules: fitModules(design) }
  const candidates: { design: TrainDesign; action: Resolution['action'] }[] = [{ design: refit, action: 'refit' }]
  for (let seed = 1; seed <= 4; seed++) {
    let d = { ...design, angles: autoArrange(design, seed) }
    d = { ...d, modules: fitModules(d) }
    candidates.push({ design: d, action: 'rearranged' })
  }
  let best: Resolution = { design, action: null, errorsBefore: before, errorsAfter: before }
  let bestStrength = -Infinity
  for (const c of candidates) {
    const e = errorCount(c.design)
    const s = strength(c.design)
    // Fewest errors wins; on a tie a re-folded layout beats a plain re-fit, then bigger teeth win.
    const better =
      e < best.errorsAfter ||
      (e === best.errorsAfter &&
        best.action !== null &&
        ((c.action === 'rearranged' && best.action === 'refit') || (c.action === best.action && s > bestStrength + 1e-9)))
    if (better) {
      best = { design: c.design, action: c.action, errorsBefore: before, errorsAfter: e }
      bestStrength = s
    }
  }
  return best
}

/**
 * Builds a complete, solved, arranged and fitted design. The solver's best
 * tooth sets are ranked by what they take to build (no conflicts first, then
 * standard cutter sizes), and the winner is fully arranged and fitted.
 */
export function buildDesign(movementDiameter = 26, bph = 21600, escapeTeeth = 15, cutterCatalog = DEFAULT_CATALOG_ID): TrainDesign {
  const solutions = solveTrain({ ...DEFAULT_SOLVER_OPTIONS, bph, escapeTeeth, allowedLeaves: getCatalog(cutterCatalog).pinionLeaves }, 12)
  if (!solutions.length) throw new Error(`No train found for ${bph} bph and ${escapeTeeth} escape teeth`)
  const base: TrainDesign = {
    movementDiameter,
    bph,
    barrelTurns: 6.5,
    teeth: solutions[0].teeth,
    modules: MODULE_PROPORTIONS.map((p) => p * 0.1) as TrainDesign['modules'],
    escapeWheelDiameter: defaultEscapeDiameter(movementDiameter),
    angles: { barrel: 215, third: 330, fourth: 40, escape: 110 },
    cutterCatalog,
  }
  let fallback: { design: TrainDesign; errors: number } | null = null
  for (const r of rankSolutions(base, solutions).slice(0, 4)) {
    const design = arrangeAndFit(r.design)
    const errors = errorCount(design)
    if (errors === 0) return design
    if (!fallback || errors < fallback.errors) fallback = { design, errors }
  }
  return fallback!.design
}
