import React, { useRef } from 'react'


export default function Gear({ gear, onPointerDown }) {
// render a simplified gear as a circle with label
return (
<g transform={`translate(${gear.x}, ${gear.y})`} style={{ cursor: 'grab' }}>
<circle
r={gear.radius}
fill={gear.color}
stroke="#222"
strokeWidth={1}
onPointerDown={(e) => onPointerDown(e, gear)}
/>
<text x={0} y={4} textAnchor="middle" fontSize={Math.max(6, gear.radius * 0.35)} fill="#111">
{gear.label}
</text>
</g>
)
}