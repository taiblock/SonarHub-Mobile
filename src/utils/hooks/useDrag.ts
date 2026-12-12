// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useCallback, useRef } from 'react'
import type { LayoutChangeEvent } from 'react-native'

export const clampProgress = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0

export const useDrag = (commit: (progress: number) => void, preview: (progress: number | null) => void) => {
  const width = useRef(0)
  const drag = useRef<{ startX: number, progress: number } | null>(null)

  const onDragCancel = useCallback(() => {
    if (!drag.current) return
    drag.current = null
    preview(null)
  }, [preview])

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const measured = e.nativeEvent.layout.width
    if (measured !== width.current) onDragCancel()
    width.current = measured
  }, [onDragCancel])

  const onDragStart = useCallback((offsetX: number, locationX: number) => {
    if (!(width.current > 0) || !Number.isFinite(locationX) || !Number.isFinite(offsetX)) return
    const progress = clampProgress(locationX / width.current)
    drag.current = { startX: locationX - offsetX, progress }
    preview(progress)
  }, [preview])

  const onDrag = useCallback((offsetX: number) => {
    if (!drag.current || !Number.isFinite(offsetX)) return
    drag.current.progress = clampProgress((drag.current.startX + offsetX) / width.current)
    preview(drag.current.progress)
  }, [preview])

  const onDragEnd = useCallback(() => {
    if (!drag.current) return
    const { progress } = drag.current
    onDragCancel()
    commit(progress)
  }, [commit, onDragCancel])

  return { onLayout, onDragStart, onDrag, onDragEnd, onDragCancel }
}
