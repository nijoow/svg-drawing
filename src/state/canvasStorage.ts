import type { Drawing, Vertex } from '@/types/type'

export const canvasStorageKey = 'nijoow-drawing.canvas.v1'
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const color = (value: unknown) => typeof value === 'string' && /^(#[\da-f]{6}|transparent|none)$/i.test(value)

function vertex(value: unknown): value is Vertex {
  if (!record(value) || !finite(value.x) || !finite(value.y) || typeof value.id !== 'string') return false
  const pair = (x: unknown, y: unknown) => (x === undefined && y === undefined) || (finite(x) && finite(y))
  return (
    [null, 'M', 'L', 'C', 'S'].some((type) => type === value.type) &&
    pair(value.currentHandlerX, value.currentHandlerY) &&
    pair(value.nextHandlerX, value.nextHandlerY)
  )
}

function drawing(value: unknown): value is Drawing {
  if (
    !record(value) ||
    typeof value.id !== 'string' ||
    value.subType !== null ||
    !['PATH', 'ELLIPSE', 'POLYGON', 'SPLINE'].some((type) => type === value.type) ||
    !record(value.center) ||
    !finite(value.center.x) ||
    !finite(value.center.y) ||
    !finite(value.width) ||
    value.width < 0 ||
    !finite(value.height) ||
    value.height < 0 ||
    !finite(value.rotate) ||
    !finite(value.opacity) ||
    value.opacity < 0 ||
    value.opacity > 1 ||
    !finite(value.strokeWidth) ||
    value.strokeWidth < 0 ||
    !color(value.fill) ||
    !color(value.stroke)
  )
    return false
  const points = value.vertexs
  if (
    !Array.isArray(points) ||
    points.length < 2 ||
    !points.every(vertex) ||
    new Set(points.map((v) => v.id)).size !== points.length
  )
    return false
  if (value.type === 'SPLINE' && points[0].type === null) return points.every((v) => v.type === null)
  return points.every((v, i) => {
    if (v.type === 'C' && points[(i + points.length - 1) % points.length].nextHandlerX === undefined) return false
    return v.type !== null && ((v.type !== 'C' && v.type !== 'S') || v.currentHandlerX !== undefined)
  })
}

export function readCanvasSnapshot(storage: Pick<Storage, 'getItem'>) {
  const raw = storage.getItem(canvasStorageKey)
  if (raw === null) return { raw, drawings: null }
  const data: unknown = JSON.parse(raw)
  if (
    !record(data) ||
    data.version !== 1 ||
    !Array.isArray(data.drawings) ||
    !data.drawings.every(drawing) ||
    new Set(data.drawings.map((item) => item.id)).size !== data.drawings.length
  )
    throw new Error('저장한 그림 형식을 읽을 수 없습니다.')
  return { raw, drawings: data.drawings }
}

// Call inside the same-origin canvas lock. The expected snapshot is the exact
// value this tab loaded or last wrote, including the initially empty case.
export function saveCanvasIfUnchanged(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  expected: string | null,
  drawings: Drawing[],
) {
  if (storage.getItem(canvasStorageKey) !== expected) return null
  const raw = JSON.stringify({ version: 1, drawings })
  storage.setItem(canvasStorageKey, raw)
  return raw
}
