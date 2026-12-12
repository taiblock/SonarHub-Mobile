import { memo, useMemo, useRef, useEffect, useCallback, useState } from 'react'
import { View, FlatList, Pressable, type FlatListProps, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { type Line, useLrcPlay, useLrcSet } from '@/plugins/lyric'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import Text, { AnimatedColorText } from '@/components/common/Text'
import { setSpText } from '@/utils/pixelRatio'
import { useI18n } from '@/lang'
import PlayLine from './PlayLine'
import { useStageMotion } from './useStageMotion'
import { centerOffset, lyricAtCenter, type LyricFrame } from './lyricGeometry'

type CellProps = React.ComponentProps<NonNullable<FlatListProps<Line>['CellRendererComponent']>>

const Verse = memo(({ item, active, size }: { item: Line, active: boolean, size: number }) => {
  const theme = useTheme()
  const align = useSettingValue('playDetail.style.align')
  const lineHeight = setSpText(size) * 1.42
  return (
    <View style={styles.row} testID={active ? 'sonar-lyric-current' : undefined}>
      <AnimatedColorText
        size={size} textBreakStrategy="simple"
        style={{ textAlign: align, lineHeight, letterSpacing: 0.18, fontWeight: active ? '700' : '400' }}
        color={active ? theme['c-font'] : theme['c-font-label']}
      >{item.text}</AnimatedColorText>
      {item.extendedLyrics.map((text, i) => (
        <AnimatedColorText
          key={i} size={size * 0.8} textBreakStrategy="simple"
          style={{ textAlign: align, lineHeight: lineHeight * 0.84, paddingTop: 3, opacity: active ? 0.96 : 0.9 }}
          color={active ? theme['c-font'] : theme['c-font-label']}
        >{text}</AnimatedColorText>
      ))}
    </View>
  )
})

export default ({ horizontal = false, onStagePress }: { horizontal?: boolean, onStagePress?: () => void }) => {
  const t = useI18n()
  const theme = useTheme()
  const motion = useStageMotion()
  const lines = useLrcSet()
  const { line } = useLrcPlay()
  const size = useSettingValue(horizontal ? 'playDetail.horizontal.style.lrcFontSize' : 'playDetail.vertical.style.lrcFontSize') / 10
  const canSeek = useSettingValue('playDetail.isShowLyricProgressSetting')
  const list = useRef<FlatList<Line>>(null)
  // A track change must discard even the measured rows with identical timestamps.
  const { frames } = useMemo(() => ({ lines, frames: new Map<number, LyricFrame>() }), [lines])
  const [viewport, setViewport] = useState(0)
  const [seekTime, setSeekTime] = useState<number | null>(null)
  const manual = useRef(false)
  const current = useRef(line)
  const resume = useRef<NodeJS.Timeout | null>(null)
  const retry = useRef<NodeJS.Timeout | null>(null)
  const attempts = useRef(0)
  const active = Math.max(0, Math.min(line, lines.length - 1))

  const center = useCallback((animated: boolean) => {
    const index = current.current
    if (manual.current || !viewport || !list.current || index < 0 || index >= lines.length) return
    const frame = frames.get(index)
    if (frame) list.current.scrollToOffset({ offset: centerOffset(frame, viewport), animated: animated && motion })
    else list.current.scrollToIndex({ index, viewPosition: 0.5, animated: false })
  }, [frames, lines.length, viewport, motion])

  // Keep React Native's own cell measurement intact. Only mounted cells are
  // retained, so jumping far into a long song doesn't render all prior verses.
  const Cell = useMemo(() => {
    const MeasuredCell = ({ children, index, onLayout, style, onFocusCapture }: CellProps) => {
      useEffect(() => () => { frames.delete(index) }, [index])
      const measure = (event: LayoutChangeEvent) => {
        onLayout?.(event)
        const { y, height } = event.nativeEvent.layout
        frames.set(index, { y, height })
        if (index === current.current) center(false)
      }
      return <View style={style} onLayout={measure} {...{ onFocusCapture }}>{children}</View>
    }
    return MeasuredCell
  }, [frames, center])

  const cancelResume = useCallback(() => {
    if (resume.current != null) clearTimeout(resume.current)
    resume.current = null
  }, [])

  const followPlayback = useCallback(() => {
    cancelResume()
    manual.current = false
    attempts.current = 0
    setSeekTime(null)
  }, [cancelResume])

  useEffect(() => {
    followPlayback()
    let frame: number | null = null
    const handleSeek = () => {
      if (!manual.current) return
      followPlayback()
      // A seek within the same verse does not trigger an active-line change.
      frame = requestAnimationFrame(() => { center(false) })
    }
    global.app_event.on('setProgress', handleSeek)
    return () => {
      cancelResume()
      if (frame != null) cancelAnimationFrame(frame)
      global.app_event.off('setProgress', handleSeek)
    }
  }, [center, cancelResume, followPlayback, size])

  useEffect(() => {
    const animated = Math.abs(current.current - active) === 1
    current.current = active
    attempts.current = 0
    const frame = requestAnimationFrame(() => { center(animated) })
    return () => {
      cancelAnimationFrame(frame)
      if (retry.current) clearTimeout(retry.current)
    }
  }, [active, center, size])

  const onIndexMissing: FlatListProps<Line>['onScrollToIndexFailed'] = ({ index, averageItemLength }) => {
    if (manual.current || current.current !== index || ++attempts.current > 3) return
    if (retry.current) clearTimeout(retry.current)
    list.current?.scrollToOffset({ offset: Math.max(0, (averageItemLength || setSpText(size) + 18) * index), animated: false })
    retry.current = setTimeout(() => { center(false) }, 100)
  }

  const scroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!manual.current || !canSeek) return
    const index = lyricAtCenter(frames, nativeEvent.contentOffset.y, nativeEvent.layoutMeasurement.height, lines.length - 1)
    setSeekTime(lines[index]?.time ?? null)
  }
  const begin = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    manual.current = true
    cancelResume()
    if (retry.current != null) clearTimeout(retry.current)
    scroll(event)
  }
  const end = () => {
    if (!manual.current) return
    cancelResume()
    resume.current = setTimeout(() => {
      followPlayback()
      center(true)
    }, 3000)
  }
  const seek = (time: number) => {
    global.app_event.setProgress(time)
  }

  if (!lines.length) {
    return (
      <View style={styles.empty} testID="sonar-lyric-empty">
        {!horizontal && onStagePress
          ? <Pressable accessibilityRole="button" accessibilityLabel={t('play_detail_no_lyrics') + ' · ' + t('play_detail_tab_comments')} testID="sonar-lyric-tap-comments"
              onPress={onStagePress} style={styles.empty}>
              <Text color={theme['c-font-label']} size={15}>{t('play_detail_no_lyrics')}</Text>
              <Text color={theme['c-primary-font-active']} style={styles.hint} size={13}>{t('play_detail_tap_comments')}</Text>
            </Pressable>
          : <Text color={theme['c-font-label']} size={15}>{t('play_detail_no_lyrics')}</Text>}
      </View>
    )
  }
  const pressable = !horizontal && !!onStagePress
  const tapLyric = () => {
    // A drag or fling still owns this touch. Once it settles, allow comments
    // immediately rather than waiting for the three-second auto-follow timer.
    if (manual.current && resume.current == null) return
    onStagePress?.()
  }
  const spacer = pressable
    ? <Pressable accessible={false} onPress={tapLyric} style={{ height: viewport / 2 }} />
    : <View style={{ height: viewport / 2 }} />
  return (
    <View style={styles.container} testID="sonar-lyric-viewport" onLayout={event => { setViewport(event.nativeEvent.layout.height) }}>
      <FlatList
        data={lines}
        ref={list}
        renderItem={({ item, index }) => pressable
          ? <Pressable accessibilityRole="button"
              accessibilityLabel={[item.text, ...item.extendedLyrics].filter(Boolean).join(' · ') || t('play_detail_tab_comments')}
              accessibilityHint={t('play_detail_tap_comments')}
              testID={index === active ? 'sonar-lyric-tap-comments' : undefined} onPress={tapLyric}>
              <Verse item={item} active={index === active} size={size} />
            </Pressable>
          : <Verse item={item} active={index === active} size={size} />}
        keyExtractor={(item, index) => String(index) + ':' + String(item.time)}
        CellRendererComponent={Cell}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={spacer}
        ListFooterComponent={spacer}
        onScrollBeginDrag={begin}
        onScrollEndDrag={end}
        onMomentumScrollBegin={cancelResume}
        onMomentumScrollEnd={end}
        fadingEdgeLength={Math.min(72, Math.floor(viewport / 6))}
        initialNumToRender={12}
        onScrollToIndexFailed={onIndexMissing}
        scrollEventThrottle={16}
        onScroll={scroll}
      />
      {canSeek && seekTime != null ? <PlayLine time={seekTime} onPlayLine={seek} /> : null}
    </View>
  )
}

const styles = createStyle({
  container: { flex: 1 },
  empty: { alignSelf: 'stretch', flex: 1, alignItems: 'center', justifyContent: 'center' },
  hint: { marginTop: 9 },
  row: { paddingVertical: 9, paddingHorizontal: 22, alignSelf: 'stretch' },
})
