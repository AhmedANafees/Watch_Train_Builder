import { describe, expect, it } from 'vitest'
import { DIN_780_S1, isModuleAvailable, meshModules, moduleTier, PP_THORNTON } from './cutters'
import { rankSolutions } from './rank'
import { toolingReport } from './tooling'
import { toolingCsv, toolingHtml, toolingRows } from './toolingExport'
import { exportSize, FRAME_FACTOR, isValidScale, PX_PER_MM, strokeForExport } from './svgExport'
import { buildDesign, designErrorCount, resolveConflicts } from './defaults'
import { arborParts, autoArrange, centerDistance, fitModules, geometryIssues, trainExtent, FIT_MARGIN } from './geometry'
import { arborSpeeds, BEAT_RATES, escapeRevPerHour, kinematicChecks, powerReserveHours } from './kinematics'
import { DEFAULT_SOLVER_OPTIONS, solveTrain } from './solver'
import { escapeWheelPath, pinionPath, wheelAddendumCurve, wheelPath } from './teeth'
import type { Teeth } from './types'

const classic: Teeth = {
  barrelWheel: 80,
  centerPinion: 10,
  centerWheel: 80,
  thirdPinion: 10,
  thirdWheel: 75,
  fourthPinion: 10,
  fourthWheel: 80,
  escapePinion: 8,
  escapeWheel: 15,
}

describe('kinematics', () => {
  it('escape wheel speed comes from the beat rate', () => {
    // 18 000 bph, 15 teeth → 600 rev/h → 10 rev/min
    expect(escapeRevPerHour(18000, 15)).toBe(600)
  })

  it('computes arbor speeds for a classic 18 000 bph train', () => {
    const s = arborSpeeds(classic, 18000)
    expect(s.escape).toBe(600)
    expect(s.fourth).toBeCloseTo(60)
    expect(s.third).toBeCloseTo(8)
    expect(s.center).toBeCloseTo(1)
    expect(s.barrel).toBeCloseTo(1 / 8)
    expect(kinematicChecks(classic, 18000).every((c) => c.ok)).toBe(true)
  })

  it('flags a train that is off', () => {
    // Speeds are set by the escapement, so a wrong third wheel only upsets the center...
    const failedThird = kinematicChecks({ ...classic, thirdWheel: 76 }, 18000).filter((c) => !c.ok).map((c) => c.id)
    expect(failedThird).toEqual(['center-speed'])
    // ...while a wrong fourth wheel upsets everything downstream of the escape.
    const failedFourth = kinematicChecks({ ...classic, fourthWheel: 81 }, 18000).filter((c) => !c.ok).map((c) => c.id)
    expect(failedFourth).toEqual(['center-speed', 'fourth-speed'])
  })

  it('power reserve = barrel turns × hours per barrel turn', () => {
    expect(powerReserveHours(classic, 18000, 6)).toBeCloseTo(48)
  })
})

describe('solver', () => {
  for (const bph of BEAT_RATES) {
    for (const escapeTeeth of [15, 20]) {
      it(`finds exact trains for ${bph} bph, ${escapeTeeth}-tooth escape`, () => {
        const solutions = solveTrain({ ...DEFAULT_SOLVER_OPTIONS, bph, escapeTeeth })
        expect(solutions.length).toBeGreaterThan(0)
        for (const sol of solutions) {
          const s = arborSpeeds(sol.teeth, bph)
          expect(s.center).toBeCloseTo(1, 12)
          expect(s.fourth).toBeCloseTo(60, 10)
        }
      })
    }
  }

  it('respects tooth ranges', () => {
    const o = { ...DEFAULT_SOLVER_OPTIONS, bph: 28800, escapeTeeth: 20, wheelMin: 60, wheelMax: 100, pinionMin: 8, pinionMax: 12 }
    for (const { teeth } of solveTrain(o)) {
      for (const w of [teeth.centerWheel, teeth.thirdWheel]) expect(w).toBeGreaterThanOrEqual(60)
      for (const w of [teeth.centerWheel, teeth.thirdWheel]) expect(w).toBeLessThanOrEqual(100)
      for (const p of [teeth.thirdPinion, teeth.fourthPinion, teeth.escapePinion]) expect(p).toBeGreaterThanOrEqual(8)
    }
  })
})

