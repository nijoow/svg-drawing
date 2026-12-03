import { useEffect, useState } from 'react'
import { useStore } from 'jotai'
import { savedDrawingsAtom } from '@/state/drawing'
import { canvasStorageKey, readCanvasSnapshot, saveCanvasIfUnchanged } from '@/state/canvasStorage'

export default function useCanvasStorage() {
  const store = useStore()
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    let expected: string | null
    try {
      const snapshot = readCanvasSnapshot(window.localStorage)
      expected = snapshot.raw
      if (snapshot.drawings) store.set(savedDrawingsAtom, snapshot.drawings)
    } catch {
      queueMicrotask(() => {
        if (active) setNotice('저장한 그림을 불러오지 못했어요. 기존 저장본은 덮어쓰지 않아요.')
      })
      return () => {
        active = false
      }
    }

    const unsubscribe = store.sub(savedDrawingsAtom, () => {
      const locks = navigator.locks
      if (!locks) {
        setNotice('이 브라우저에서는 여러 탭을 안전하게 저장할 수 없어 자동 저장을 멈췄어요.')
        return
      }

      const drawings = store.get(savedDrawingsAtom)
      void locks
        .request(canvasStorageKey, () => {
          if (!active) return
          const raw = saveCanvasIfUnchanged(window.localStorage, expected, drawings)
          if (raw === null) {
            setNotice('다른 탭의 저장본을 보호하기 위해 이 탭의 변경은 자동 저장하지 않았어요.')
            return
          }
          expected = raw
          setNotice('')
        })
        .catch(() => {
          if (active) setNotice('이 브라우저에 그림을 저장하지 못했어요.')
        })
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [store])
  return notice
}
