import { structuralOverlaps } from './geometry'
import type { Teeth, TrainDesign } from './types'

export interface SolverOptions {
  bph: number
  escapeTeeth: number
  /** Target hours for one turn of the barrel (typical 6–8 h). */
  barrelHoursPerTurn: number
  wheelMin: number
  wheelMax: number
  pinionMin: number
  pinionMax: number
  /** Barrel teeth are allowed a wider range than the other wheels. */
  barrelWheelMax: number
  /**
   * Relative module of each mesh [barrel, center, third, fourth]. Used to
   * reject trains where a wheel would be too big to clear the arbor of the
   * wheel that drives it.
   */
  moduleProportions: [number, number, number, number]
  /** Leaf counts that have a pinion cutter; null or missing = any. */
  allowedLeaves?: number[] | null
}

export const DEFAULT_SOLVER_OPTIONS: Omit<SolverOptions, 'bph' | 'escapeTeeth'> = {
  barrelHoursPerTurn: 7.5,
  wheelMin: 50,
  wheelMax: 120,
  pinionMin: 6,
  pinionMax: 14,
  barrelWheelMax: 120,
  moduleProportions: [1.7, 1.15, 1.0, 0.85],
}

export interface Solution {
  teeth: Teeth
  /** Lower is better. */
  cost: number
  barrelHoursPerTurn: number
}

interface MinuteTrain {
  centerWheel: number
  thirdPinion: number
  thirdWheel: number
  fourthPinion: number
  cost: number
}

/**
 * Center → fourth must multiply speed by exactly 60 (1 rev/h → 1 rev/min):
 *   (centerWheel / thirdPinion) · (thirdWheel / fourthPinion) = 60
 */
function minuteTrains(o: SolverOptions): MinuteTrain[] {
  const out: MinuteTrain[] = []
  for (let pt = Math.max(o.pinionMin, 6); pt <= o.pinionMax; pt++) {
    if (!leafOk(o, pt)) continue
    for (let pf = Math.max(o.pinionMin, 6); pf <= o.pinionMax; pf++) {
      if (!leafOk(o, pf)) continue
      const product = 60 * pt * pf
      for (let wc = o.wheelMin; wc <= o.wheelMax; wc++) {
        if (product % wc !== 0) continue
        const wt = product / wc
        if (wt < o.wheelMin || wt > o.wheelMax) continue
        const r1 = wc / pt
        const r2 = wt / pf
        // Prefer two similar step-ups, more pinion leaves, and the larger
        // ratio on the center → third step where there is more room.
        const balance = Math.abs(Math.log(r1 / r2))
        const leafPenalty = leafCost(pt) + leafCost(pf) - 0.004 * (pt + pf)
        const orderPenalty = r1 < r2 ? 0.05 : 0
        out.push({ centerWheel: wc, thirdPinion: pt, thirdWheel: wt, fourthPinion: pf, cost: balance + leafPenalty + orderPenalty })
      }
    }
  }
  return out.sort((a, b) => a.cost - b.cost)
}

/** Fewer leaves means rougher engagement; 8–12 is the comfortable zone. */
const leafOk = (o: SolverOptions, leaves: number) => !o.allowedLeaves || o.allowedLeaves.includes(leaves)

function leafCost(leaves: number): number {
  if (leaves < 7) return 0.6
  if (leaves < 8) return 0.25
  if (leaves > 12) return 0.1
  return 0
}

/**
 * Fourth → escape must give the escape speed demanded by the beat rate:
 *   fourthWheel / escapePinion = bph / (2 · escapeTeeth · 60)
 */
function escapeSteps(o: SolverOptions): { fourthWheel: number; escapePinion: number; cost: number }[] {
  const ratioNum = o.bph
  const ratioDen = 2 * o.escapeTeeth * 60
  const out: { fourthWheel: number; escapePinion: number; cost: number }[] = []
  for (let pe = Math.max(o.pinionMin, 6); pe <= o.pinionMax; pe++) {
    if (!leafOk(o, pe)) continue
    const num = ratioNum * pe
    if (num % ratioDen !== 0) continue
    const wf = num / ratioDen
    if (wf < o.wheelMin || wf > o.wheelMax + 40) continue
    const overSize = wf > o.wheelMax ? 0.3 : 0
    out.push({ fourthWheel: wf, escapePinion: pe, cost: leafCost(pe) + overSize })
  }
  return out.sort((a, b) => a.cost - b.cost)
}

