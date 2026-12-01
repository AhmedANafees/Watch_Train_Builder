# Watch Train Designer

An interactive React app for laying out the gear train of a mechanical watch. You enter a movement diameter, and the app generates the five wheels of a classic going train: barrel, center, third, fourth and escape. It sizes them with a shared gear module so they mesh and fit inside the movement. You can then drag wheels around an SVG canvas, and they snap back into mesh with their nearest neighbour.

This is the visual front end to my [Watch Movement Configurator](https://github.com/AhmedANafees/Watch_Movement_Configurator), a Python geometry engine for the same problem.

![Watch Train Designer screenshot](docs/screenshot.png)

## Features

- **Parametric generation.** Change the movement diameter, and every wheel's module, pitch diameter and position are recomputed so the train spans about 90% of the movement.
- **True-to-scale SVG canvas.** One SVG unit equals 1 mm, so the drawing is a scale model of the movement.
- **Drag with snap-to-mesh.** When a dragged wheel comes near its nearest neighbour, it snaps to the exact center distance where the pitch circles touch: r₁ + r₂.
- **Shared-module enforcement.** Gears only mesh if they share a module, so the app keeps every wheel on one common module, clamped to a realistic 0.05–1.0 mm.
- **Live info panel** showing each wheel's tooth count, pitch diameter, radius and the overall train ratio.

## Tech stack

React 18, Vite, Tailwind CSS and SVG. State lives in React Context. Gear math is kept in pure functions (`src/utils/gearMath.js`), separate from the UI.

```
src/
├── context/GearContext.jsx   # movement diameter + gear state, regenerates on input change
├── utils/gearMath.js         # pure functions: train generation, module recompute, mesh constraint
├── hooks/useGearLogic.js     # snap-to-mesh when a wheel is dropped near a neighbour
├── hooks/useDrag.js          # pointer-event drag handling
└── components/               # InputPanel, GearCanvas, Gear, InfoPanel
```

## Getting started

```bash
git clone https://github.com/AhmedANafees/Watch_Train_Builder.git
cd Watch_Train_Builder
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
```

## Limitations and next steps

- **Pinions.** Real watch trains drive a small *pinion* on each next arbor rather than a full wheel, so the true ratio is the product of wheel teeth divided by pinion teeth (for example, a center wheel at one turn per hour driving a fourth wheel at one turn per minute). Adding pinions would make the displayed ratio physically correct.
- **2D layout.** Wheels are placed in a straight line. A real caliber folds the train around the movement to fit the barrel, balance and dial train.
- **Drawing.** Gears are drawn as pitch circles. Involute or cycloidal tooth profiles (watches use cycloidal) would make the drawing look like real gears.
