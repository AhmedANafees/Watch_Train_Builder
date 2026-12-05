import { floorModule, getCatalog, moduleTier, nextModule, prevModule, TIER_PENALTY } from './cutters'
import { meshes } from './kinematics'
import { pinionDims, wheelDims } from './teeth'
import type { ArborId, Point, TrainDesign } from './types'
import { ARBOR_IDS, ARBOR_LABELS } from './types'

export const DRIVER_OF: Record<Exclude<ArborId, 'center'>, ArborId> = {
  barrel: 'center', // the barrel is positioned relative to the center arbor
  third: 'center',
  fourth: 'third',
  escape: 'fourth',
}

const NEXT: Partial<Record<ArborId, ArborId>> = { barrel: 'center', center: 'third', third: 'fourth', fourth: 'escape' }
const PREV: Partial<Record<ArborId, ArborId>> = { center: 'barrel', third: 'center', fourth: 'third', escape: 'fourth' }

export const FIT_MARGIN = 0.3 // mm kept clear inside the movement edge
const ARBOR_CLEARANCE = 0.1 // mm between a wheel tip and a foreign arbor

const rad = (deg: number) => (deg * Math.PI) / 180

/** Centre distance of a mesh: the pitch circles touch, a = m (Zw + Zp) / 2. */
export function centerDistance(module: number, wheelTeeth: number, pinionLeaves: number): number {
  return (module * (wheelTeeth + pinionLeaves)) / 2
}

export function arborPositions(design: TrainDesign): Record<ArborId, Point> {
  const ms = meshes(design)
  const d = ms.map((m) => centerDistance(m.module, m.wheelTeeth, m.pinionLeaves))
  const step = (from: Point, dist: number, angleDeg: number): Point => ({
    x: from.x + dist * Math.cos(rad(angleDeg)),
    y: from.y + dist * Math.sin(rad(angleDeg)),
  })
  const center = { x: 0, y: 0 }
  const barrel = step(center, d[0], design.angles.barrel)
  const third = step(center, d[1], design.angles.third)
  const fourth = step(third, d[2], design.angles.fourth)
  const escape = step(fourth, d[3], design.angles.escape)
  return { barrel, center, third, fourth, escape }
}

export interface ArborParts {
  id: ArborId
  pos: Point
  /** Wheel on this arbor (escape: the escape wheel). */
  wheel: { pitchRadius: number; outerRadius: number; rootRadius: number; teeth: number; module: number | null; matingLeaves: number | null }
  /** Pinion on this arbor, if any (the barrel has none). */
  pinion: { pitchRadius: number; outerRadius: number; rootRadius: number; leaves: number; module: number; matingTeeth: number } | null
  /**
   * Radius another wheel must clear. Other wheels sit at other heights than
   * this arbor's pinion, so what they must clear is the arbor shaft, taken
   * as 35 % of the pinion pitch radius (barrel: its hub, 30 % of the barrel).
   */
  obstacleRadius: number
}

export function arborParts(design: TrainDesign): Record<ArborId, ArborParts> {
  const pos = arborPositions(design)
  const [mb, mc, mt, mf] = meshes(design)
  const t = design.teeth
  const wheel = (z: number, zp: number, m: number) => ({ ...wheelDims(z, zp, m), teeth: z, module: m, matingLeaves: zp })
  const pinion = (zp: number, zw: number, m: number) => ({ ...pinionDims(zp, zw, m), leaves: zp, module: m, matingTeeth: zw })

  const barrelWheel = wheel(t.barrelWheel, t.centerPinion, mb.module)
  const escR = design.escapeWheelDiameter / 2
  const parts: Record<ArborId, Omit<ArborParts, 'obstacleRadius'>> = {
    barrel: { id: 'barrel', pos: pos.barrel, wheel: barrelWheel, pinion: null },
    center: { id: 'center', pos: pos.center, wheel: wheel(t.centerWheel, t.thirdPinion, mc.module), pinion: pinion(t.centerPinion, t.barrelWheel, mb.module) },
    third: { id: 'third', pos: pos.third, wheel: wheel(t.thirdWheel, t.fourthPinion, mt.module), pinion: pinion(t.thirdPinion, t.centerWheel, mc.module) },
    fourth: { id: 'fourth', pos: pos.fourth, wheel: wheel(t.fourthWheel, t.escapePinion, mf.module), pinion: pinion(t.fourthPinion, t.thirdWheel, mt.module) },
    escape: {
      id: 'escape',
      pos: pos.escape,
      wheel: { pitchRadius: escR, outerRadius: escR, rootRadius: escR * 0.74, teeth: t.escapeWheel, module: null, matingLeaves: null },
      pinion: pinion(t.escapePinion, t.fourthWheel, mf.module),
    },
  }
  const out = {} as Record<ArborId, ArborParts>
  for (const id of ARBOR_IDS) {
    const p = parts[id]
    out[id] = { ...p, obstacleRadius: p.pinion ? Math.max(0.12, p.pinion.pitchRadius * 0.35) : p.wheel.pitchRadius * 0.3 }
  }
  return out
}

