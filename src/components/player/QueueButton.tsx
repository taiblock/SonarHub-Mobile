import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Modal, Pressable, TouchableOpacity, View, VirtualizedList } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle, toast } from '@/utils/tools'
import { getList } from '@/core/player/playInfo'
import { playQueueTrack, playUpcomingTrack } from '@/core/player/player'
import playerState from '@/store/player/state'
import { usePlayInfo, usePlayMusicInfo } from '@/store/player/hook'
import { Icon } from '@/components/common/Icon'
import CompactTransportButton from '@/components/common/CompactTransportButton'
import Text from '@/components/common/Text'

type Track = LX.Music.MusicInfo | LX.Download.ListItem
interface Row { type: 'now' | 'later' | 'list', index: number, track: Track }
const ROW = 54
const itemLayout = (_: unknown, index: number) => ({ length: ROW, offset: ROW * index, index })
const itemKey = ({ type, index, track }: Row) => type + ':' + index + ':' + track.id

// Only materialize rows in the viewport, not a second copy of a long playlist.
// Later tracks can appear more than once and need their original queue index.
const queue = (listId: string | null, current: typeof playerState.playMusicInfo) => {
  const tracks = getList(listId).slice()
  const later = playerState.tempPlayList.slice()
  const selected = current.musicInfo && !current.isTempPlay && listId && current.listId === listId
    ? tracks.findIndex(item => item.id === current.musicInfo?.id) : -1
  const now = selected === -1 ? current.musicInfo : null
  const start = now ? 1 : 0
  const offset = start + later.length
  return {
    tracks,
    later,
    now,
    offset,
    start,
    length: offset + tracks.length,
    selected: now ? 0 : selected < 0 ? -1 : offset + selected,
    listId,
  }
}
type Queue = ReturnType<typeof queue>
const getItemCount = (data: Queue) => data.length
const getItem = (data: Queue, index: number): Row => {
  if (data.now && index === 0) return { type: 'now', index, track: data.now }
  if (index < data.offset) return { type: 'later', index: index - data.start, track: data.later[index - data.start].musicInfo }
  return { type: 'list', index: index - data.offset, track: data.tracks[index - data.offset] }
}

