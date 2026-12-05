/**
 * Catalogues of modules you can actually cut.
 *
 * A wheel and the pinion it drives share one module, so a mesh is only
 * manufacturable if *both* a wheel cutter and a pinion cutter exist in that
 * module, and (for form cutters) a pinion cutter exists for that leaf count.
 *
 * Sources (checked December 2026):
 * - PP Thornton wheel cutters: https://ppthornton.com/product/wheel-cutter/
 * - PP Thornton pinion cutters: https://ppthornton.com/product/pinion-cutter/
 * - DIN 780 module series: https://www.eassistant.eu/fileadmin/dokumente/eassistant/etc/HTMLHandbuch/en/eAssistantHandbch6.html
 */

export type CutterKind = 'form' | 'hob' | 'free'

export interface CutterCatalog {
  id: string
  name: string
  maker: string
  kind: CutterKind
  profile: 'cycloidal' | 'involute' | 'any'
  /** Modules (mm) offered for wheel cutters. Empty for a free catalogue. */
  wheelModules: number[]
  /** Modules (mm) offered for pinion cutters. */
  pinionModules: number[]
  /** Leaf counts that have their own pinion cutter; null = any (hobbing generates any count). */
  pinionLeaves: number[] | null
  /** Price per cutter, for a rough tooling estimate. */
  pricePerCutter?: { min: number; max: number; currency: string; note: string }
  notes: string[]
  sources: { label: string; url: string }[]
}

const range = (from: number, to: number, step: number) => {
  const out: number[] = []
  for (let v = from; v <= to + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000)
  return out
}

const THORNTON_COMMON = [
  ...range(0.09, 0.2, 0.01),
  0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5,
]

export const PP_THORNTON: CutterCatalog = {
  id: 'pp-thornton',
  name: 'PP Thornton (UK)',
  maker: 'PP Thornton',
  kind: 'form',
  profile: 'cycloidal',
  wheelModules: [...THORNTON_COMMON, 0.525, 0.575].sort((a, b) => a - b),
  pinionModules: THORNTON_COMMON,
  pinionLeaves: [6, 7, 8, 10, 12, 16],
  pricePerCutter: { min: 72.5, max: 85.2, currency: '£', note: 'exc. VAT, per cutter, from the Thornton website' },
  notes: [
    'Cycloidal profile to BS 978 part 2, as Swiss NHS 56702 (wheels) and 56703 (pinions).',
    'Every wheel cutter below M 0.20 is round-bottomed; short-form wheel cutters start at M 0.20.',
    'Each pinion leaf count needs its own cutter: 6, 7, 8, 10, 12 or 16 leaves. There are no 9, 11 or 14-leaf cutters.',
    'Thornton lists modules and leaf counts separately, so ask them whether a small-module pinion cutter is in stock.',
  ],
  sources: [
    { label: 'Thornton wheel cutters', url: 'https://ppthornton.com/product/wheel-cutter/' },
    { label: 'Thornton pinion cutters', url: 'https://ppthornton.com/product/pinion-cutter/' },
  ],
}

export const DIN_780_S1: CutterCatalog = {
  id: 'din780-1',
  name: 'DIN 780 series 1 (hobbed)',
  maker: 'Any hob maker',
  kind: 'hob',
  profile: 'any',
  wheelModules: [0.05, 0.06, 0.08, 0.1, 0.12, 0.16, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0],
  pinionModules: [0.05, 0.06, 0.08, 0.1, 0.12, 0.16, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0],
  pinionLeaves: null,
  notes: [
    'The preferred standard module series. Industrial hob makers (for example Gloor, from M 0.05) make horological hobs to order.',
    'A hob generates any tooth count, but at these sizes each module and tooth count usually still gets a dedicated hob.',
  ],
  sources: [{ label: 'DIN 780 module series', url: 'https://www.eassistant.eu/fileadmin/dokumente/eassistant/etc/HTMLHandbuch/en/eAssistantHandbch6.html' }],
}

export const DIN_780_S12: CutterCatalog = {
  ...DIN_780_S1,
  id: 'din780-12',
  name: 'DIN 780 series 1 + 2 (hobbed)',
  wheelModules: [...DIN_780_S1.wheelModules, 0.055, 0.07, 0.09, 0.11, 0.14, 0.18, 0.22, 0.28, 0.35].sort((a, b) => a - b),
  pinionModules: [...DIN_780_S1.pinionModules, 0.055, 0.07, 0.09, 0.11, 0.14, 0.18, 0.22, 0.28, 0.35].sort((a, b) => a - b),
  notes: ['Series 2 fills the gaps of series 1. The standard says to use it only when series 1 will not do.', ...DIN_780_S1.notes.slice(1)],
}

