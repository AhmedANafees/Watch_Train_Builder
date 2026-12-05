import type { ArborId, MeshSpec, Teeth, TrainDesign } from './types'

export const BEAT_RATES = [18000, 19800, 21600, 25200, 28800, 36000] as const

export function meshes(design: Pick<TrainDesign, 'teeth' | 'modules'>): MeshSpec[] {
  const t = design.teeth
  const m = design.modules
  return [
    { driver: 'barrel', driven: 'center', wheelTeeth: t.barrelWheel, pinionLeaves: t.centerPinion, module: m[0] },
    { driver: 'center', driven: 'third', wheelTeeth: t.centerWheel, pinionLeaves: t.thirdPinion, module: m[1] },
    { driver: 'third', driven: 'fourth', wheelTeeth: t.thirdWheel, pinionLeaves: t.fourthPinion, module: m[2] },
    { driver: 'fourth', driven: 'escape', wheelTeeth: t.fourthWheel, pinionLeaves: t.escapePinion, module: m[3] },
  ]
}

/** Escape-wheel speed in revolutions per hour: two beats per tooth. */
export function escapeRevPerHour(bph: number, escapeTeeth: number): number {
  return bph / (2 * escapeTeeth)
}

/**
 * Speed of every arbor in rev/h, worked backwards from the escapement,
 * which is what actually sets the pace of a watch.
 */
export function arborSpeeds(teeth: Teeth, bph: number): Record<ArborId, number> {
  const escape = escapeRevPerHour(bph, teeth.escapeWheel)
  const fourth = (escape * teeth.escapePinion) / teeth.fourthWheel
  const third = (fourth * teeth.fourthPinion) / teeth.thirdWheel
  const center = (third * teeth.thirdPinion) / teeth.centerWheel
  const barrel = (center * teeth.centerPinion) / teeth.barrelWheel
  return { barrel, center, third, fourth, escape }
}

/** Rotation sense of each arbor: every external mesh reverses direction. +1 = clockwise from the dial side. */
export const ROTATION_SENSE: Record<ArborId, 1 | -1> = {
  barrel: -1,
  center: 1,
  third: -1,
  fourth: 1,
  escape: -1,
}

export function powerReserveHours(teeth: Teeth, bph: number, barrelTurns: number): number {
  const s = arborSpeeds(teeth, bph)
  return barrelTurns / s.barrel
}

export interface Check {
  id: string
  ok: boolean
  /** 'error' breaks timekeeping; 'warn' is a design smell. */
  level: 'error' | 'warn'
  message: string
}

const REL_TOL = 1e-9

export function kinematicChecks(teeth: Teeth, bph: number): Check[] {
  const s = arborSpeeds(teeth, bph)
  const checks: Check[] = []
  const centerOk = Math.abs(s.center - 1) < REL_TOL
  checks.push({
    id: 'center-speed',
    ok: centerOk,
    level: 'error',
    message: centerOk
      ? 'Center wheel turns once per hour (drives the minute hand).'
      : `Center wheel turns ${s.center.toFixed(5)}×/h; it must be exactly 1 for the minute hand.`,
  })
  const fourthOk = Math.abs(s.fourth - 60) < 60 * REL_TOL
  checks.push({
    id: 'fourth-speed',
    ok: fourthOk,
    level: 'warn',
    message: fourthOk
      ? 'Fourth wheel turns once per minute (can carry a seconds hand).'
      : `Fourth wheel turns ${(s.fourth / 60).toFixed(4)}×/min; a seconds hand needs exactly 1.`,
  })
  for (const [name, leaves] of [
    ['center', teeth.centerPinion],
    ['third', teeth.thirdPinion],
    ['fourth', teeth.fourthPinion],
    ['escape', teeth.escapePinion],
  ] as const) {
    const ok = leaves >= 6
    checks.push({
      id: `pinion-${name}`,
      ok,
      level: 'warn',
      message: ok
        ? `${name} pinion: ${leaves} leaves.`
        : `${name} pinion has ${leaves} leaves; below 6 the engagement is very rough.`,
    })
  }
  return checks
}
