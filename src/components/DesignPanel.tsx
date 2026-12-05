import { useMemo, useState } from 'react'
import { CATALOGS, getCatalog, isLeafCountAvailable, isModuleAvailable, meshModules, moduleTier, TIER_LABELS } from '../model/cutters'
import { rankSolutions } from '../model/rank'
import { MODULE_PROPORTIONS } from '../model/defaults'
import { BEAT_RATES, meshes } from '../model/kinematics'
import { diagnoseNoSolution, solveTrain } from '../model/solver'
import { ARBOR_LABELS, type Teeth } from '../model/types'
import { useStore } from '../state/store'
import { Button, NumberField, Section } from './ui'

const sameTeeth = (a: Teeth, b: Teeth) => (Object.keys(a) as (keyof Teeth)[]).every((k) => a[k] === b[k])

export default function DesignPanel() {
  const { state, dispatch } = useStore()
  const { design, solver } = state
  const t = design.teeth
  const [seed, setSeed] = useState(1)

  const catalog = getCatalog(design.cutterCatalog)
  const solverOptions = { ...solver, bph: design.bph, escapeTeeth: t.escapeWheel, moduleProportions: MODULE_PROPORTIONS, allowedLeaves: catalog.pinionLeaves }
  // Rank by what each train takes to build in this movement: conflict-free first, then standard cutter sizes.
  const rankKey = JSON.stringify([solverOptions, design.movementDiameter, design.escapeWheelDiameter, design.cutterCatalog])
  const solutions = useMemo(() => rankSolutions(design, solveTrain(solverOptions, 12)).slice(0, 6), [rankKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const noSolution = solutions.length === 0 ? diagnoseNoSolution(solverOptions) : null

  const setTeeth = (key: keyof Teeth) => (v: number) => dispatch({ type: 'teeth', key, value: v })

  return (
    <div className="h-full overflow-y-auto">
      <Section title="Movement" collapsible>
        <div className="space-y-2">
          <NumberField
            label="Diameter"
            unit="mm"
            step={0.5}
            min={6}
            max={80}
            value={design.movementDiameter}
            onCommit={(v) => dispatch({ type: 'movementDiameter', value: v })}
            title="Scales the whole train with it"
          />
          <label className="flex items-center justify-between gap-2 text-sm">
            <span className="text-stone-300">Beat rate</span>
            <select
              value={design.bph}
              onChange={(e) => dispatch({ type: 'set', patch: { bph: Number(e.target.value) } })}
              className="w-[7.5rem] rounded-md border border-white/10 bg-stone-900 px-2 py-1 font-mono text-[13px] text-stone-100 outline-none focus:border-amber-400/70"
            >
              {BEAT_RATES.map((b) => (
                <option key={b} value={b}>
                  {b.toLocaleString()} · {b / 7200} Hz
                </option>
              ))}
            </select>
          </label>
          <NumberField label="Escape wheel teeth" min={5} max={40} value={t.escapeWheel} onCommit={setTeeth('escapeWheel')} />
          <NumberField
            label="Escape wheel Ø"
            unit="mm"
            step={0.05}
            min={0.5}
            max={40}
            digits={2}
            value={design.escapeWheelDiameter}
            onCommit={(v) => dispatch({ type: 'set', patch: { escapeWheelDiameter: v } })}
          />
          <NumberField
            label="Mainspring turns"
            step={0.5}
            min={1}
            max={30}
            value={design.barrelTurns}
            onCommit={(v) => dispatch({ type: 'set', patch: { barrelTurns: v } })}
            title="Usable barrel turns, for the power-reserve estimate"
          />
        </div>
      </Section>

      <Section title="Solver" collapsible>
        <p className="mb-3 text-xs leading-relaxed text-stone-500">
          Tooth counts that give exactly 1 rev/h on the center wheel and 1 rev/min on the fourth at {design.bph.toLocaleString()} bph, ranked by
          what they take to build here: conflict-free first, then standard cutter sizes. Click one to use it.
        </p>
        <div className="mb-3 space-y-2">
          <NumberField
            label="Barrel h / turn"
            step={0.5}
            min={2}
            max={20}
            value={solver.barrelHoursPerTurn}
            onCommit={(v) => dispatch({ type: 'solver', patch: { barrelHoursPerTurn: v } })}
          />
          <details className="group">
            <summary className="cursor-pointer text-xs text-stone-400 hover:text-stone-200">Tooth ranges</summary>
            <div className="mt-2 space-y-2">
              <NumberField label="Wheel min" min={20} max={solver.wheelMax} value={solver.wheelMin} onCommit={(v) => dispatch({ type: 'solver', patch: { wheelMin: v } })} />
              <NumberField label="Wheel max" min={solver.wheelMin} max={250} value={solver.wheelMax} onCommit={(v) => dispatch({ type: 'solver', patch: { wheelMax: v } })} />
              <NumberField label="Pinion min" min={5} max={solver.pinionMax} value={solver.pinionMin} onCommit={(v) => dispatch({ type: 'solver', patch: { pinionMin: v } })} />
              <NumberField label="Pinion max" min={solver.pinionMin} max={30} value={solver.pinionMax} onCommit={(v) => dispatch({ type: 'solver', patch: { pinionMax: v } })} />
            </div>
          </details>
        </div>
        {noSolution ? (
          <p className="rounded-md border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-200">{noSolution}</p>
        ) : (
          <ol className="space-y-1.5">
            {solutions.map((s, i) => {
              const active = sameTeeth(s.teeth, t)
              const st = s.teeth
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'applyDesign', design: s.design })}
                    className={`w-full rounded-md border px-2.5 py-2 text-left font-mono text-[11.5px] leading-5 transition ${
                      active ? 'border-amber-400/60 bg-amber-400/10 text-amber-100' : 'border-white/5 bg-stone-900/60 text-stone-300 hover:border-white/20'
                    }`}
                  >
                    <div>
                      {st.centerWheel}/{st.thirdPinion} · {st.thirdWheel}/{st.fourthPinion} · {st.fourthWheel}/{st.escapePinion}
                    </div>
                    <div className="text-stone-500">
                      barrel {st.barrelWheel}/{st.centerPinion} = {s.barrelHoursPerTurn.toFixed(2)} h/turn
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-stone-400">
                      <span>M {s.design.modules.map((m) => +m.toFixed(3)).join(' · ')}</span>
                      {s.errors > 0 ? (
                        <span className="text-red-300">{s.errors} conflict{s.errors > 1 ? 's' : ''}</span>
                      ) : catalog.kind === 'free' ? null : (
                        <TierBadge tiers={s.tiers} />
                      )}
                    </div>
                  </button>
                </li>
              )
            })}
          </ol>
        )}
      </Section>

      <Section title="Teeth" collapsible>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[11px] text-stone-500">
              <th className="pb-1 text-left font-normal">Arbor</th>
              <th className="pb-1 text-right font-normal">Pinion</th>
              <th className="pb-1 text-right font-normal">Wheel</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['barrel', null, 'barrelWheel'],
                ['center', 'centerPinion', 'centerWheel'],
                ['third', 'thirdPinion', 'thirdWheel'],
                ['fourth', 'fourthPinion', 'fourthWheel'],
                ['escape', 'escapePinion', 'escapeWheel'],
              ] as const
            ).map(([id, pk, wk]) => (
              <tr key={id}>
                <td className="py-1 text-stone-300">{ARBOR_LABELS[id]}</td>
                <td className="py-1 text-right">
                  {pk ? (
                    <TeethInput value={t[pk]} onCommit={setTeeth(pk)} invalid={!isLeafCountAvailable(catalog, t[pk])} title={isLeafCountAvailable(catalog, t[pk]) ? undefined : `No ${t[pk]}-leaf pinion cutter in ${catalog.name}`} />
                  ) : (
                    <span className="pr-2 text-stone-600">—</span>
                  )}
                </td>
                <td className="py-1 text-right">
                  <TeethInput value={t[wk]} onCommit={setTeeth(wk)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section
        title="Modules"
        collapsible
        action={
          <Button variant="primary" onClick={() => dispatch({ type: 'autoFit' })} title="Scale all modules together to fill the movement">
            Auto-fit
          </Button>
        }
      >
        <label className="mb-3 flex items-center justify-between gap-2 text-sm">
          <span className="text-stone-300">Cutters</span>
          <select
            value={catalog.id}
            onChange={(e) => dispatch({ type: 'catalog', id: e.target.value })}
            className="w-40 rounded-md border border-white/10 bg-stone-900 px-2 py-1 text-[13px] text-stone-100 outline-none focus:border-amber-400/70"
          >
            {CATALOGS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <div className="space-y-2">
          {meshes(design).map((m, i) => {
            const label = `${ARBOR_LABELS[m.driver]} → ${ARBOR_LABELS[m.driven].toLowerCase()}`
            if (catalog.kind === 'free')
              return (
                <NumberField
                  key={i}
                  label={label}
                  unit="mm"
                  step={0.001}
                  min={0.01}
                  max={2}
                  digits={3}
                  value={m.module}
                  onCommit={(v) => dispatch({ type: 'module', index: i, value: v })}
                />
              )
            const available = isModuleAvailable(catalog, m.module)
            const options = meshModules(catalog)
            return (
              <label key={i} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-stone-300">{label}</span>
                <span className="flex items-center gap-1">
                  <select
                    value={String(m.module)}
                    onChange={(e) => dispatch({ type: 'module', index: i, value: Number(e.target.value) })}
                    className={`w-20 rounded-md border bg-stone-900 px-1.5 py-1 text-right font-mono text-[13px] text-stone-100 outline-none focus:border-amber-400/70 ${
                      available ? 'border-white/10' : 'border-red-500/70'
                    }`}
                  >
                    {!available && <option value={String(m.module)}>{m.module} ✕</option>}
                    {options.map((o) => (
                      <option key={o} value={String(o)}>
                        {(String(o).split('.')[1]?.length ?? 0) < 2 ? o.toFixed(2) : String(o)}
                        {moduleTier(o) === 2 ? ' ★' : ''}
                      </option>
                    ))}
                  </select>
                  <span className="w-7 text-xs text-stone-500">mm</span>
                </span>
              </label>
            )
          })}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-stone-500">
          {catalog.kind === 'free'
            ? 'Any module allowed: Auto-fit scales them together to fill the movement.'
            : `Only modules with both a wheel and a pinion cutter in ${catalog.name}. Auto-fit prefers standard DIN 780 sizes; ★ marks specialty sizes.`}
        </p>
      </Section>

      <Section title="Layout" collapsible>
        <p className="mb-3 text-xs leading-relaxed text-stone-500">
          Drag any wheel on the canvas: it swings around the arbor that drives it, so every mesh stays exact. The center arbor stays at the movement center.
        </p>
        <Button
          variant="primary"
          onClick={() => {
            dispatch({ type: 'autoArrange', seed })
            setSeed((s) => s + 1)
          }}
          title="Fold the train as compactly as possible without collisions, then fit modules"
        >
          Auto-arrange
        </Button>
      </Section>
    </div>
  )
}

function TierBadge({ tiers }: { tiers: number[] }) {
  const worst = Math.max(...tiers) as 0 | 1 | 2 | 3
  const special = tiers.filter((t) => t >= 2).length
  const styles = ['text-emerald-300', 'text-emerald-200/80', 'text-amber-300', 'text-red-300'][worst]
  const text = worst === 0 ? 'all standard' : worst === 1 ? 'standard' : `${special} ${TIER_LABELS[worst]}`
  return (
    <span className={styles} title="DIN 780 series 1 = standard, series 2 = standard (2nd choice), catalogue-only = specialty">
      {text}
    </span>
  )
}

function TeethInput({ value, onCommit, invalid, title }: { value: number; onCommit: (v: number) => void; invalid?: boolean; title?: string }) {
  return (
    <span className="inline-block w-20">
      <NumberField label="" value={value} min={3} max={400} onCommit={onCommit} invalid={invalid} title={title} />
    </span>
  )
}
