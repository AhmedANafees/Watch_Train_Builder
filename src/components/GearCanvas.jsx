import React, { useRef, useState } from 'react'
import { useGears } from '../context/GearContext'
import Gear from './Gear'
import useDrag from '../hooks/useDrag'
import { useGearLogic } from '../hooks/useGearLogic'

export default function GearCanvas() {
const containerRef = useRef(null)
const { movementDiameter, gears, updateGear, setAllGears } = useGears()
const [activeId, setActiveId] = useState(null)
const svgRef = useRef(null)


const { onGearMoved } = useGearLogic(gears, setAllGears)


// pointer handlers
function handlePointerDown(e, gear) {
    e.stopPropagation()
    setActiveId(gear.id)
    // store pointer id on the svg for move events
    svgRef.current._dragging = { id: gear.id, pointerId: e.pointerId, originX: e.clientX, originY: e.clientY }
}

function onMove(e) {
if (!svgRef.current || !svgRef.current._dragging) return
const d = svgRef.current._dragging
if (e.pointerId !== d.pointerId) return


// convert client coords into svg coordinates (assuming no transforms)
const rect = svgRef.current.getBoundingClientRect()
const svgX = (e.clientX - rect.left) * (svgRef.current.viewBox.baseVal.width / rect.width)
const svgY = (e.clientY - rect.top) * (svgRef.current.viewBox.baseVal.height / rect.height)


const gear = gears.find(g => g.id === d.id)
if (!gear) return


let moved = { ...gear, x: svgX, y: svgY }
moved = onGearMoved(moved)
updateGear(gear.id, { x: moved.x, y: moved.y })
}

function onUp(e) {
if (!svgRef.current || !svgRef.current._dragging) return
delete svgRef.current._dragging
setActiveId(null)
}


// attach pointermove listner to window for safety
useDrag(svgRef, { onMove: onMove, onEnd: onUp })


// compute viewbox to match movement diameter in mm (let's map mm to units 1:1)
const padding = movementDiameter * 0.35
const vbSize = movementDiameter + padding * 2
const vbX = -padding
const vbY = -padding
return (
<div className="flex-1 relative p-4">
<svg
ref={svgRef}
viewBox={`${vbX} ${vbY} ${vbSize} ${vbSize}`}
className="w-full h-full bg-neutral-900 canvas-border rounded-lg"
>
{/* movement circle */}
<circle cx={movementDiameter/2} cy={movementDiameter/2} r={movementDiameter/2} fill="none" stroke="#2b2b2b" strokeWidth={0.25} />


{/* draw meshes (lines between meshing gears) */}
{gears.map((g, i) => (
<React.Fragment key={g.id}>
{/* label baseline */}
<Gear gear={g} onPointerDown={handlePointerDown} />
</React.Fragment>
))}
</svg>
</div>
)
}