function barrelSteps(o: SolverOptions): { barrelWheel: number; centerPinion: number; cost: number; hours: number }[] {
  const out: { barrelWheel: number; centerPinion: number; cost: number; hours: number }[] = []
  for (let pc = Math.max(o.pinionMin, 8); pc <= Math.max(o.pinionMax, 16); pc++) {
    if (!leafOk(o, pc)) continue
    for (let wb = o.wheelMin; wb <= o.barrelWheelMax; wb++) {
      const hours = wb / pc
      const err = Math.abs(hours - o.barrelHoursPerTurn) / o.barrelHoursPerTurn
      if (err > 0.15) continue
      // Center pinion carries the highest torque: favour sturdier pinions (10–14).
      const sturdiness = pc < 10 ? 0.15 * (10 - pc) : 0
      out.push({ barrelWheel: wb, centerPinion: pc, hours, cost: err * 4 + sturdiness })
    }
  }
  return out.sort((a, b) => a.cost - b.cost)
}

/**
 * How far (in mm at a 0.1 mm base module) the worst wheel overlaps the arbor
 * of the wheel driving it. These clearances do not depend on the layout.
 */
function clearanceViolation(teeth: Teeth, p: SolverOptions['moduleProportions']): number {
  const design: TrainDesign = {
    movementDiameter: 100,
    bph: 0,
    barrelTurns: 0,
    teeth,
    modules: p.map((x) => x * 0.1) as TrainDesign['modules'],
    escapeWheelDiameter: 0,
    angles: { barrel: 180, third: 0, fourth: 0, escape: 0 },
  }
  return Math.max(0, ...structuralOverlaps(design).filter((o) => o.wheel !== 'escape').map((o) => o.overlap))
}

/**
 * Enumerates tooth counts that make the center wheel turn exactly once per
 * hour and the fourth wheel exactly once per minute at the given beat rate.
 * Returns the best `limit` distinct solutions, best first. Trains whose
 * wheels cannot physically clear the neighbouring arbors are ranked last.
 */
export function solveTrain(o: SolverOptions, limit = 8): Solution[] {
  const minutes = minuteTrains(o)
  const escapes = escapeSteps(o)
  const barrels = barrelSteps(o)
  if (!escapes.length || !barrels.length || !minutes.length) return []
  const b = barrels[0]

  const solutions: Solution[] = []
  for (const mt of minutes) {
    for (const es of escapes) {
      const teeth: Teeth = {
        barrelWheel: b.barrelWheel,
        centerPinion: b.centerPinion,
        centerWheel: mt.centerWheel,
        thirdPinion: mt.thirdPinion,
        thirdWheel: mt.thirdWheel,
        fourthPinion: mt.fourthPinion,
        fourthWheel: es.fourthWheel,
        escapePinion: es.escapePinion,
        escapeWheel: o.escapeTeeth,
      }
      const violation = clearanceViolation(teeth, o.moduleProportions)
      const cost = mt.cost + es.cost + b.cost + (violation > 0 ? 5 + violation * 10 : 0)
      solutions.push({ teeth, cost, barrelHoursPerTurn: b.hours })
    }
  }
  return solutions.sort((a, b) => a.cost - b.cost).slice(0, limit)
}

/** Explains why the solver found nothing, for the UI. */
export function diagnoseNoSolution(o: SolverOptions): string | null {
  if (!escapeSteps(o).length) {
    const r = o.bph / (2 * o.escapeTeeth * 60)
    const leaves = o.allowedLeaves ? ` (pinion cutters exist for ${o.allowedLeaves.join(', ')} leaves only)` : ''
    return `No fourth-wheel/escape-pinion pair gives the required ${r.toFixed(3)}:1 step for ${o.bph} bph with a ${o.escapeTeeth}-tooth escape wheel${leaves}. Try another escape tooth count or widen the ranges.`
  }
  if (!barrelSteps(o).length) return 'No barrel/center-pinion pair gives a barrel turn near the requested hours.'
  if (!minuteTrains(o).length) return 'No center/third combination gives exactly 60:1 in this tooth range.'
  return null
}
