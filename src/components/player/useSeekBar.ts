import { useCallback, useEffect, useMemo, useState } from 'react'
import { PanResponder, type ViewProps } from 'react-native'
import { useProgress } from '@/store/player/hook'
import playerState from '@/store/player/state'
import { useBufferProgress } from '@/plugins/player'
import { clampProgress, useDrag } from '@/utils/hooks/useDrag'
import { formatPlayTime2 } from '@/utils/common'

export interface SeekBarProps {
  progress: number
  buffered: number
  preview: number | null
  touchProps: ViewProps
}

// Dragging is local to the visible bar. Only release sends a native seek.
export const useSeekBar = (autoUpdate = true, allowSeek = true) => {
  const { maxPlayTimeStr, nowPlayTimeStr, progress, maxPlayTime } = useProgress(autoUpdate)
  const buffered = useBufferProgress(autoUpdate)
  const [preview, setPreview] = useState<number | null>(null)
  const enabled = autoUpdate && allowSeek && maxPlayTime > 0 && Number.isFinite(maxPlayTime)
  const commit = useCallback((ratio: number) => {
    const duration = playerState.progress.maxPlayTime
    if (duration > 0 && Number.isFinite(duration)) global.app_event.setProgress(ratio * duration)
  }, [])
  const { onLayout, onDragStart, onDrag, onDragEnd, onDragCancel } = useDrag(commit, setPreview)

  useEffect(() => {
    if (!enabled) onDragCancel()
    global.state_event.on('playMusicInfoChanged', onDragCancel)
    return () => { global.state_event.off('playMusicInfoChanged', onDragCancel) }
  }, [enabled, onDragCancel])

  const touchProps = useMemo<ViewProps>(() => {
    const responder = PanResponder.create({
      onStartShouldSetPanResponderCapture: () => enabled,
      onMoveShouldSetPanResponderCapture: () => enabled,
      onPanResponderGrant: (event, gesture) => { onDragStart(gesture.dx, event.nativeEvent.locationX) },
      onPanResponderMove: (_event, gesture) => { onDrag(gesture.dx) },
      onPanResponderRelease: onDragEnd,
      onPanResponderTerminate: onDragCancel,
    })
    return { onLayout, ...responder.panHandlers }
  }, [enabled, onLayout, onDragStart, onDrag, onDragEnd, onDragCancel])

  return {
    nowPlayTimeStr: enabled && preview != null ? formatPlayTime2(preview * maxPlayTime) : nowPlayTimeStr,
    maxPlayTimeStr,
    bar: {
      progress: clampProgress(progress),
      buffered: clampProgress(buffered),
      preview: enabled ? preview : null,
      touchProps,
    },
  }
}
