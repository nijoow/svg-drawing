import test from 'node:test'
import assert from 'node:assert/strict'
import { createStore } from 'jotai/vanilla'
import { drawingsAtom, gestureAtom, savedDrawingsAtom } from '../src/state/drawing.ts'
import { canvasStorageKey, readCanvasSnapshot, saveCanvasIfUnchanged } from '../src/state/canvasStorage.ts'

export const path = {
  id: 'p',
  type: 'PATH',
  subType: null,
  width: 10,
  height: 20,
  center: { x: 5, y: 10 },
  rotate: 45,
  fill: '#0088ff',
  stroke: 'transparent',
  strokeWidth: 3,
  opacity: 0.6,
  vertexs: [
    { id: 'a', type: 'M', x: 0, y: 0 },
    { id: 'b', type: 'L', x: 10, y: 20 },
  ],
}

test('only completed edits are saved in order, including deleting the last shape', () => {
  const store = createStore()
  const data = new Map()
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  let { raw } = readCanvasSnapshot(storage)
  assert.equal(raw, null)
  store.sub(savedDrawingsAtom, () => {
    raw = saveCanvasIfUnchanged(storage, raw, store.get(savedDrawingsAtom))
  })
  const items = [{ ...path, id: 'second' }, path]
  store.set(drawingsAtom, items)
  store.set(gestureAtom, 'begin')
  store.set(drawingsAtom, [])
  assert.deepEqual(readCanvasSnapshot(storage).drawings, items)
  store.set(gestureAtom, 'cancel')
  assert.deepEqual(store.get(drawingsAtom), items)
  store.set(gestureAtom, 'begin')
  store.set(drawingsAtom, [])
  store.set(gestureAtom, 'finish')
  assert.deepEqual(readCanvasSnapshot(storage).drawings, [])
})

test('unreadable, unsupported and malformed drawings are rejected before use', () => {
  for (const raw of [
    '{',
    '{"version":2,"drawings":[]}',
    ...[[null], [path, path], [{ ...path, fill: 'invalid' }], [{ ...path, vertexs: [] }]].map((drawings) =>
      JSON.stringify({ version: 1, drawings }),
    ),
  ]) {
    assert.throws(() => readCanvasSnapshot({ getItem: () => raw }))
  }
})

test('stale and initially empty tabs cannot overwrite the current raw snapshot', () => {
  const data = new Map()
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const first = saveCanvasIfUnchanged(storage, null, [path])
  assert.equal(typeof first, 'string')
  assert.equal(saveCanvasIfUnchanged(storage, null, []), null)
  const latest = saveCanvasIfUnchanged(storage, first, [path, { ...path, id: 'latest' }])
  assert.equal(saveCanvasIfUnchanged(storage, first, []), null)
  assert.equal(storage.getItem(canvasStorageKey), latest)
  assert.equal(readCanvasSnapshot(storage).drawings.length, 2)
  data.delete(canvasStorageKey)
  assert.equal(saveCanvasIfUnchanged(storage, latest, [path]), null)
  assert.equal(storage.getItem(canvasStorageKey), null)
})
