import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { StyleSheet, ActivityIndicator, FlatList, Modal, SafeAreaView, TouchableOpacity, View } from 'react-native'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'
import { chartMessageKey, getBoardsList, getListDetail } from '@/core/leaderboard'
import { findDiscoveryBoards } from '@/core/discoveryMusic'
import { useSourceNames } from '@/store/common/hook'
import { useI18n } from '@/lang'
import { type BoardItem } from '@/store/leaderboard/state'
import leaderboardState from '@/store/leaderboard/state'
import { useTheme } from '@/store/theme/hook'
import { toast } from '@/utils/tools'
import { handlePlay } from '../../Leaderboard/listAction'
import { DiscoveryShelf, discoveryMetrics, discoveryRailStyle } from '@/screens/Home/components/DiscoveryShelf'
import { useLeaderboardVisibility, visibleLeaderboardBoards } from '@/core/leaderboardVisibility'

type Source = LX.OnlineSource | 'all'
export interface RankingShortcutsType { show: (source: Source) => void }

const pickBoards = (boards: BoardItem[]) => {
  const { hot, folk, fresh } = findDiscoveryBoards(boards)
  const order = [hot, folk, fresh, boards.find(board => /飙升|飆升|上升|升温|升溫/.test(board.name)),
    boards.find(board => /热评|熱評|热议|熱議/.test(board.name))]
  return [...new Map([...order, ...boards].flatMap(board => board?.id && board.name ? [[board.id, board]] : [])).values()]
}

const RankingDetail = ({ board, onClose }: { board: BoardItem, onClose: () => void }) => {
  const t = useI18n()
  const theme = useTheme()
  const density = useInterfaceDensity()
  const [songs, setSongs] = useState<LX.Music.MusicInfoOnline[]>([])
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading')
  const [revision, setRevision] = useState(0)
  const [errorKey, setErrorKey] = useState<ReturnType<typeof chartMessageKey>>('list_error')

  useEffect(() => {
    let active = true
    setStatus('loading')
    void getListDetail(board.id, 1, revision > 0).then(result => {
      if (!active) return
      setSongs(result.list)
      setStatus('ready')
    }).catch(error => {
      if (!active) return
      setErrorKey(chartMessageKey(error))
      setStatus('error')
    })
    return () => { active = false }
  }, [board.id, revision])

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.detail, { backgroundColor: theme['c-content-background'] }]}>
        <View style={styles.detailHeader}>
          <Text style={[styles.bold, styles.detailTitle]} size={density.titleSize} numberOfLines={1}>{board.name}</Text>
          <TouchableOpacity style={styles.action} accessibilityRole="button" onPress={onClose}><Text size={density.fontSize}>{t('close')}</Text></TouchableOpacity>
        </View>
        {status === 'loading' ? <ActivityIndicator accessibilityLabel={t('loading')} color={theme['c-primary']} /> : status === 'error' ? (
          <TouchableOpacity style={styles.action} accessibilityRole="button" onPress={() => { setRevision(value => value + 1) }}>
            <Text size={14}>{t(errorKey)}</Text>
          </TouchableOpacity>
        ) : (
          <FlatList
            data={songs}
            keyExtractor={song => song.id}
            ListEmptyComponent={<TouchableOpacity accessibilityRole="button" style={styles.action} onPress={() => { setRevision(value => value + 1) }}>
              <Text style={styles.empty}>{t('chart_empty_retry')}</Text>
            </TouchableOpacity>}
            renderItem={({ item, index }) => (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={item.name}
                onPress={() => { void handlePlay(board.id, songs, index).catch(() => { toast(t('list_error')) }); onClose() }}
                style={[styles.song, { borderBottomColor: theme['c-border-background'] }]}
              >
                <Text size={density.fontSize} numberOfLines={1}>{item.name}</Text>
                <Text numberOfLines={1} size={12} color={theme['c-font-label']}>{item.singer}</Text>
              </TouchableOpacity>
            )}
          />
        )}
      </SafeAreaView>
    </Modal>
  )
}

