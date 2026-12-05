/** Preset export scales: 1 = true size (1 drawing mm = 1 mm), 10 = ten times larger. */
export const EXPORT_SCALES = [1, 2, 5, 10, 20] as const

/** The exported frame shows the whole movement plus a margin, as the canvas does at zoom 1. */
export const FRAME_FACTOR = 1.18

/** CSS reference resolution: 96 px per inch. */
export const PX_PER_MM = 96 / 25.4

export function exportSize(movementDiameter: number, scale: number): { frameMm: number; mm: number; px: number } {
  const frameMm = movementDiameter * FRAME_FACTOR
  const mm = frameMm * scale
  return { frameMm, mm, px: mm * PX_PER_MM }
}

export function isValidScale(scale: number): boolean {
  return Number.isFinite(scale) && scale >= 0.1 && scale <= 200
}

export function formatScale(scale: number): string {
  return `${+scale.toFixed(2)}:1`
}

/**
 * Screen lines are drawn with non-scaling strokes measured in screen pixels.
 * Not every SVG viewer supports that, so for export a stroke of `px` screen
 * pixels becomes a normal stroke in drawing units (mm) that prints `px` wide
 * at the chosen scale.
 */
export function strokeForExport(px: number, scale: number): number {
  return px / (scale * PX_PER_MM)
}
