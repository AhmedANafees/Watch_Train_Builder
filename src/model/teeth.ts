/**
 * Watch tooth profiles, in the classic cycloidal system used by watchmakers.
 *
 * - The wheel addendum is an epicycloid traced by a circle of half the
 *   pinion's pitch radius rolling on the wheel's pitch circle. The matching
 *   pinion flank is then a straight radial line.
 * - Pinion leaves have radial flanks and a rounded (semicircular) tip, as is
 *   usual for going-train pinions that are only ever driven.
 *
 * Proportions follow typical horological practice, all in multiples of the
 * module m: wheel tooth 1.41 m thick on the pitch circle, pinion leaf 1.05 m,
 * wheel addendum capped at 1.6 m (ogival point usually comes first).
 */

export const WHEEL_TOOTH_THICKNESS = 1.41
export const PINION_LEAF_THICKNESS = 1.05
export const MAX_WHEEL_ADDENDUM = 1.6
export const CLEARANCE = 0.4

export interface Pt {
  x: number
  y: number
}

const polar = (r: number, a: number): Pt => ({ x: r * Math.cos(a), y: r * Math.sin(a) })
const f = (n: number) => (Math.abs(n) < 1e-9 ? '0' : n.toFixed(4))

/**
 * One side of a wheel tooth's addendum, for a tooth centred on angle 0,
 * starting on the pitch circle at angle -halfAngle and curving toward the
 * tooth centre. Stops at the ogival point (angle 0) or at the addendum cap.
 */
export function wheelAddendumCurve(wheelTeeth: number, pinionLeaves: number, m: number, samples = 24): { points: Pt[]; height: number } {
  const R = (wheelTeeth * m) / 2
  const b = (pinionLeaves * m) / 4 // rolling circle = half the pinion pitch radius
  const k = (R + b) / b
  const halfAngle = (WHEEL_TOOTH_THICKNESS * m) / 2 / R
  const cap = R + MAX_WHEEL_ADDENDUM * m
  const rot = (p: Pt): Pt => {
    const c = Math.cos(-halfAngle)
    const s = Math.sin(-halfAngle)
    return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
  }
  const at = (t: number) => rot({ x: (R + b) * Math.cos(t) - b * Math.cos(k * t), y: (R + b) * Math.sin(t) - b * Math.sin(k * t) })

  // Find the parameter where the curve meets the tooth centre line or the cap.
  const reachesEnd = (t: number) => {
    const p = at(t)
    return Math.atan2(p.y, p.x) >= 0 || Math.hypot(p.x, p.y) >= cap
  }
  let hi = 1e-3
  while (!reachesEnd(hi) && hi < Math.PI) hi *= 1.5
  let lo = 0
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2
    if (reachesEnd(mid)) hi = mid
    else lo = mid
  }
  const tEnd = hi
  const points: Pt[] = []
  for (let i = 0; i <= samples; i++) points.push(at((tEnd * i) / samples))
  // Clamp the end exactly onto the centre line / cap.
  const last = points[points.length - 1]
  const lastR = Math.min(Math.hypot(last.x, last.y), cap)
  const lastA = Math.min(Math.atan2(last.y, last.x), 0)
  points[points.length - 1] = polar(lastR, lastA)
  return { points, height: lastR - R }
}

export interface WheelDims {
  pitchRadius: number
  outerRadius: number
  rootRadius: number
}

const heightCache = new Map<string, number>()
/** Wheel addendum height (to the ogival point or the cap), memoised. */
export function wheelAddendumHeight(wheelTeeth: number, pinionLeaves: number, m: number): number {
  const key = `${wheelTeeth}|${pinionLeaves}|${m}`
  let h = heightCache.get(key)
  if (h === undefined) {
    h = wheelAddendumCurve(wheelTeeth, pinionLeaves, m, 2).height
    if (heightCache.size > 5000) heightCache.clear()
    heightCache.set(key, h)
  }
  return h
}

export function wheelDims(wheelTeeth: number, pinionLeaves: number, m: number): WheelDims {
  const pitchRadius = (wheelTeeth * m) / 2
  const height = wheelAddendumHeight(wheelTeeth, pinionLeaves, m)
  const pinionAddendum = (PINION_LEAF_THICKNESS * m) / 2
  return {
    pitchRadius,
    outerRadius: pitchRadius + height,
    rootRadius: pitchRadius - (pinionAddendum + CLEARANCE * m),
  }
}

export function pinionDims(pinionLeaves: number, wheelTeeth: number, m: number): WheelDims {
  const pitchRadius = (pinionLeaves * m) / 2
  const halfAngle = Math.min((PINION_LEAF_THICKNESS * m) / 2 / pitchRadius, Math.PI / pinionLeaves * 0.9)
  const tipRadius = pitchRadius * Math.sin(halfAngle)
  const wheelAdd = wheelAddendumHeight(wheelTeeth, pinionLeaves, m)
  return {
    pitchRadius,
    outerRadius: pitchRadius * Math.cos(halfAngle) + tipRadius,
    rootRadius: Math.max(pitchRadius - (wheelAdd + CLEARANCE * m), pitchRadius * 0.3),
  }
}

