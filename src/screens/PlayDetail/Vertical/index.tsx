// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo, useState, useRef, useEffect, useCallback } from 'react'
import { View, AppState, TouchableOpacity } from 'react-native'
import PagerView, { type PagerViewOnPageSelectedEvent } from 'react-native-pager-view'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import Header from './components/Header'
import Player from './Player'
import Pic from './Pic'
import Lyric from './Lyric'
import { InlineComments } from '@/screens/Comment'
import { screenkeepAwake, screenUnkeepAwake } from '@/utils/nativeModules/utils'
import commonState from '@/store/common/state'
import { createStyle } from '@/utils/tools'
import { useStageMotion } from '../components/useStageMotion'

const stages = [
  ['sonar-play-cover-tab', 'album', 'play_detail_tab_cover'],
  ['sonar-play-lyrics-tab', 'lyric-on', 'play_detail_tab_lyrics'],
  ['sonar-play-comments', 'comment', 'play_detail_tab_comments'],
] as const

export default memo(({ componentId, onReadingChange }: { componentId: string, onReadingChange?: (reading: boolean) => void }) => {
  const theme = useTheme()
  const t = useI18n()
  const [page, setPage] = useState(0)
  const pager = useRef<PagerView>(null)
  const selected = useRef(0)
  const pending = useRef<number | null>(null)
  const swiping = useRef(false)
  const animate = useStageMotion()

  const select = useCallback((index: number) => {
    if (!pager.current || (pending.current ?? selected.current) === index) return
    pending.current = index
    if (animate) pager.current.setPage(index)
    else pager.current.setPageWithoutAnimation(index)
  }, [animate])
  const showLyrics = useCallback(() => { if (!swiping.current && selected.current === 0) select(1) }, [select])
  const openComments = useCallback(() => { if (!swiping.current && selected.current === 1) select(2) }, [select])

  const syncScreen = useCallback(() => {
    if (selected.current === 1 && !commonState.componentIds.comment && AppState.currentState !== 'background') screenkeepAwake()
    else screenUnkeepAwake()
  }, [])

  const onPageSelected = ({ nativeEvent }: PagerViewOnPageSelectedEvent) => {
    const index = nativeEvent.position
    selected.current = index
    pending.current = null
    setPage(index)
    onReadingChange?.(index === 2)
    syncScreen()
  }

  useEffect(() => {
    const listener = AppState.addEventListener('change', syncScreen)
    global.state_event.on('componentIdsUpdated', syncScreen)
    return () => {
      global.state_event.off('componentIdsUpdated', syncScreen)
      listener.remove()
      screenUnkeepAwake()
    }
  }, [syncScreen])

  return (
    <>
      <Header comments={page === 2} />
      <View style={styles.container}>
        <PagerView testID="sonar-play-stage" ref={pager} onPageSelected={onPageSelected}
          onPageScrollStateChanged={({ nativeEvent }) => {
            if (nativeEvent.pageScrollState === 'dragging') swiping.current = true
            if (nativeEvent.pageScrollState === 'idle') {
              swiping.current = false
              pending.current = null
            }
          }}
          style={styles.pagerView}>
          <View key="cover" collapsable={false} importantForAccessibility={page === 0 ? 'auto' : 'no-hide-descendants'}>
            <Pic componentId={componentId} active={page === 0} animate={animate} onPress={showLyrics} accessibilityLabel={t('play_detail_tab_lyrics')} />
          </View>
          <View key="lyrics" collapsable={false} importantForAccessibility={page === 1 ? 'auto' : 'no-hide-descendants'}>
            <Lyric onStagePress={openComments} />
          </View>
          <View key="comments" collapsable={false} importantForAccessibility={page === 2 ? 'auto' : 'no-hide-descendants'}>
            <InlineComments active={page === 2} />
          </View>
        </PagerView>
        <View style={styles.tabsRow}>
          {stages.map(([id, icon, key], index) => {
            const active = page === index
            return (
              <TouchableOpacity key={id} testID={id} accessibilityRole="tab" accessibilityState={{ selected: active }}
                accessibilityLabel={t(key)} onPress={() => { select(index) }} activeOpacity={0.7} style={styles.tab}>
                <View style={styles.face}>
                  <Icon name={icon} rawSize={19} color={active ? theme['c-font'] : theme['c-font-label']} />
                  {active ? <View style={[styles.marker, { backgroundColor: theme['c-font'] }]} /> : null}
                </View>
              </TouchableOpacity>
            )
          })}
        </View>
        <Player />
      </View>
    </>
  )
})

const styles = createStyle({
  container: { flex: 1 },
  pagerView: { flex: 1 },
  tabsRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  tab: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  face: { width: 44, height: 36, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  marker: { position: 'absolute', bottom: 2, width: 4, height: 4, borderRadius: 2 },
})
