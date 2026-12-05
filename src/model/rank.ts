import { getCatalog, moduleTier, TIER_PENALTY, type ModuleTier } from './cutters'
import { autoArrange, fitModules, geometryIssues } from './geometry'
import type { Solution } from './solver'
import { toolingReport } from './tooling'
import type { TrainDesign } from './types'

/** Layout and tooling errors (collisions, overflow, uncuttable parts). Timekeeping is not a layout problem. */
export function designErrorCount(d: TrainDesign): number {
  return geometryIssues(d).filter((i) => i.level === 'error').length + toolingReport(d).problems.length
}

export interface RankedSolution extends Solution {
  /** The solution laid out and fitted in the current movement. */
  design: TrainDesign
  errors: number
  tiers: ModuleTier[]
  distinctCutters: number
  /** Tooth-count cost + module commonness + cutter count. Lower is better. */
  score: number
}

/**
 * Lays a tooth set out in the movement (current fold first, a quick re-fold
 * if that conflicts) and fits real modules, so it can be judged on the
 * cutters it would actually need.
 */
export function evaluateTeeth(base: TrainDesign, solution: Solution): RankedSolution {
  const withTeeth = { ...base, teeth: solution.teeth }
  let design = { ...withTeeth, modules: fitModules(withTeeth) }
  let errors = designErrorCount(design)
  if (errors > 0) {
    let d = { ...design, angles: autoArrange(design, 1, 700) }
    d = { ...d, modules: fitModules(d) }
    const e = designErrorCount(d)
    if (e < errors) {
      design = d
      errors = e
    }
  }
  const free = getCatalog(base.cutterCatalog).kind === 'free'
  const tiers = design.modules.map(moduleTier)
  const distinctCutters = toolingReport(design).needs.length
  const commonness = free ? 0 : tiers.reduce<number>((s, t) => s + TIER_PENALTY[t], 0)
  return { ...solution, design, errors, tiers, distinctCutters, score: solution.cost + commonness + 0.02 * distinctCutters }
}

/**
 * Orders solutions by what it takes to build them: first those that fit with
 * no conflicts, then by tooth-count quality plus how common their cutters
 * are. A train on standard DIN 780 modules beats one needing specialty or
 * custom cutters.
 */
export function rankSolutions(base: TrainDesign, solutions: Solution[]): RankedSolution[] {
  return solutions.map((s) => evaluateTeeth(base, s)).sort((a, b) => a.errors - b.errors || a.score - b.score)
}
