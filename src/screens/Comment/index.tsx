// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo, useEffect, useRef, useState, useCallback } from 'react'
import { View, TouchableOpacity } from 'react-native'
import PagerView, { type PagerViewOnPageSelectedEvent } from 'react-native-pager-view'
import Header from './components/Header'
import { Icon } from '@/components/common/Icon'
import CommentHot from './CommentHot'
import CommentNew from './CommentNew'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { COMPONENT_IDS } from '@/config/constant'
import { setComponentId } from '@/core/common'
import PageContent from '@/components/PageContent'
import playerState from '@/store/player/state'
import { usePlayMusicInfo } from '@/store/player/hook'
import { BorderWidths } from '@/theme'
import music from '@/utils/musicSdk'

const tabs = ['hot', 'new'] as const
type Tab = typeof tabs[number]

const getCurrentTrack = (item = playerState.playMusicInfo.musicInfo): LX.Music.MusicInfo | null => {
  if (!item) return null
  return 'progress' in item ? item.metadata?.musicInfo ?? null : item
}

const CommentTabs = ({ track, inline }: { track: LX.Music.MusicInfoOnline, inline: boolean }) => {
  const pager = useRef<PagerView>(null)
  const [active, setActive] = useState<Tab>('hot')
  const [openedNew, setOpenedNew] = useState(false)
  const [hot, setHot] = useState(0)
  const [latest, setLatest] = useState(0)
  const theme = useTheme()
  const t = useI18n()
  const select = useCallback((tab: Tab) => {
    setActive(tab)
    if (tab === 'new') setOpenedNew(true)
  }, [])
  const onPageSelected = useCallback(({ nativeEvent }: PagerViewOnPageSelectedEvent) => {
    select(tabs[nativeEvent.position])
  }, [select])
  return (
    <View style={styles.container}>
      <View style={[styles.tabHeader, { borderBottomColor: theme['c-border-background'] }]}>
        <Text accessibilityRole="header" size={16} numberOfLines={1} style={styles.caption}>{t('play_detail_tab_comments')}</Text>
        {tabs.map((id, index) => {
          const selected = id === active
          const total = index === 0 ? hot : latest
          return (
            <TouchableOpacity key={id} accessibilityRole="tab" accessibilityState={{ selected }}
              testID={id === 'hot' ? 'sonar-comment-hot' : 'sonar-comment-new'}
              onPress={() => { select(id); pager.current?.setPage(index) }} style={styles.tabBtn}>
              <Text numberOfLines={1} size={13} color={selected ? theme['c-font'] : theme['c-font-label']}
                style={selected ? styles.selected : undefined}>{t(id === 'hot' ? 'comment_tab_hot' : 'comment_tab_new', { total: total ? '(' + String(total) + ')' : '' }).trim()}</Text>
              {selected ? <View style={[styles.underline, { backgroundColor: theme['c-primary-font-active'] }]} /> : null}
            </TouchableOpacity>
          )
        })}
      </View>
      {inline
        ? (
            // One horizontal gesture owner: the outer cover/lyrics/comments
            // pager. Keep the two vertical lists mounted at their own offsets.
            <View style={styles.container}>
              <View style={[styles.page, active !== 'hot' && styles.hidden]}>
                <CommentHot musicInfo={track} onUpdateTotal={setHot} />
              </View>
              {openedNew
                ? <View style={[styles.page, active !== 'new' && styles.hidden]}>
                    <CommentNew musicInfo={track} onUpdateTotal={setLatest} />
                  </View>
                : null}
            </View>
          )
        : (
            <PagerView ref={pager} style={styles.container} onPageSelected={onPageSelected}>
              <View collapsable={false} style={styles.page}>
                <CommentHot musicInfo={track} onUpdateTotal={setHot} />
              </View>
              <View collapsable={false} style={styles.page}>
                {openedNew ? <CommentNew musicInfo={track} onUpdateTotal={setLatest} /> : null}
              </View>
            </PagerView>
          )}
    </View>
  )
}

// Do not mount a new song's requests until comments are actually visible.
// Keeping the visited song alive also preserves scroll position on a quick swipe back.
export const InlineComments = memo(({ active }: { active: boolean }) => {
  const track = getCurrentTrack(usePlayMusicInfo().musicInfo)
  const id = track ? track.source + ':' + track.id : ''
  const [visited, setVisited] = useState<string | null>(null)
  useEffect(() => {
    if (active) setVisited(id)
    else if (visited !== id) setVisited(null)
  }, [active, id, visited])
  return active || visited === id ? <CommentBody track={track} inline /> : null
})

export default memo(({ componentId }: { componentId: string }) => {
  const [track, setTrack] = useState(() => getCurrentTrack())
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    setComponentId(COMPONENT_IDS.comment, componentId)
  }, [componentId])

  const refresh = useCallback(() => {
    setTrack(getCurrentTrack())
    setRevision(prev => prev + 1)
  }, [])

  return (
    <PageContent>
      <Header componentId={componentId} musicInfo={track} onRefresh={refresh} />
      <CommentBody key={revision} track={track} />
    </PageContent>
  )
})

const CommentBody = ({ track, inline = false }: { track: LX.Music.MusicInfo | null, inline?: boolean }) => {
  const t = useI18n()
  const theme = useTheme()
  const online = track && track.source !== 'local' && track.id && music[track.source]?.comment ? track : null
  const empty = !track ? t('comment_no_song') : track.source === 'local' ? t('comment_local_song') : t('comment_not support')
  return (
    <View style={styles.container}>
      {online
        ? <CommentTabs key={online.source + ':' + online.id} track={online} inline={inline} />
        : (
            <View style={styles.empty} testID="sonar-comment-empty">
              <View style={[styles.icon, { backgroundColor: theme['c-primary-alpha-900'] }]}>
                <Icon name="comment" size={24} color={theme['c-primary-font-active']} />
              </View>
              <Text style={styles.hint} size={15} color={theme['c-font-label']}>{empty}</Text>
            </View>
          )}
    </View>
  )
}

const styles = createStyle({
  container: { flex: 1 },
  hidden: { display: 'none' },
  page: { flex: 1, overflow: 'hidden' },
  caption: { flex: 1, minWidth: 0, fontWeight: '700' },
  tabHeader: { flexDirection: 'row', alignItems: 'center', paddingLeft: 17, paddingRight: 8, borderBottomWidth: BorderWidths.normal },
  tabBtn: { minHeight: 44, minWidth: 60, paddingHorizontal: 10, flexShrink: 1, justifyContent: 'center', alignItems: 'center' },
  selected: { fontWeight: '700' },
  underline: { width: 18, height: 2, position: 'absolute', bottom: 0, borderRadius: 2 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingBottom: 48 },
  icon: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  hint: { textAlign: 'center', marginTop: 14 },
})