export default forwardRef<RankingShortcutsType, { onHasContent: (value: boolean) => void, onSearchFolk?: () => void }>(({ onHasContent, onSearchFolk }, ref) => {
  const [boards, setBoards] = useState<BoardItem[]>([])
  const [provider, setProvider] = useState<LX.OnlineSource>('kw')
  const [extra, setExtra] = useState<BoardItem[]>([])
  const names = useSourceNames()
  const [selected, setSelected] = useState<BoardItem | null>(null)
  const requestRef = useRef(0)
  const sourceRef = useRef<Source>()
  const visibility = useLeaderboardVisibility()
  const shown = useMemo(() => {
    // Apply each provider's visibility to its complete catalogue before extracting one shortcut.
    // Applying it to a singleton would re-enable a board the user explicitly hid.
    const primary = visibleLeaderboardBoards(boards, visibility[provider])
    const folk = findDiscoveryBoards(visibleLeaderboardBoards(extra, visibility.wy)).folk
    return pickBoards(folk ? [...primary, { ...folk, name: folk.name + ' · ' + (names.wy || 'wy') }] : primary)
  }, [boards, extra, names, provider, visibility])
  const canSearchFolk = onSearchFolk && !findDiscoveryBoards(boards).folk && !findDiscoveryBoards(extra).folk
  const t = useI18n()
  const theme = useTheme()
  const density = useInterfaceDensity()

  useEffect(() => { onHasContent(boards.length > 0) }, [boards.length, onHasContent])
  useEffect(() => () => { requestRef.current++ }, [])
  useImperativeHandle(ref, () => ({
    show(searchSource) {
      const source = searchSource === 'all' ? (leaderboardState.sources.includes('kw') ? 'kw' : leaderboardState.sources[0]) : searchSource
      const request = ++requestRef.current
      if (sourceRef.current !== searchSource) {
        sourceRef.current = searchSource
        setBoards([])
        setExtra([])
        setSelected(null)
      }
      if (!source || !leaderboardState.sources.includes(source)) return
      void getBoardsList(source).then(items => {
        if (request !== requestRef.current) return
        setProvider(source)
        setBoards(items)
        // Only aggregate search may borrow a real, labelled chart from another provider.
        if (searchSource === 'all' && source !== 'wy' && leaderboardState.sources.includes('wy') && !findDiscoveryBoards(items).folk) {
          void getBoardsList('wy').then(result => {
            if (request === requestRef.current) setExtra(result)
          }).catch(() => { if (request === requestRef.current) setExtra([]) })
        } else setExtra([])
      }).catch(() => {
        if (request === requestRef.current) setBoards([])
      })
    },
  }), [])

  if (!boards.length && !selected) return null
  return (
    <DiscoveryShelf title={t('nav_top')} action={canSearchFolk ? (
      <TouchableOpacity accessibilityRole="button" onPress={onSearchFolk} style={styles.action}>
        <Text size={density.fontSize} color={theme['c-font-label']}>搜民谣</Text>
      </TouchableOpacity>
    ) : null}>
      <FlatList horizontal nestedScrollEnabled keyboardShouldPersistTaps="handled" testID="sonar-search-chart-rail"
        showsHorizontalScrollIndicator={false} data={shown} keyExtractor={item => item.id} contentContainerStyle={{ ...discoveryRailStyle, gap: density.railGap }}
        initialNumToRender={5} maxToRenderPerBatch={5} windowSize={5}
        renderItem={({ item: board }) => (
          <TouchableOpacity style={styles.card} accessibilityRole="button" accessibilityLabel={board.name} onPress={() => { setSelected(board) }}>
            <View style={[styles.art, { backgroundColor: theme['c-button-background'] }]} accessible={false}>
              <Text size={19} style={styles.bold}>{Array.from(board.name)[0]}</Text>
              {[66, 56, 46, 36, 26, 16].map(diameter => (
                <View key={diameter} style={[styles.groove, { width: diameter, height: diameter, borderRadius: diameter / 2, right: 28 - diameter / 2, top: 33 - diameter / 2, borderColor: theme['c-font-label'] }]} />
              ))}
            </View>
            <Text numberOfLines={1} size={density.fontSize}>{board.name}</Text>
          </TouchableOpacity>
        )} />
      {selected ? <RankingDetail key={selected.id} board={selected} onClose={() => { setSelected(null) }} /> : null}
    </DiscoveryShelf>
  )
})

const styles = StyleSheet.create({
  bold: { fontWeight: '700' },
  card: { width: discoveryMetrics.cardWidth, minHeight: 66, gap: 4 },
  art: { height: 44, borderRadius: discoveryMetrics.radius, paddingLeft: 10, justifyContent: 'center', overflow: 'hidden' },
  groove: { position: 'absolute', borderWidth: 1, opacity: 0.58 },
  detail: { flex: 1, paddingHorizontal: discoveryMetrics.inset },
  detailHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: discoveryMetrics.touchHeight },
  detailTitle: { flex: 1 },
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  empty: { textAlign: 'center', paddingTop: 12 },
  song: { minHeight: 54, justifyContent: 'center', paddingHorizontal: 4, borderBottomWidth: 0.5 },
})