/**
 * Layout-independent clearances: each wheel against the arbor of the wheel
 * driving it. Their distance is fixed by the previous mesh, so no folding
 * of the train can fix these; only tooth counts or modules can.
 * Returns the overlap in mm per wheel (<= 0 means it clears).
 */
export function structuralOverlaps(design: TrainDesign, parts = arborParts(design)): { wheel: ArborId; arbor: ArborId; overlap: number }[] {
  const out: { wheel: ArborId; arbor: ArborId; overlap: number }[] = []
  for (const id of ['center', 'third', 'fourth', 'escape'] as const) {
    const prev = PREV[id]!
    const a = parts[id]
    const b = parts[prev]
    const dist = Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y)
    out.push({ wheel: id, arbor: prev, overlap: a.wheel.outerRadius + b.obstacleRadius + ARBOR_CLEARANCE - dist })
  }
  return out
}

/** Furthest any part reaches from the movement centre. */
export function trainExtent(parts: Record<ArborId, ArborParts>): number {
  let max = 0
  for (const id of ARBOR_IDS) {
    const p = parts[id]
    const r = Math.max(p.wheel.outerRadius, p.pinion?.outerRadius ?? 0)
    max = Math.max(max, Math.hypot(p.pos.x, p.pos.y) + r)
  }
  return max
}

export interface GeometryIssue {
  level: 'error' | 'warn'
  message: string
  arbors: ArborId[]
}


export function geometryIssues(design: TrainDesign, parts = arborParts(design)): GeometryIssue[] {
  const issues: GeometryIssue[] = []
  const R = design.movementDiameter / 2
  for (const id of ARBOR_IDS) {
    const p = parts[id]
    const r = Math.max(p.wheel.outerRadius, p.pinion?.outerRadius ?? 0)
    const reach = Math.hypot(p.pos.x, p.pos.y) + r
    if (reach > R - FIT_MARGIN) {
      issues.push({ level: 'error', arbors: [id], message: `${ARBOR_LABELS[id]} wheel sticks out of the movement by ${(reach - (R - FIT_MARGIN)).toFixed(2)} mm.` })
    }
  }
  for (const a of ARBOR_IDS) {
    for (const b of ARBOR_IDS) {
      if (a === b || NEXT[a] === b) continue // a's wheel is supposed to reach b's pinion
      const pa = parts[a]
      const pb = parts[b]
      const dist = Math.hypot(pa.pos.x - pb.pos.x, pa.pos.y - pb.pos.y)
      const need = pa.wheel.outerRadius + pb.obstacleRadius + ARBOR_CLEARANCE
      if (dist < need) {
        issues.push({
          level: 'error',
          arbors: [a, b],
          message: `${ARBOR_LABELS[a]} wheel runs into the ${ARBOR_LABELS[b].toLowerCase()} arbor (${(need - dist).toFixed(2)} mm).`,
        })
      }
    }
  }
  // Wheels of non-adjacent arbors that overlap must be on different levels.
  for (let i = 0; i < ARBOR_IDS.length; i++) {
    for (let j = i + 2; j < ARBOR_IDS.length; j++) {
      const a = ARBOR_IDS[i]
      const b = ARBOR_IDS[j]
      if (PREV[b] === a) continue
      const pa = parts[a]
      const pb = parts[b]
      const dist = Math.hypot(pa.pos.x - pb.pos.x, pa.pos.y - pb.pos.y)
      if (dist < pa.wheel.outerRadius + pb.wheel.outerRadius) {
        issues.push({ level: 'warn', arbors: [a, b], message: `${ARBOR_LABELS[a]} and ${ARBOR_LABELS[b].toLowerCase()} wheels overlap in plan, so they must run at different heights.` })
      }
    }
  }
  return issues
}

/** Largest uniform scale of all modules for which the train fits inside the movement. */
function fitContinuous(design: TrainDesign): TrainDesign['modules'] {
  const R = design.movementDiameter / 2 - FIT_MARGIN
  const extentAt = (s: number) => trainExtent(arborParts({ ...design, modules: design.modules.map((m) => m * s) as TrainDesign['modules'] }))
  let lo = 0.01
  let hi = 1
  while (extentAt(hi) < R && hi < 1e3) hi *= 2
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (extentAt(mid) <= R) lo = mid
    else hi = mid
  }
  return design.modules.map((m) => m * lo) as TrainDesign['modules']
}

