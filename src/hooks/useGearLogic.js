import { useEffect } from 'react'
import { distance, ensureMeshConstraint } from '../utils/gearMath'


// A light-weight constraint resolver run when a gear is moved
export function useGearLogic(gears, setAllGears) {
useEffect(() => {
// no-op here; exposing function might be cleaner, but keep placeholder for future physics.
}, [gears, setAllGears])


// function that snaps a moving gear to mesh with the nearest neighbor if within threshold
function onGearMoved(movedGear) {
// find the closest gear (other than itself)
let min = Infinity
let nearest = null
for (const g of gears) {
if (g.id === movedGear.id) continue
const d = distance(movedGear, g)
if (d < min) { min = d; nearest = g }
}
if (!nearest) return movedGear


const touchDistance = movedGear.radius + nearest.radius
const snapThreshold = Math.max(2, touchDistance * 0.35) // mm heuristic


if (min < touchDistance + snapThreshold && min > touchDistance - 0.01) {
// snap to nominal mesh
const pos = ensureMeshConstraint(movedGear, nearest)
return { ...movedGear, x: pos.x, y: pos.y }
}


return movedGear
}


return { onGearMoved }
}