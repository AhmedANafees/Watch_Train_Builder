# Watch Train Builder

An interactive designer for the going train of a mechanical watch: barrel → center → third → fourth → escape.

**Live app: [watch-train-builder.vercel.app](https://watch-train-builder.vercel.app/)**

Set a movement diameter and a beat rate. The app finds tooth counts that keep time exactly, picks module sizes you can buy cutters for, and folds the train to fit inside the movement, drawn to scale. Drag the wheels to rearrange the layout, edit tooth counts, check every speed and clearance, and export a list of the cutters needed to make it.

Companion to my [Watch Movement Configurator](https://github.com/AhmedANafees/Watch_Movement_Configurator), a Python geometry engine for the same problem.

![Watch Train Builder screenshot](docs/screenshot.png)

## How the train is modelled

**Wheels drive pinions.** On each step the wheel of one arbor drives the small pinion of the next, so speed rises by wheel teeth ÷ pinion leaves at every mesh. There are four meshes: barrel → center, center → third, third → fourth and fourth → escape.

**Timekeeping comes from the escapement.** The escape wheel turns at bph ÷ (2 × escape teeth) revolutions per hour, because each tooth gives two beats. Speeds are worked backwards from there. For the watch to keep time, the center wheel must turn exactly once an hour (minute hand), and the fourth wheel should turn exactly once a minute (seconds hand).

**Each mesh has its own module.** A wheel and the pinion it drives share a module, but different meshes don't have to: the barrel mesh carries the most torque, so it gets the largest teeth. Arbor spacing is a = m × (wheel teeth + pinion leaves) / 2.

## Features

### Solver
- Lists tooth counts that hit both speed targets exactly at the chosen beat rate (18,000 to 36,000 bph).
- Uses adjustable tooth ranges (default: wheels 50–120 teeth, pinions 6–14 leaves) and aims for a target barrel turn time (default 7.5 h).
- Prefers similar step-ups between meshes and pinions with 8–12 leaves.
- Ranks the trains by what they take to build. Each one is laid out in your movement first. Trains that fit without collisions come first, then trains on standard cutter sizes, then trains needing fewer cutters.
- Click a train to apply it.

### Real cutter sizes
Modules can be locked to a cutter catalogue, so every part can actually be cut:

| Catalogue | Modules | Pinion leaf counts |
|---|---|---|
| **PP Thornton (UK)**, cycloidal form cutters | Wheels M 0.09–1.5, pinions the same apart from 0.525 and 0.575 | 6, 7, 8, 10, 12, 16 only |
| **DIN 780 series 1**, for hobbed parts | 0.05, 0.06, 0.08, 0.10, 0.12, 0.16, 0.20 … | Any |
| **DIN 780 series 1 + 2** | Adds 0.055, 0.07, 0.09, 0.11, 0.14, 0.18 … | Any |
| **Free** | Any module | Any |

- With a catalogue selected, the solver only uses leaf counts that have a cutter.
- **Auto-fit** picks the largest real sizes that fit the movement and clear every arbor. Modules never grow toward the escape wheel, and standard DIN 780 sizes win over specialty ones (marked ★).
- With **Free**, Auto-fit scales all four modules together instead.

### Tooling window
- Open it from the **Tooling** button in the header. It floats over the canvas and stays live while you edit.
- Lists every cutter the design needs, its grade (standard, second-choice or specialty) and what it cuts.
- Gives a price estimate from Thornton's listed prices and flags any part that can't be cut.
- **Export CSV** for spreadsheets, or **Print / PDF** for a printable cutter list.

### Layout
- **Drag a wheel** to swing it around the arbor that drives it, so every mesh stays exactly at its centre distance. The center arbor stays at the movement centre.
- **Auto-arrange** folds the train as compactly as it can without collisions, then re-fits the modules.
- **Conflicts resolve themselves.** If a tooth count or tooth-range change makes the train collide or stick out, the app re-folds the wheels first. If that isn't enough, it re-fits the modules too, and a notice says what it did. Tooth counts you typed are never changed.

### Checks and analysis
- Errors: a wheel running into another arbor, a wheel sticking out of the movement, a module or leaf count with no cutter, a train that doesn't keep time.
- Warnings: wheels that overlap in plan (they need different heights).
- Speed and period of every arbor, ratio and centre distance of every mesh, outside diameters, frequency, barrel turn time and a power-reserve estimate.

### Drawing and animation
- 1 SVG unit = 1 mm. Toggle pitch circles, real teeth, mesh lines and labels.
- Wheel teeth are cycloidal: the tips are epicycloids, ending in a point, from a rolling circle half the pinion's radius. Pinions have radial flanks and rounded leaves. The escape wheel has simplified club teeth.
- Teeth are phased to interleave at every mesh. **Play** (or Space) turns each arbor at its true relative speed, with a speed slider and rewind.
- Scroll to zoom, drag empty space to pan.

### Workspace
- Settings and Analysis panels collapse to slim side strips. Sections and the view options fold too.
- Undo and redo (Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z).
- The design is saved in the browser automatically.
- Save and open designs as JSON.
- **Export SVG** at a scale you choose: true size (1:1, for CAD or laser cutting), 2:1, 5:1, 10:1, 20:1 or a custom scale. The dialog shows the output size in mm and pixels, and the export always contains the whole movement, whatever the zoom.

## Default design

A 26 mm movement at 21,600 bph (3 Hz) with a 15-tooth escape wheel:

| Mesh | Wheel / pinion | Module |
|---|---|---|
| Barrel → center | 75 / 10 | 0.14 |
| Center → third | 80 / 10 | 0.10 |
| Third → fourth | 75 / 10 | 0.10 |
| Fourth → escape | 84 / 7 | 0.09 |

It keeps exact time, fits without collisions, and needs 6 Thornton cutters. With 6.5 mainspring turns the power reserve is about 49 h.

## Known limitations

These are simplifications or assumptions, not checked against a reference caliber:

- **Assumed proportions.**
  - Starting module ratios between meshes: 1.7 : 1.15 : 1.0 : 0.85.
  - Escape wheel diameter: 17% of the movement.
  - Arbor shaft: 35% of the pinion radius; barrel hub: 30% of the barrel radius.
  - Clearances: 0.3 mm at the movement edge, 0.1 mm around arbors.
- **Tooth proportions.** Pinion leaf tips are drawn about 0.53 m tall. Thornton's blank-size table implies about 0.8 m, so pinion outside diameters, and the clearances that depend on them, are understated.
- **Escapement and heights.** There's no pallet fork or balance yet, and wheel heights aren't modelled: plan overlaps are flagged but not resolved.
- **Ranking weights** for the cutter grades are design choices.
- **Thornton data** dates from December 2026. Thornton lists module sizes and leaf counts separately, so check that a particular small-module pinion cutter exists before ordering.

## Tech stack

React 19, TypeScript, Vite 8, Tailwind CSS 3, SVG and Vitest. All the horology lives in pure functions under `src/model/`, covered by 41 tests. The UI only renders them.

```
src/
├── model/
│   ├── types.ts          # TrainDesign, Teeth, arbor ids
│   ├── kinematics.ts     # speeds from the escapement, timekeeping checks, power reserve
│   ├── solver.ts         # exact tooth-count search
│   ├── geometry.ts       # centre distances, layout, fit, collisions, auto-fit, auto-arrange
│   ├── cutters.ts        # cutter catalogues (PP Thornton, DIN 780), module grades, sources
│   ├── rank.ts           # ranks trains by conflicts, cutter grades and cutter count
│   ├── tooling.ts        # cutters a design needs, cost, manufacturability problems
│   ├── toolingExport.ts  # cutter list as CSV and printable HTML
│   ├── svgExport.ts      # SVG export sizes and scale maths
│   ├── teeth.ts          # cycloidal wheel, pinion and escape-wheel outlines as SVG paths
│   ├── defaults.ts       # default design, automatic conflict resolution
│   └── model.test.ts
├── state/store.tsx       # reducer, undo/redo, notices, localStorage
└── components/           # Header, DesignPanel, TrainCanvas, AnalysisPanel, ToolingWindow, ExportSvgDialog, ui
```

## Getting started

Needs Node 20.19 or newer.

```bash
git clone https://github.com/AhmedANafees/Watch_Train_Builder.git
cd Watch_Train_Builder
npm install
npm run dev        # http://localhost:5173
npm test           # model tests
npm run build      # type-check + production build in dist/
```

## Deploying

Hosted on Vercel at [watch-train-builder.vercel.app](https://watch-train-builder.vercel.app/), deployed from this repo. Every push to `main` redeploys the live site, and each pull request gets its own preview link.

`vercel.json` sets the Vite build, the `dist` output folder and long-term caching for the build's hashed assets. To deploy your own copy, import the repo in Vercel (Add New → Project) and click Deploy.

## Next steps

- Escapement layout: pallet fork and balance placed beyond the escape wheel.
- Wheel heights, so plan overlaps can be resolved and drawn in a side view.
- Motion work (cannon pinion, minute wheel, hour wheel) driven by the center arbor.
- Tooth proportions taken from the Thornton / BS 978 tables.