/**
 * Biggest modules that fit the movement. With a free catalogue all modules
 * scale together. With a cutter catalogue every mesh must use a module that
 * has cutters, so this searches the cutter sizes around the ideal value of
 * each mesh and keeps the combination that:
 *  1. fits inside the movement,
 *  2. lets every wheel clear the arbor of the wheel driving it,
 *  3. never grows a module further down the train (torque falls toward the escape),
 * scoring bigger (stronger) teeth, standard (DIN 780) cutter sizes over
 * specialty ones, and fewer distinct cutters.
 * If nothing fits, it returns the combination that overflows least.
 */
export function fitModules(design: TrainDesign): TrainDesign['modules'] {
  const cat = getCatalog(design.cutterCatalog)
  const ideal = fitContinuous(design)
  if (cat.kind === 'free') return ideal.map(roundModule) as TrainDesign['modules']

  const R = design.movementDiameter / 2 - FIT_MARGIN
  const candidates = ideal.map((m) => {
    const set = new Set<number>([floorModule(cat, m)])
    let x: number | null = floorModule(cat, m)
    for (let k = 0; k < 6 && x !== null; k++) {
      x = prevModule(cat, x)
      if (x !== null) set.add(x)
    }
    x = floorModule(cat, m)
    for (let k = 0; k < 4 && x !== null; k++) {
      x = nextModule(cat, x)
      if (x !== null) set.add(x)
    }
    return [...set]
  })

  let best: { mods: TrainDesign['modules']; score: number } | null = null
  let leastBad: { mods: TrainDesign['modules']; over: number } | null = null
  const mods = [0, 0, 0, 0] as TrainDesign['modules']
  const visit = (i: number) => {
    if (i === 4) {
      const d = { ...design, modules: [...mods] as TrainDesign['modules'] }
      const parts = arborParts(d)
      const over = trainExtent(parts) - R
      const clears = structuralOverlaps(d, parts).every((o) => o.overlap <= 0)
      if (over <= 0 && clears) {
        const distinct = new Set(mods.map((m) => m.toFixed(4))).size
        // Bigger teeth are stronger, but common cutter sizes and fewer cutters matter too.
        const commonness = mods.reduce((s, m) => s + TIER_PENALTY[moduleTier(m)], 0)
        const score = mods.reduce((s, m, k) => s + Math.log(m / ideal[k]), 0) - 0.03 * distinct - commonness
        if (!best || score > best.score) best = { mods: [...mods] as TrainDesign['modules'], score }
      } else {
        const bad = Math.max(0, over) + (clears ? 0 : 1)
        if (!leastBad || bad < leastBad.over) leastBad = { mods: [...mods] as TrainDesign['modules'], over: bad }
      }
      return
    }
    for (const m of candidates[i]) {
      if (i > 0 && m > mods[i - 1] + 1e-9) continue
      mods[i] = m
      visit(i + 1)
    }
  }
  visit(0)
  const chosen = (best ?? leastBad) as { mods: TrainDesign['modules'] } | null
  return chosen ? chosen.mods : (ideal.map((m) => floorModule(cat, m)) as TrainDesign['modules'])
}

/** Round down to 0.001 mm so a fitted module never pushes the train out. */
export function roundModule(m: number): number {
  return Math.floor(m * 1000) / 1000
}

/** Small deterministic PRNG so auto-arrange is reproducible. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Layout score: lower is better. Compactness first, then no collisions. */
export function layoutCost(design: TrainDesign): number {
  const parts = arborParts(design)
  const extent = trainExtent(parts)
  const R = design.movementDiameter / 2
  let cost = extent / R
  for (const issue of geometryIssues(design, parts)) {
    if (issue.message.includes('sticks out')) continue // handled by extent + module fit
    cost += issue.level === 'error' ? 2 : 0.08
  }
  return cost
}

/**
 * Folds the train to be as compact as possible without collisions, by a
 * seeded random search followed by local refinement of the four angles.
 */
export function autoArrange(design: TrainDesign, seed = 1, iterations = 2500): TrainDesign['angles'] {
  const rand = mulberry32(seed)
  const keys = ['barrel', 'third', 'fourth', 'escape'] as const
  let best = { ...design.angles }
  let bestCost = layoutCost(design)
  for (let i = 0; i < iterations; i++) {
    const explore = i < iterations * 0.4
    const cand = { ...best }
    for (const k of keys) {
      if (explore) cand[k] = rand() * 360
      else if (rand() < 0.5) cand[k] = best[k] + (rand() - 0.5) * 40 * (1 - i / iterations)
    }
    const c = layoutCost({ ...design, angles: cand })
    if (c < bestCost) {
      bestCost = c
      best = cand
    }
  }
  for (const k of keys) best[k] = ((Math.round(best[k] * 10) / 10) % 360 + 360) % 360
  return best
}
