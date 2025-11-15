import React from 'react'
import { useGears } from '../context/GearContext'


export default function InputPanel() {
const { movementDiameter, setMovementDiameter, gears } = useGears()


return (
<div className="space-y-4">
<label className="block">
<div className="text-sm text-neutral-300">Movement diameter (mm)</div>
<input
type="number"
step="0.5"
min="8"
max="80"
value={movementDiameter}
onChange={e => setMovementDiameter(parseFloat(e.target.value || 0))}
className="mt-2 w-full px-2 py-1 rounded bg-neutral-700 text-white"
/>
</label>


<div className="text-sm text-neutral-300">Generated wheels</div>
<div className="grid gap-2">
{gears.map(g => (
<div key={g.id} className="flex items-center justify-between bg-neutral-800 p-2 rounded">
<div>
<div className="text-sm font-medium">{g.label}</div>
<div className="text-xs text-neutral-400">Teeth: {g.teeth} • module: {g.module.toFixed(3)} mm</div>
</div>
<div style={{width:24, height:24, background:g.color, borderRadius:999}} />
</div>
))}
</div>


</div>
)
}