describe('geometry', () => {
  it('centre distance is the sum of pitch radii', () => {
    expect(centerDistance(0.1, 80, 10)).toBeCloseTo(4.5)
  })

  it('meshing arbors sit exactly one centre distance apart', () => {
    const d = buildDesign()
    const p = arborParts(d)
    const dist = Math.hypot(p.third.pos.x - p.fourth.pos.x, p.third.pos.y - p.fourth.pos.y)
    expect(dist).toBeCloseTo(p.third.wheel.pitchRadius + p.fourth.pinion!.pitchRadius, 9)
  })

  it('default designs fit and have no collisions', () => {
    for (const D of [18, 26, 34]) {
      const d = buildDesign(D, 21600, 15, 'free')
      expect(trainExtent(arborParts(d))).toBeLessThanOrEqual(D / 2 - FIT_MARGIN + 1e-9)
      expect(geometryIssues(d).filter((i) => i.level === 'error')).toEqual([])
    }
  })

  it('fitModules scales a train to fill the movement', () => {
    const d = buildDesign(26)
    const bigger = { ...d, movementDiameter: 40 }
    const fitted = { ...bigger, modules: fitModules(bigger) }
    expect(fitted.modules[0]).toBeGreaterThan(d.modules[0])
    expect(trainExtent(arborParts(fitted))).toBeLessThanOrEqual(20 - FIT_MARGIN)
  })

  it('auto-arrange is deterministic', () => {
    const d = buildDesign()
    expect(autoArrange(d, 7, 500)).toEqual(autoArrange(d, 7, 500))
  })
})

describe('tooth profiles', () => {
  it('wheel addendum is within the usual ogival range', () => {
    const { height } = wheelAddendumCurve(80, 10, 1)
    expect(height).toBeGreaterThan(1.0)
    expect(height).toBeLessThanOrEqual(1.6)
  })

  it('produces finite SVG paths', () => {
    for (const d of [wheelPath(80, 10, 0.1), pinionPath(8, 75, 0.1), escapeWheelPath(15, 4, -1)]) {
      expect(d).toMatch(/^M/)
      expect(d).not.toMatch(/NaN|Infinity/)
    }
  })
})

describe('cutter catalogues', () => {
  it('PP Thornton mesh modules need both a wheel and a pinion cutter', () => {
    const mods = meshModules(PP_THORNTON)
    expect(mods).toContain(0.1)
    expect(mods).toContain(0.55)
    expect(mods).not.toContain(0.525) // wheel cutter only
    expect(Math.min(...mods)).toBe(0.09)
  })

  it('default designs use only real cutters', () => {
    for (const D of [26, 34]) {
      const d = buildDesign(D)
      const report = toolingReport(d)
      expect(report.problems).toEqual([])
      for (const m of d.modules) expect(isModuleAvailable(PP_THORNTON, m)).toBe(true)
      expect(trainExtent(arborParts(d))).toBeLessThanOrEqual(D / 2 - FIT_MARGIN + 1e-9)
      // modules never grow down the train
      for (let i = 1; i < 4; i++) expect(d.modules[i]).toBeLessThanOrEqual(d.modules[i - 1])
    }
  })

  it('explains when even the smallest cutters are too big for the movement', () => {
    const d = buildDesign(18)
    expect(d.modules[3]).toBe(0.09)
    expect(toolingReport(d).problems.join(' ')).toMatch(/smallest/)
  })

  it('solver only uses pinion leaf counts that have cutters', () => {
    const allowed = PP_THORNTON.pinionLeaves!
    for (const s of solveTrain({ ...DEFAULT_SOLVER_OPTIONS, bph: 28800, escapeTeeth: 15, allowedLeaves: allowed })) {
      for (const p of [s.teeth.centerPinion, s.teeth.thirdPinion, s.teeth.fourthPinion, s.teeth.escapePinion]) expect(allowed).toContain(p)
    }
  })

  it('DIN 780 fitting snaps to the series', () => {
    const d = buildDesign(26, 21600, 15, DIN_780_S1.id)
    for (const m of d.modules) expect(DIN_780_S1.wheelModules).toContain(m)
  })

  it('flags off-catalogue modules and leaf counts', () => {
    const d = buildDesign()
    const bad = { ...d, modules: [0.123, d.modules[1], d.modules[2], d.modules[3]] as typeof d.modules, teeth: { ...d.teeth, thirdPinion: 9 } }
    const problems = toolingReport(bad).problems.join(' ')
    expect(problems).toMatch(/module 0.123/)
    expect(problems).toMatch(/9-leaf/)
  })
})

