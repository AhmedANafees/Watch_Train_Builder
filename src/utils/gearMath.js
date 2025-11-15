/**
* gearMath: pure functions for generating gear trains and recomputing module/pitch diameters
* Notes:
* - We use a simplified approach: module = pitchDiameter / numberOfTeeth
* - We'll choose realistic tooth counts for a watch train and scale them to fit inside movement diameter.
*/


// named wheel ids in order from power -> escape
export const WHEEL_ORDER = ['barrel', 'center', 'third', 'fourth', 'escape']


// sensible default tooth counts (classic approximate watch train counts)
const DEFAULT_TEETH = {
barrel: 72, // barrel barrel arbor typically large
center: 60,
third: 48,
fourth: 40,
escape: 15
}


// colors for simple visualization
const COLORS = {
barrel: '#D9A441',
center: '#9FB4C7',
third: '#BFA2D9',
fourth: '#F3C1C1',
escape: '#C9E7A8'
}

export function generateDefaultTrain(movementDiameter) {
// movementDiameter in mm; we will place wheels on a horizontal line centered vertically.
const radius = movementDiameter / 2


// start with default teeth and estimate pitch diameters with a provisional module
// choose module so that the sum of pitch radii roughly fits inside radius * 1.6 (loose packing)


const counts = WHEEL_ORDER.map(id => DEFAULT_TEETH[id])


// provisional module guess
const totalPitchDiam = counts.reduce((s, t) => s + t, 0) * 0.01 // small base
let module = Math.max(0.15, movementDiameter / (counts.reduce((s,t)=>s+t,0) * 1.6))

// build gear objects
// place them along X from left to right roughly
const gap = movementDiameter * 0.04
let x = radius * 0.1

const gears = WHEEL_ORDER.map((id, i) => {
const teeth = DEFAULT_TEETH[id]
const pitchDiameter = teeth * module
const r = pitchDiameter / 2
const gear = {
id,
label: id[0].toUpperCase() + id.slice(1),
teeth,
module,
pitchDiameter,
radius: r,
x: x + r,
y: radius, // center vertically inside movement
color: COLORS[id]
}
x += pitchDiameter + gap
return gear
})

return recomputeModulesAndDiameters(gears)
}

export function recomputeModulesAndDiameters(gears) {
// ensure all modules are identical for meshing; pick a module that fits the movement
if (!gears || gears.length === 0) return gears

// choose module as the mean of pitchDiameter / teeth, but constrain to realistic watch modules
const modules = gears.map(g => g.pitchDiameter / g.teeth)
let module = modules.reduce((a,b)=>a+b,0)/modules.length
if (!isFinite(module) || module <= 0) module = 0.18
// clamp
module = Math.max(0.08, Math.min(1.0, module))

const next = gears.map(g => {
const pitchDiameter = g.teeth * module
const radius = pitchDiameter / 2
return { ...g, module, pitchDiameter, radius }
})

return next
}

export function distance(a, b) {
const dx = a.x - b.x
const dy = a.y - b.y
return Math.sqrt(dx*dx + dy*dy)
}

export function ensureMeshConstraint(moving, fixed) {
// returns a position for moving gear such that pitch circles touch (assuming both at same y)
const desiredDistance = (moving.radius + fixed.radius)
const angle = Math.atan2(moving.y - fixed.y, moving.x - fixed.x)
return {
x: fixed.x + Math.cos(angle) * desiredDistance,
y: fixed.y + Math.sin(angle) * desiredDistance
}
}