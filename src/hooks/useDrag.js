import { useRef, useEffect } from 'react'


export default function useDrag(ref, handlers = {}) {
// handlers: onStart, onMove, onEnd
const state = useRef({ dragging: false })


useEffect(() => {
const el = ref.current
if (!el) return


function pointerdown(e) {
e.preventDefault()
state.current.dragging = true
el.setPointerCapture(e.pointerId)
if (handlers.onStart) handlers.onStart(e)
}


function pointermove(e) {
if (!state.current.dragging) return
if (handlers.onMove) handlers.onMove(e)
}


function pointerup(e) {
if (!state.current.dragging) return
state.current.dragging = false
el.releasePointerCapture && el.releasePointerCapture(e.pointerId)
if (handlers.onEnd) handlers.onEnd(e)
}


el.addEventListener('pointerdown', pointerdown)
window.addEventListener('pointermove', pointermove)
window.addEventListener('pointerup', pointerup)


return () => {
el.removeEventListener('pointerdown', pointerdown)
window.removeEventListener('pointermove', pointermove)
window.removeEventListener('pointerup', pointerup)
}
}, [ref, handlers])
}