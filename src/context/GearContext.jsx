import React, { createContext, useContext, useState, useEffect } from 'react'
import { generateDefaultTrain, recomputeModulesAndDiameters } from '../utils/gearMath'


const GearContext = createContext(null)


export function GearProvider({ children }) {
const [movementDiameter, setMovementDiameter] = useState(30) // mm default
const [gears, setGears] = useState([])


// initialize default train when movement diameter changes
useEffect(() => {
const initial = generateDefaultTrain(movementDiameter)
setGears(initial)
}, [movementDiameter])


// convenience function to update a single gear by id
function updateGear(id, patch) {
setGears(prev => {
const next = prev.map(g => g.id === id ? { ...g, ...patch } : g)
return recomputeModulesAndDiameters(next)
})
}


function setAllGears(nextGears) {
setGears(recomputeModulesAndDiameters(nextGears))
}


return (
<GearContext.Provider value={{ movementDiameter, setMovementDiameter, gears, setAllGears, updateGear }}>
{children}
</GearContext.Provider>
)
}


export function useGears() {
const ctx = useContext(GearContext)
if (!ctx) throw new Error('useGears must be used inside GearProvider')
return ctx
}