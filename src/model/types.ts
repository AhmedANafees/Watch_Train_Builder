/** Arbors of a classic going train, in power-flow order. */
export const ARBOR_IDS = ['barrel', 'center', 'third', 'fourth', 'escape'] as const
export type ArborId = (typeof ARBOR_IDS)[number]

export const ARBOR_LABELS: Record<ArborId, string> = {
  barrel: 'Barrel',
  center: 'Center',
  third: 'Third',
  fourth: 'Fourth',
  escape: 'Escape',
}

/**
 * Tooth counts of the train.
 *
 * Power flows barrel → center → third → fourth → escape. On each step the
 * *wheel* of one arbor drives the *pinion* of the next, so there are four
 * meshes. The barrel has no pinion and the escape wheel drives no gear
 * (it drives the pallet fork), so it has no module of its own.
 */
export interface Teeth {
  barrelWheel: number
  centerPinion: number
  centerWheel: number
  thirdPinion: number
  thirdWheel: number
  fourthPinion: number
  fourthWheel: number
  escapePinion: number
  /** Teeth on the escape wheel. Each tooth gives two beats (tick + tock). */
  escapeWheel: number
}

/** One of the four wheel → pinion meshes. Index 0 is barrel → center. */
export interface MeshSpec {
  driver: ArborId
  driven: ArborId
  wheelTeeth: number
  pinionLeaves: number
  /** Module in mm, shared by the wheel and the pinion of this mesh. */
  module: number
}

export interface TrainDesign {
  /** Movement (caliber) diameter in mm. */
  movementDiameter: number
  /** Beats per hour, e.g. 28 800 = 4 Hz. */
  bph: number
  /** Turns of the mainspring available, for a power-reserve estimate. */
  barrelTurns: number
  teeth: Teeth
  /** Modules in mm for meshes [barrel→center, center→third, third→fourth, fourth→escape]. */
  modules: [number, number, number, number]
  /** Escape-wheel outside diameter in mm (it meshes with pallets, not a pinion). */
  escapeWheelDiameter: number
  /**
   * Layout. The center arbor sits at the movement center (0, 0).
   * Each entry is the absolute direction, in degrees, from the arbor that
   * drives it (barrel: direction *from center* to barrel).
   * 0° = 3 o'clock, angles grow clockwise (SVG y-down).
   */
  angles: Record<Exclude<ArborId, 'center'>, number>
  /** Cutter catalogue the modules must come from (see cutters.ts). Missing = PP Thornton. */
  cutterCatalog?: string
}

export interface Point {
  x: number
  y: number
}
