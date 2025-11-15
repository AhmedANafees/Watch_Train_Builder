import React from 'react'
import { GearProvider } from './context/GearContext'
import InputPanel from './components/InputPanel'
import GearCanvas from './components/GearCanvas'
import InfoPanel from './components/InfoPanel'


export default function App() {
return (
<GearProvider>
<div className="h-screen flex bg-neutral-900 text-neutral-100">
<aside className="w-72 p-4 bg-neutral-800 flex-shrink-0">
<h1 className="text-xl font-semibold mb-4">Watch Train Designer</h1>
<InputPanel />
</aside>


<main className="flex-1 p-4 flex flex-col">
<div className="flex-1 bg-neutral-950 rounded-lg overflow-hidden flex">
<GearCanvas />
<InfoPanel />
</div>
</main>
</div>
</GearProvider>
)
}