/** Full wheel outline as an SVG path. A tooth is centred on `phase` (radians). */
export function wheelPath(wheelTeeth: number, pinionLeaves: number, m: number, phase = 0): string {
  const { points } = wheelAddendumCurve(wheelTeeth, pinionLeaves, m)
  const { pitchRadius: R, rootRadius } = wheelDims(wheelTeeth, pinionLeaves, m)
  const halfAngle = (WHEEL_TOOTH_THICKNESS * m) / 2 / R
  const step = (2 * Math.PI) / wheelTeeth
  const mirrored = [...points].reverse().map((p) => ({ x: p.x, y: -p.y }))
  const parts: string[] = []
  for (let i = 0; i < wheelTeeth; i++) {
    const c = phase + i * step
    const cs = Math.cos(c)
    const sn = Math.sin(c)
    const rot = (p: Pt): Pt => ({ x: p.x * cs - p.y * sn, y: p.x * sn + p.y * cs })
    const rootL = polar(rootRadius, c - halfAngle)
    if (i === 0) parts.push(`M${f(rootL.x)} ${f(rootL.y)}`)
    else parts.push(`A${f(rootRadius)} ${f(rootRadius)} 0 0 1 ${f(rootL.x)} ${f(rootL.y)}`)
    for (const p of points) {
      const q = rot(p)
      parts.push(`L${f(q.x)} ${f(q.y)}`)
    }
    for (const p of mirrored) {
      const q = rot(p)
      parts.push(`L${f(q.x)} ${f(q.y)}`)
    }
    const rootR = polar(rootRadius, c + halfAngle)
    parts.push(`L${f(rootR.x)} ${f(rootR.y)}`)
  }
  const first = polar(rootRadius, phase - halfAngle)
  parts.push(`A${f(rootRadius)} ${f(rootRadius)} 0 0 1 ${f(first.x)} ${f(first.y)}Z`)
  return parts.join('')
}

/** Pinion outline. A leaf is centred on `phase` (radians). */
export function pinionPath(pinionLeaves: number, wheelTeeth: number, m: number, phase = 0): string {
  const { pitchRadius: r, rootRadius } = pinionDims(pinionLeaves, wheelTeeth, m)
  const halfAngle = Math.min((PINION_LEAF_THICKNESS * m) / 2 / r, Math.PI / pinionLeaves * 0.9)
  const tipR = r * Math.sin(halfAngle)
  const step = (2 * Math.PI) / pinionLeaves
  const parts: string[] = []
  for (let i = 0; i < pinionLeaves; i++) {
    const c = phase + i * step
    // Flanks are radial: same polar angle as their pitch point.
    const rootL = polar(rootRadius, c - halfAngle)
    const pitchL = polar(r, c - halfAngle)
    const pitchR = polar(r, c + halfAngle)
    const rootR = polar(rootRadius, c + halfAngle)
    if (i === 0) parts.push(`M${f(rootL.x)} ${f(rootL.y)}`)
    else parts.push(`A${f(rootRadius)} ${f(rootRadius)} 0 0 1 ${f(rootL.x)} ${f(rootL.y)}`)
    parts.push(`L${f(pitchL.x)} ${f(pitchL.y)}`)
    parts.push(`A${f(tipR)} ${f(tipR)} 0 0 1 ${f(pitchR.x)} ${f(pitchR.y)}`)
    parts.push(`L${f(rootR.x)} ${f(rootR.y)}`)
  }
  const first = polar(rootRadius, phase - halfAngle)
  parts.push(`A${f(rootRadius)} ${f(rootRadius)} 0 0 1 ${f(first.x)} ${f(first.y)}Z`)
  return parts.join('')
}

/**
 * Simplified Swiss club-tooth escape wheel. Teeth lean in the direction of
 * rotation `sense` (+1 clockwise, -1 counter-clockwise).
 */
export function escapeWheelPath(teeth: number, diameter: number, sense: 1 | -1, phase = 0): string {
  const Ro = diameter / 2
  const Rr = Ro * 0.74
  const step = (2 * Math.PI) / teeth
  // Tooth outline in (u, r): u is the fraction of a tooth pitch, measured
  // in the direction of rotation; the locking tip sits at u = 0.
  const profile: [number, number][] = [
    [-0.6, Rr],
    [-0.45, Rr * 1.03],
    [-0.22, Ro * 0.93],
    [0, Ro],
    [0.05, Rr * 1.02],
    [0.1, Rr],
  ]
  const parts: string[] = []
  for (let i = 0; i < teeth; i++) {
    const c = phase + i * step
    profile.forEach(([u, r], j) => {
      const p = polar(r, c + sense * u * step)
      parts.push(`${i === 0 && j === 0 ? 'M' : 'L'}${f(p.x)} ${f(p.y)}`)
    })
  }
  parts.push('Z')
  return parts.join('')
}

/** Crossings (spokes) cut out of a wheel, as extra subpaths for fill-rule evenodd. */
export function crossingsPath(rimInner: number, hubOuter: number, spokes: number, spokeWidth: number, phase = 0): string {
  if (rimInner - hubOuter < spokeWidth * 1.5) return ''
  const step = (2 * Math.PI) / spokes
  const parts: string[] = []
  for (let i = 0; i < spokes; i++) {
    const a0 = phase + i * step
    const a1 = a0 + step
    const dRim = spokeWidth / 2 / rimInner
    const dHub = spokeWidth / 2 / hubOuter
    const p1 = polar(hubOuter, a0 + dHub)
    const p2 = polar(rimInner, a0 + dRim)
    const p3 = polar(rimInner, a1 - dRim)
    const p4 = polar(hubOuter, a1 - dHub)
    const large = a1 - dRim - (a0 + dRim) > Math.PI ? 1 : 0
    parts.push(
      `M${f(p1.x)} ${f(p1.y)}L${f(p2.x)} ${f(p2.y)}A${f(rimInner)} ${f(rimInner)} 0 ${large} 1 ${f(p3.x)} ${f(p3.y)}L${f(p4.x)} ${f(p4.y)}A${f(hubOuter)} ${f(hubOuter)} 0 0 0 ${f(p1.x)} ${f(p1.y)}Z`,
    )
  }
  return parts.join('')
}
