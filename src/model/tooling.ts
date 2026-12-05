import { cutterList, getCatalog, isLeafCountAvailable, isModuleAvailable, meshModules, type CutterNeed } from './cutters'
import { arborParts, FIT_MARGIN, structuralOverlaps, trainExtent } from './geometry'
import { meshes } from './kinematics'
import type { TrainDesign } from './types'
import { ARBOR_LABELS } from './types'

export interface ToolingReport {
  needs: CutterNeed[]
  /** Messages for meshes that cannot be cut with this catalogue. */
  problems: string[]
  cost: { min: number; max: number; currency: string } | null
}

export function toolingReport(design: TrainDesign): ToolingReport {
  const cat = getCatalog(design.cutterCatalog)
  const ms = meshes(design)
  const needs = cutterList(
    cat,
    ms.map((m) => ({ driverLabel: ARBOR_LABELS[m.driver], drivenLabel: ARBOR_LABELS[m.driven], module: m.module, pinionLeaves: m.pinionLeaves })),
  )
  const problems: string[] = []
  if (cat.kind !== 'free') {
    for (const m of ms) {
      const label = `${ARBOR_LABELS[m.driver]} → ${ARBOR_LABELS[m.driven].toLowerCase()}`
      if (!isModuleAvailable(cat, m.module)) problems.push(`${label}: no ${cat.maker} cutters in module ${m.module}. Use Auto-fit or pick a listed module.`)
      if (!isLeafCountAvailable(cat, m.pinionLeaves))
        problems.push(`${ARBOR_LABELS[m.driven]} pinion: ${cat.maker} has no ${m.pinionLeaves}-leaf pinion cutter (${cat.pinionLeaves!.join(', ')} only).`)
    }
    const smallest = Math.min(...meshModules(cat))
    const parts = arborParts(design)
    const tooBig = trainExtent(parts) > design.movementDiameter / 2 - FIT_MARGIN
    const collides = structuralOverlaps(design, parts).some((o) => o.overlap > 0)
    if ((tooBig || collides) && ms.some((m) => Math.abs(m.module - smallest) < 1e-9)) {
      problems.push(
        `The smallest ${cat.maker} module (${smallest} mm) is too coarse for a ${design.movementDiameter} mm movement with these tooth counts, so the train ${tooBig ? 'overflows' : 'collides'}. Lower the solver's wheel max, or switch to DIN 780 hobbed modules.`,
      )
    }
  }
  const price = cat.pricePerCutter
  const cost = price ? { min: needs.length * price.min, max: needs.length * price.max, currency: price.currency } : null
  return { needs, problems, cost }
}