describe('conflict resolution', () => {
  it('re-folds the train when a tooth change makes it collide', () => {
    const d = buildDesign()
    // A much bigger fourth wheel with the same layout runs into things.
    const changed = { ...d, teeth: { ...d.teeth, fourthWheel: 112, escapePinion: 8 } }
    const before = designErrorCount(changed)
    const r = resolveConflicts(changed)
    expect(r.errorsAfter).toBeLessThanOrEqual(before)
    if (before > 0) expect(r.action).not.toBeNull()
    expect(r.design.teeth).toEqual(changed.teeth) // never touches tooth counts
  })

  it('leaves a clean design alone', () => {
    const d = buildDesign()
    expect(resolveConflicts(d)).toMatchObject({ action: null, design: d })
  })
})

describe('module commonness', () => {
  it('tiers modules by how standard their cutters are', () => {
    expect(moduleTier(0.1)).toBe(0) // DIN 780 series 1
    expect(moduleTier(0.14)).toBe(1) // series 2
    expect(moduleTier(0.13)).toBe(2) // Thornton only
    expect(moduleTier(0.123)).toBe(3) // nowhere
  })

  it('ranks conflict-free trains first, then by score', () => {
    const d = buildDesign()
    const ranked = rankSolutions(d, solveTrain({ ...DEFAULT_SOLVER_OPTIONS, bph: d.bph, escapeTeeth: 15, allowedLeaves: PP_THORNTON.pinionLeaves }, 12))
    for (let i = 1; i < ranked.length; i++) {
      const a = ranked[i - 1]
      const b = ranked[i]
      expect(a.errors < b.errors || (a.errors === b.errors && a.score <= b.score)).toBe(true)
    }
  })

  it('the default design avoids specialty cutter sizes', () => {
    expect(buildDesign().modules.map(moduleTier).every((t) => t <= 1)).toBe(true)
  })
})

describe('tooling export', () => {
  it('CSV lists every cutter with a header block', () => {
    const d = buildDesign()
    const csv = toolingCsv(d)
    const rows = toolingRows(d)
    expect(rows.length).toBe(toolingReport(d).needs.length)
    for (const r of rows) expect(csv).toContain(r.cutter)
    expect(csv).toMatch(/^Watch Train Builder: cutter list/)
    expect(csv).toContain('"Center wheel, ') // multi-use cells are quoted when they contain commas
  })

  it('HTML is a complete, escaped document', () => {
    const html = toolingHtml(buildDesign())
    expect(html).toMatch(/^<!DOCTYPE html>/)
    expect(html).toContain('<table>')
    expect(html).not.toMatch(/undefined|NaN/)
  })
})

describe('SVG export scaling', () => {
  it('true size frames the movement plus margin in mm', () => {
    const s = exportSize(26, 1)
    expect(s.frameMm).toBeCloseTo(26 * FRAME_FACTOR)
    expect(s.mm).toBeCloseTo(s.frameMm)
    expect(s.px).toBeCloseTo((s.mm * 96) / 25.4)
  })

  it('scale multiplies the output size', () => {
    expect(exportSize(26, 10).mm).toBeCloseTo(exportSize(26, 1).mm * 10)
  })

  it('screen-pixel strokes print the same width at any scale', () => {
    for (const scale of [1, 10]) expect(strokeForExport(1.5, scale) * scale * PX_PER_MM).toBeCloseTo(1.5)
  })

  it('rejects silly scales', () => {
    expect(isValidScale(0)).toBe(false)
    expect(isValidScale(NaN)).toBe(false)
    expect(isValidScale(10)).toBe(true)
  })
})
