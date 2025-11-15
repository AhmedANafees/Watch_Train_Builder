import React from 'react'
import { useGears } from '../context/GearContext'


export default function InfoPanel() {
    const { gears } = useGears()


    function computeOverallRatio() {
        // naive ratio: multiply successive gear ratios: barrel teeth / center teeth * center/third * ... * fourth/escape
        const map = Object.fromEntries(gears.map(g => [g.id, g]))
        if (!map.barrel || !map.center || !map.third || !map.fourth || !map.escape) return null
        const r = (map.barrel.teeth / map.center.teeth) * (map.center.teeth / map.third.teeth) * (map.third.teeth / map.fourth.teeth) * (map.fourth.teeth / map.escape.teeth)
        return r
    }

    const ratio = computeOverallRatio()


    return (
        <aside className="w-72 p-4 bg-neutral-800 border-l border-neutral-700 flex-shrink-0">
            <h2 className="text-sm font-semibold mb-3">Info</h2>
            <div className="space-y-2 text-sm text-neutral-300">
                {gears.map(g => (
                    <div key={g.id} className="flex items-center justify-between">
                        <div>
                            <div className="font-medium">{g.label}</div>
                            <div className="text-xs text-neutral-400">D: {g.pitchDiameter.toFixed(2)} mm • R: {g.radius.toFixed(2)} mm</div>
                        </div>
                        <div className="text-xs">{g.teeth}t</div>
                    </div>
                ))}


                <div className="mt-3 text-xs text-neutral-400">Overall gear ratio (barrel : escape)</div>
                <div className="font-mono mt-1">{ratio ? ratio.toFixed(4) + ':1' : '—'}</div>
            </div>
        </aside>
    )
}