export const FREE: CutterCatalog = {
  id: 'free',
  name: 'Free (any module)',
  maker: '—',
  kind: 'free',
  profile: 'any',
  wheelModules: [],
  pinionModules: [],
  pinionLeaves: null,
  notes: ['No tooling constraint. Modules are scaled continuously to fill the movement; you would need custom cutters.'],
  sources: [],
}

export const CATALOGS: CutterCatalog[] = [PP_THORNTON, DIN_780_S1, DIN_780_S12, FREE]
export const DEFAULT_CATALOG_ID = PP_THORNTON.id

export function getCatalog(id: string | undefined): CutterCatalog {
  return CATALOGS.find((c) => c.id === id) ?? PP_THORNTON
}

const eq = (a: number, b: number) => Math.abs(a - b) < 1e-6

/** Modules usable for a whole mesh: a wheel cutter AND a pinion cutter exist. */
export function meshModules(cat: CutterCatalog): number[] {
  return cat.wheelModules.filter((m) => cat.pinionModules.some((p) => eq(p, m)))
}

export function isModuleAvailable(cat: CutterCatalog, m: number): boolean {
  return cat.kind === 'free' || meshModules(cat).some((x) => eq(x, m))
}

export function isLeafCountAvailable(cat: CutterCatalog, leaves: number): boolean {
  return cat.pinionLeaves === null || cat.pinionLeaves.includes(leaves)
}

/** Largest available module ≤ m (or the smallest one if none is). */
export function floorModule(cat: CutterCatalog, m: number): number {
  const list = meshModules(cat)
  if (!list.length) return m
  let best = list[0]
  for (const x of list) if (x <= m + 1e-9) best = x
  return best
}

/** Next smaller available module, or null. */
export function prevModule(cat: CutterCatalog, m: number): number | null {
  const smaller = meshModules(cat).filter((x) => x < m - 1e-9)
  return smaller.length ? smaller[smaller.length - 1] : null
}

/** Next larger available module, or null. */
export function nextModule(cat: CutterCatalog, m: number): number | null {
  return meshModules(cat).find((x) => x > m + 1e-9) ?? null
}

export interface CutterNeed {
  kind: 'wheel' | 'pinion'
  module: number
  leaves?: number
  /** What the cutter is for, e.g. "Center wheel, third wheel". */
  usedFor: string[]
  available: boolean
}

/**
 * The set of cutters a design needs. Wheels of the same module share one
 * cutter; pinions share one only if module and leaf count both match.
 */
export function cutterList(
  cat: CutterCatalog,
  meshes: { driverLabel: string; drivenLabel: string; module: number; pinionLeaves: number }[],
): CutterNeed[] {
  const needs: CutterNeed[] = []
  const find = (kind: CutterNeed['kind'], module: number, leaves?: number) =>
    needs.find((n) => n.kind === kind && eq(n.module, module) && n.leaves === leaves)
  for (const m of meshes) {
    const w = find('wheel', m.module)
    if (w) w.usedFor.push(`${m.driverLabel} wheel`)
    else needs.push({ kind: 'wheel', module: m.module, usedFor: [`${m.driverLabel} wheel`], available: cat.kind === 'free' || cat.wheelModules.some((x) => eq(x, m.module)) })
    const p = find('pinion', m.module, m.pinionLeaves)
    if (p) p.usedFor.push(`${m.drivenLabel} pinion`)
    else
      needs.push({
        kind: 'pinion',
        module: m.module,
        leaves: m.pinionLeaves,
        usedFor: [`${m.drivenLabel} pinion`],
        available: cat.kind === 'free' || (cat.pinionModules.some((x) => eq(x, m.module)) && isLeafCountAvailable(cat, m.pinionLeaves)),
      })
  }
  return needs
}

/**
 * How common a module is, as a cutter you can actually get:
 * 0 standard  – DIN 780 series 1, the preferred sizes every gear-tool maker stocks
 * 1 second    – DIN 780 series 2, standard but second choice
 * 2 specialty – only in a horological catalogue (e.g. Thornton M 0.13, 0.525)
 * 3 custom    – in no catalogue: cutters must be made to order
 */
export type ModuleTier = 0 | 1 | 2 | 3
export const TIER_LABELS: Record<ModuleTier, string> = { 0: 'standard', 1: 'standard (2nd choice)', 2: 'specialty', 3: 'custom' }

export function moduleTier(m: number): ModuleTier {
  if (DIN_780_S1.wheelModules.some((x) => eq(x, m))) return 0
  if (DIN_780_S12.wheelModules.some((x) => eq(x, m))) return 1
  if (CATALOGS.some((c) => c.kind !== 'free' && meshModules(c).some((x) => eq(x, m)))) return 2
  return 3
}

/** Ranking penalty per mesh, in the same units as the solver's tooth-count cost. */
export const TIER_PENALTY: Record<ModuleTier, number> = { 0: 0, 1: 0.06, 2: 0.2, 3: 0.5 }