const QueueSheet = ({ dismiss }: { dismiss: () => void }) => {
  const t = useI18n()
  const theme = useTheme()
  const { playerListId } = usePlayInfo()
  const current = usePlayMusicInfo()
  const [revision, setRevision] = useState(0)
  const locked = useRef(false)
  useEffect(() => {
    const refresh = () => { setRevision(v => v + 1) }
    const onList = (ids: string[]) => {
      if (playerListId && ids.includes(playerListId)) refresh()
    }
    global.state_event.on('playTempPlayListChanged', refresh)
    global.app_event.on('myListMusicUpdate', onList)
    return () => {
      global.state_event.off('playTempPlayListChanged', refresh)
      global.app_event.off('myListMusicUpdate', onList)
    }
  }, [playerListId])

  const data = useMemo(() => ({ ...queue(playerListId, current), revision }), [playerListId, current, revision])
  const choose = ({ type, track, index }: Row, selected: boolean) => {
    if (locked.current) return
    locked.current = true
    dismiss()
    if (selected || type === 'now') return
    // A row may have been removed, replaced, or moved while the finger was down.
    if (type === 'later') {
      if (playerState.tempPlayList[index]?.musicInfo !== track) return
      void playUpcomingTrack(index, track.id).catch(() => { toast(t('play_detail_queue_failed')) })
    } else if (playerListId && playerState.playInfo.playerListId === playerListId && getList(playerListId)[index] === track) {
      void playQueueTrack(playerListId, track.id).catch(() => { toast(t('play_detail_queue_failed')) })
    }
  }

  return (
    <Modal transparent visible animationType="none" onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <Pressable style={styles.scrim} onPress={dismiss} accessible={false} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: theme['c-content-background'] }]}>
          <View style={[styles.header, { borderBottomColor: theme['c-border-background'] }]}>
            <Text accessibilityRole="header" size={17} style={styles.heading}>{t('play_detail_queue') + '  ' + data.length}</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('close')} style={target}
              testID="sonar-queue-close" onPress={dismiss}>
              <Icon name="close" rawSize={18} color={theme['c-font']} />
            </TouchableOpacity>
          </View>
          {data.length
            ? <VirtualizedList<Row> key={playerListId ?? ''} testID="sonar-queue-list" data={data}
                getItem={getItem} getItemCount={getItemCount} keyExtractor={itemKey} getItemLayout={itemLayout}
                initialScrollIndex={data.later.length ? 0 : Math.max(0, data.selected - 2)}
                initialNumToRender={14} windowSize={5}
                renderItem={({ item, index }) => {
                  const selected = data.selected === index
                  const track = 'progress' in item.track ? item.track.metadata.musicInfo : item.track
                  const color = selected ? theme['c-primary-font-active'] : theme['c-font']
                  return (
                    <TouchableOpacity testID={'sonar-queue-row-' + index} accessibilityRole="button"
                      accessibilityState={{ selected }} onPress={() => { choose(item, selected) }}
                      style={[styles.entry, selected && { backgroundColor: theme['c-primary-alpha-900'] }]}>
                      <Text size={12} numberOfLines={1} color={selected ? color : theme['c-font-label']} style={styles.position}>
                        {selected ? '●' : item.type === 'later' ? t('play_later') : item.index + 1}
                      </Text>
                      <View style={styles.name}>
                        <Text numberOfLines={1} size={14} color={color}>{track.name}</Text>
                        {track.singer ? <Text numberOfLines={1} size={12} color={theme['c-font-label']}>{track.singer}</Text> : null}
                      </View>
                    </TouchableOpacity>
                  )
                }} />
            : <Text testID="sonar-queue-empty" color={theme['c-font-label']} style={styles.empty}>{t('play_detail_queue_empty')}</Text>}
        </View>
      </View>
    </Modal>
  )
}

export default memo(({ compact = false }: { compact?: boolean }) => {
  const [visible, setVisible] = useState(false)
  const dismiss = useCallback(() => { setVisible(false) }, [])
  const t = useI18n()
  const theme = useTheme()
  const ink = { backgroundColor: theme['c-font'] }
  const show = () => { setVisible(true) }
  return (
    <>
      {compact ? (
        <CompactTransportButton testID="sonar-mini-queue" label={t('play_detail_queue')} icon="playlist-music" onPress={show} />
      ) : (
        <TouchableOpacity testID="sonar-full-queue" accessibilityRole="button"
          accessibilityLabel={t('play_detail_queue')} style={target} onPress={show}>
          <View style={styles.glyph}>
            <View style={styles.top}><Icon name="play" rawSize={8} color={theme['c-font']} /><View style={[styles.line, styles.short, ink]} /></View>
            <View style={[styles.line, ink]} />
            <View style={[styles.line, ink]} />
          </View>
        </TouchableOpacity>
      )}
      {visible ? <QueueSheet dismiss={dismiss} /> : null}
    </>
  )
})

// Keep queue and sheet close hittable at the smallest font setting.
const target = { width: 48, height: 48, flexShrink: 0, alignItems: 'center', justifyContent: 'center' } as const

const styles = createStyle({
  glyph: { width: 22, height: 20, justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 6 },
  line: { height: 1.7, borderRadius: 1 },
  short: { width: 10 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.40)' },
  scrim: { flex: 1 },
  sheet: { height: '65%', maxHeight: 560, borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6, minHeight: 54, borderBottomWidth: 0.5 },
  heading: { flex: 1, fontWeight: '700' },
  entry: { flexDirection: 'row', alignItems: 'center', height: ROW, paddingHorizontal: 12, gap: 10 },
  position: { minWidth: 30, maxWidth: 80, textAlign: 'center', fontVariant: ['tabular-nums'] },
  name: { flex: 1, minWidth: 0, justifyContent: 'center' },
  empty: { textAlign: 'center', marginTop: 44 },
})
