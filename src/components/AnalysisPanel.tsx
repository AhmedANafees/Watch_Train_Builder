import { useMemo } from 'react'
import { arborParts, centerDistance, geometryIssues, trainExtent } from '../model/geometry'
import { getCatalog } from '../model/cutters'
import { toolingReport } from '../model/tooling'
import { arborSpeeds, kinematicChecks, meshes, powerReserveHours, ROTATION_SENSE } from '../model/kinematics'
import { ARBOR_IDS, ARBOR_LABELS } from '../model/types'
import { useStore } from '../state/store'
import { Section } from './ui'

function formatPeriod(revPerHour: number): string {
  const seconds = 3600 / revPerHour
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 2 : 1)} s`
  if (seconds < 3600) return `${(seconds / 60).toFixed(2)} min`
  return `${(seconds / 3600).toFixed(2)} h`
}

export default function AnalysisPanel() {
  const { state } = useStore()
  const d = state.design
  const speeds = arborSpeeds(d.teeth, d.bph)
  const parts = useMemo(() => arborParts(d), [d])
  const issues = useMemo(() => geometryIssues(d, parts), [d, parts])
  const kin = kinematicChecks(d.teeth, d.bph)
  const failedKin = kin.filter((c) => !c.ok)
  const reserve = powerReserveHours(d.teeth, d.bph, d.barrelTurns)
  const extent = trainExtent(parts)
  const catalog = getCatalog(d.cutterCatalog)
  const tooling = useMemo(() => toolingReport(d), [d])

  const errors = [
    ...failedKin.filter((c) => c.level === 'error').map((c) => c.message),
    ...issues.filter((i) => i.level === 'error').map((i) => i.message),
    ...tooling.problems,
  ]
  const warnings = [...failedKin.filter((c) => c.level === 'warn').map((c) => c.message), ...issues.filter((i) => i.level === 'warn').map((i) => i.message)]

  return (
    <div className="h-full overflow-y-auto">
      <Section title="Status">
        {errors.length === 0 && warnings.length === 0 ? (
          <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs leading-relaxed text-emerald-200">
            Train keeps time and fits: center 1 rev/h, fourth 1 rev/min, no collisions{catalog.kind === 'free' ? '.' : `, every part cuttable with ${catalog.name} cutters.`}
          </p>
        ) : (
          <ul className="space-y-1.5 text-xs leading-relaxed">
            {errors.map((m, i) => (
              <li key={`e${i}`} className="rounded-md border border-red-500/30 bg-red-500/10 p-2 text-red-200">
                {m}
              </li>
            ))}
            {warnings.map((m, i) => (
              <li key={`w${i}`} className="rounded-md border border-amber-500/25 bg-amber-500/10 p-2 text-amber-100/90">
                {m}
              </li>
            ))}
          </ul>
        )}
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
          <Stat label="Frequency" value={`${(d.bph / 7200).toFixed(1)} Hz`} />
          <Stat label="Power reserve" value={`${reserve.toFixed(1)} h`} />
          <Stat label="Barrel turn" value={formatPeriod(speeds.barrel)} />
          <Stat label="Train reach" value={`Ø ${(extent * 2).toFixed(2)} mm`} />
        </dl>
      </Section>

      <Section title="Speeds">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-stone-500">
              <th className="pb-1.5 text-left font-normal">Arbor</th>
              <th className="pb-1.5 text-right font-normal">rev/h</th>
              <th className="pb-1.5 text-right font-normal">1 turn</th>
              <th className="pb-1.5 text-right font-normal" title="Direction seen from the dial side">Dir</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {ARBOR_IDS.map((id) => (
              <tr key={id} className="border-t border-white/5">
                <td className="py-1.5 font-sans text-stone-300">{ARBOR_LABELS[id]}</td>
                <td className="py-1.5 text-right text-stone-200">{speeds[id] < 1 ? speeds[id].toFixed(4) : +speeds[id].toFixed(3)}</td>
                <td className="py-1.5 text-right text-stone-400">{formatPeriod(speeds[id])}</td>
                <td className="py-1.5 text-right text-stone-500">{ROTATION_SENSE[id] === 1 ? '↻' : '↺'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Meshes">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-stone-500">
              <th className="pb-1.5 text-left font-normal">Mesh</th>
              <th className="pb-1.5 text-right font-normal">Ratio</th>
              <th className="pb-1.5 text-right font-normal" title="Centre distance">a (mm)</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {meshes(d).map((m, i) => (
              <tr key={i} className="border-t border-white/5">
                <td className="py-1.5 font-sans text-stone-300">
                  {m.wheelTeeth}/{m.pinionLeaves}
                  <span className="ml-1 text-stone-500">
                    {ARBOR_LABELS[m.driver][0]}→{ARBOR_LABELS[m.driven][0]}
                  </span>
                </td>
                <td className="py-1.5 text-right text-stone-200">{(m.wheelTeeth / m.pinionLeaves).toFixed(3)}</td>
                <td className="py-1.5 text-right text-stone-400">{centerDistance(m.module, m.wheelTeeth, m.pinionLeaves).toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-[11px] leading-relaxed text-stone-500">
          Center → fourth: {((d.teeth.centerWheel * d.teeth.thirdWheel) / (d.teeth.thirdPinion * d.teeth.fourthPinion)).toFixed(4)} : 1 (needs 60)
        </p>
      </Section>

      <Section title="Sizes">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-stone-500">
              <th className="pb-1.5 text-left font-normal">Arbor</th>
              <th className="pb-1.5 text-right font-normal">Wheel Ø</th>
              <th className="pb-1.5 text-right font-normal">Pinion Ø</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {ARBOR_IDS.map((id) => (
              <tr key={id} className="border-t border-white/5">
                <td className="py-1.5 font-sans text-stone-300">{ARBOR_LABELS[id]}</td>
                <td className="py-1.5 text-right text-stone-200">{(parts[id].wheel.outerRadius * 2).toFixed(2)}</td>
                <td className="py-1.5 text-right text-stone-400">{parts[id].pinion ? (parts[id].pinion!.outerRadius * 2).toFixed(2) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-stone-500">Outside diameters, tooth tips included.</p>
      </Section>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-stone-900/70 px-2 py-1.5">
      <dt className="text-[10px] uppercase tracking-wider text-stone-500">{label}</dt>
      <dd className="font-mono text-[13px] text-stone-100">{value}</dd>
    </div>
  )
}
