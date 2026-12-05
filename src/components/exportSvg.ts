import { exportSize, formatScale, strokeForExport } from '../model/svgExport'

/**
 * Builds a standalone SVG of the movement at a given scale from the live
 * canvas. The view is reset to the whole movement (whatever the current pan
 * and zoom), labels are set to their zoom-1 size, and screen-pixel strokes
 * are converted to real strokes so lines look the same in any viewer.
 */
export function buildExportSvg(svg: SVGSVGElement, movementDiameter: number, scale: number): string {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const R = movementDiameter / 2
  const { frameMm, mm } = exportSize(movementDiameter, scale)

  clone.setAttribute('viewBox', `${-frameMm / 2} ${-frameMm / 2} ${frameMm} ${frameMm}`)
  clone.setAttribute('width', `${+mm.toFixed(3)}mm`)
  clone.setAttribute('height', `${+mm.toFixed(3)}mm`)
  clone.removeAttribute('class')
  clone.removeAttribute('id')
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')

  // Labels: undo the on-screen zoom compensation.
  clone.querySelectorAll<SVGTextElement>('text[data-label-y0]').forEach((t) => {
    const y0 = Number(t.dataset.labelY0)
    t.setAttribute('y', String(y0 + R * 0.075))
    t.setAttribute('font-size', String(R * 0.06))
    t.setAttribute('stroke-width', String(R * 0.018))
    t.removeAttribute('data-label-y0')
  })

  // Strokes: screen pixels → drawing units at this scale.
  clone.querySelectorAll<SVGElement>('[vector-effect="non-scaling-stroke"]').forEach((el) => {
    const px = Number(el.getAttribute('stroke-width') ?? 1)
    el.setAttribute('stroke-width', String(strokeForExport(px, scale)))
    el.removeAttribute('vector-effect')
  })

  // Invisible drag targets and pointer hints mean nothing in a file.
  clone.querySelectorAll('circle[fill="transparent"]').forEach((el) => el.remove())
  clone.querySelectorAll('[style]').forEach((el) => el.removeAttribute('style'))
  clone.querySelectorAll('[pointer-events]').forEach((el) => el.removeAttribute('pointer-events'))

  const title = document.createElementNS('http://www.w3.org/2000/svg', 'title')
  title.textContent = `Watch train, Ø ${movementDiameter} mm movement, scale ${formatScale(scale)}`
  clone.insertBefore(title, clone.firstChild)

  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone)
}
