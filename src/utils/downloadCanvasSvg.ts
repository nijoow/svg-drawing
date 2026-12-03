export function downloadCanvasSvg(canvas: HTMLElement) {
  const paths = [...canvas.querySelectorAll<SVGPathElement>(':scope > svg[id] > path')]
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  if (paths.length) {
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
    for (const path of paths) {
      const box = path.getBBox()
      const margin = Number(path.getAttribute('stroke-width') ?? 0) / 2 + 1
      left = Math.min(left, box.x - margin)
      top = Math.min(top, box.y - margin)
      right = Math.max(right, box.x + box.width + margin)
      bottom = Math.max(bottom, box.y + box.height + margin)
      svg.append(path.cloneNode(true))
    }
    svg.setAttribute('viewBox', [left, top, right - left, bottom - top].join(' '))
  } else {
    svg.setAttribute('viewBox', '0 0 1 1')
  }

  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'nijoow-drawing-recovery.svg'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
