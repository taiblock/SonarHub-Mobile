import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, ScrollView, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import { layoutMetricColumns, tabularNumerals } from '@/components/common/headerControl'
import Text from '@/components/common/Text'
import Image from '@/components/common/Image'
import { useTheme } from '@/store/theme/hook'
import { clearHistory, getHistory, getHistoryReadError, initHistory, removeHistoryTracks, subscribeHistory } from '@/core/history'
import { playDiscoveryTracks } from '@/core/discoveryPlayback'

const dayKey = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }

export default () => {
  const [entries, setEntries] = useState(getHistory)
  const [metricWidth, setMetricWidth] = useState(0)
  const theme = useTheme()
  const density = useInterfaceDensity()
  const { fontScale } = useWindowDimensions()
  const [managing, setManaging] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [page, setPage] = useState(0)
  const [busy, setBusy] = useState(false)
  const [unreadable, setUnreadable] = useState(false)
  const scroller = useRef<ScrollView>(null)
  const recentY = useRef(0)
  const operation = useRef<'dialog' | 'writing' | null>(null)
  useEffect(() => {
    const update = () => { setEntries(getHistory()); setUnreadable(getHistoryReadError() != null) }
    const unsubscribe = subscribeHistory(update)
    update()
    return unsubscribe
  }, [])
  const { songs, peak, cells, streak, activeDays } = useMemo(() => {
    const counts = new Map<string, number>()
    const hours = Array.from({ length: 24 }, () => 0)
    const songs = new Map<string, { id: string, name: string, singer: string, count: number, at: number, music?: LX.Music.MusicInfo }>()
    entries.forEach(e => {
      const day = dayKey(e.at)
      counts.set(day, (counts.get(day) ?? 0) + 1)
      hours[new Date(e.at).getHours()]++
      const old = songs.get(e.id)
      songs.set(e.id, { ...e, count: (old?.count ?? 0) + 1 })
    })
    let streak = 0
    const now = new Date()
    for (let i = 0; i < 366; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
      if (!counts.has(dayKey(d.getTime()))) break
      streak++
    }
    const peak = entries.length ? `${String(hours.indexOf(Math.max(...hours))).padStart(2, '0')}:00` : '--:--'
    const cells = Array.from({ length: 7 * 26 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (181 - i))
      return counts.get(dayKey(d.getTime())) ?? 0
    })
    return { songs: [...songs.values()].sort((a, b) => b.at - a.at), peak, cells, streak, activeDays: counts.size }
  }, [entries])
  const perPage = 30
  const pages = Math.max(1, Math.ceil(songs.length / perPage))
  const currentPage = Math.min(page, pages - 1)
  const recent = songs.slice(currentPage * perPage, (currentPage + 1) * perPage)
  // A replay starts the visible 30-song page, as before. Deleting must never change the play queue.
  const tracks = recent.flatMap(item => item.music ? [item.music] : [])
  const turnPage = (next: number) => { setPage(next); scroller.current?.scrollTo({ y: recentY.current, animated: false }) }
  const selectedIds = new Set(selected)
  const pageSelected = recent.length > 0 && recent.every(i => selectedIds.has(i.id))
  const toggle = (id: string) => { setSelected(old => old.includes(id) ? old.filter(v => v !== id) : [...old, id]) }
  const togglePage = () => {
    setSelected(old => {
      const next = new Set(old)
      for (const item of recent) { if (pageSelected) next.delete(item.id); else next.add(item.id) }
      return [...next]
    })
  }
  const finishManage = () => { setSelected([]); setManaging(false) }
  const metrics = [[String(entries.length), '累计播放'], [String(activeDays), '活跃天数'], [String(streak), '连续收听'], [peak, '最常收听']]
  const columns = layoutMetricColumns(metricWidth, fontScale, density.gap)
  const askDelete = (ids: string[] | null) => {
    if (operation.current !== null || (!ids && !entries.length) || ids?.length === 0) return
    operation.current = 'dialog'
    const cancel = () => { if (operation.current === 'dialog') operation.current = null }
    const remove = async() => {
      if (operation.current !== 'dialog') return
      operation.current = 'writing'
      setBusy(true)
      try {
        if (ids) {
          await removeHistoryTracks(ids)
          const removed = new Set(ids)
          setSelected(old => old.filter(id => !removed.has(id)))
        } else {
          await clearHistory()
          setPage(0); finishManage()
        }
      } catch {
        Alert.alert('删除未完成', '记录未删除，请检查设备存储后重试。')
      } finally {
        operation.current = null; setBusy(false)
      }
    }
    Alert.alert(ids ? '删除播放记录？' : '清空收听历史？',
      ids ? `将移除这 ${ids.length} 首歌曲的所有收听记录，不影响歌单或歌曲文件。` : '将移除全部收听记录，不影响歌单或歌曲文件。',
      [{ text: '取消', style: 'cancel', onPress: cancel }, { text: ids ? '删除' : '清空', style: 'destructive', onPress: () => { void remove() } }],
      { cancelable: true, onDismiss: cancel })
  }
  const action = (id: string, label: string, onPress: () => void, disabled = false, accented = false, a11y = label) => (
    <TouchableOpacity testID={`sonar-history-${id}`} accessibilityRole="button" accessibilityLabel={a11y}
      accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={[styles.control, { minHeight: density.touchHeight, minWidth: density.touchHeight, opacity: disabled ? 0.5 : 1 }]}>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants"
        style={[density.frame, {
          backgroundColor: accented ? theme['c-primary-background-active'] : theme['c-content-background'],
          borderWidth: 1,
          borderColor: accented ? theme['c-primary-font'] : theme['c-border-background'],
        }]} />
      <Text size={density.fontSize} color={theme[accented ? 'c-primary-font' : 'c-font']}>{label}</Text>
    </TouchableOpacity>
  )

  return <View style={{ flex: 1, backgroundColor: theme['c-content-background'] }}><ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ padding: density.pageInset, gap: density.sectionGap }}>
    <View style={styles.heading}>
      <Text accessibilityRole="header" size={density.titleSize} style={styles.title}>收听概览</Text>
      <View style={styles.actions}>
        {action('manage', managing ? '完成' : '管理', () => { if (managing) finishManage(); else setManaging(true) }, !entries.length || busy, managing)}
        {action('clear', '清空', () => { askDelete(null) }, !entries.length || busy, false, '清空收听历史')}
      </View>
    </View>
    {unreadable && <View style={styles.heading}><Text>历史记录暂时无法读取</Text>{action('retry', '重新读取', () => { void initHistory() })}</View>}
    {entries.length ? <>
      <View testID="sonar-history-metrics" onLayout={e => { setMetricWidth(e.nativeEvent.layout.width) }} style={{ gap: density.gap }}>
        {Array.from({ length: metrics.length / columns }, (_, row) => (
          <View key={row} testID="sonar-history-metric-row" style={[styles.metricRow, { gap: density.gap }]}>
            {metrics.slice(row * columns, (row + 1) * columns).map(([value, label]) => (
              <View key={label} accessible accessibilityLabel={`${label}，${value}`}
                style={[styles.metricCard, { borderColor: theme['c-border-background'], borderRadius: density.radius, padding: density.railGap }]}>
                <Text size={density.titleSize + 3} style={styles.metricValue}>{value}</Text>
                <Text size={density.fontSize - 1} color={theme['c-font-label']}>{label}</Text>
              </View>
            ))}
          </View>
        ))}
      </View>
      <Text accessibilityRole="header" size={density.titleSize} style={styles.title}>收听热力</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="最近 26 周的收听热力">
        <View style={styles.heatmap} importantForAccessibility="no-hide-descendants">
          {Array.from({ length: 26 }, (_, col) => <View key={col} style={{ gap: 3 }}>
            {cells.slice(col * 7, col * 7 + 7).map((v, row) => <View key={row} style={{
              width: 11, height: 11, borderRadius: 2, backgroundColor: v ? theme['c-font'] : theme['c-border-background'], opacity: v ? Math.min(1, 0.3 + v * 0.15) : 1,
            }} />)}
          </View>)}
        </View>
      </ScrollView>
      <Text onLayout={e => { recentY.current = e.nativeEvent.layout.y }} accessibilityRole="header" size={density.titleSize} style={[styles.title, tabularNumerals]}>最近播放 · {songs.length} 首</Text>
      {recent.map(item => (
        <View key={item.id} style={[styles.track, { gap: density.gap, borderColor: theme['c-border-background'] }]}>
          <TouchableOpacity testID={`sonar-history-track-${item.id}`} disabled={busy || (!managing && !item.music)} accessibilityRole={managing ? 'checkbox' : 'button'}
            accessibilityLabel={item.singer ? `${item.name}，${item.singer}，${item.count} 次` : `${item.name}，${item.count} 次`}
            accessibilityState={{ checked: managing ? selectedIds.has(item.id) : undefined, disabled: busy || (!managing && !item.music) }}
            onPress={() => {
              if (managing) { toggle(item.id); return }
              if (!item.music) return
              void playDiscoveryTracks(tracks, tracks.findIndex(track => track.id === item.music?.id), 'history')
            }} style={[styles.trackBody, { gap: density.railGap, minHeight: density.touchHeight }]}>
            {managing && <View accessible={false} style={[styles.check, {
              borderColor: selectedIds.has(item.id) ? theme['c-primary-font'] : theme['c-font-label'],
              backgroundColor: selectedIds.has(item.id) ? theme['c-primary-background-active'] : theme['c-content-background'],
            }]}>
              {selectedIds.has(item.id) && <Text size={13} color={theme['c-primary-font']}>✓</Text>}
            </View>}
            <Image url={item.music?.meta.picUrl} style={{ width: density.touchHeight, height: density.touchHeight, borderRadius: density.radius }} />
            <View style={styles.trackTitle}>
              <Text size={density.fontSize} numberOfLines={1}>{item.name}</Text>
              <Text size={12} numberOfLines={1} color={theme['c-font-label']}>{item.singer}</Text>
            </View>
            <Text size={12} style={tabularNumerals} color={theme['c-font-label']}>{item.count} 次</Text>
          </TouchableOpacity>
          {managing && action(`remove-${item.id}`, '删除', () => { askDelete([item.id]) }, busy, false, `删除 ${item.name} 的收听记录`)}
        </View>
      ))}
      {pages > 1 && <View style={styles.heading}>
        {action('previous', '上一页', () => { turnPage(currentPage - 1) }, currentPage === 0 || busy)}
        <Text style={tabularNumerals} accessibilityLabel={`第 ${currentPage + 1} 页，共 ${pages} 页`}>{currentPage + 1} / {pages}</Text>
        {action('next', '下一页', () => { turnPage(currentPage + 1) }, currentPage === pages - 1 || busy)}
      </View>}
    </> : !unreadable && <Text size={density.fontSize} color={theme['c-font-label']}>播放歌曲后，这里会显示收听记录</Text>}
  </ScrollView>
    {managing && <View style={[styles.manageBar, { borderColor: theme['c-border-background'], paddingHorizontal: density.pageInset, gap: density.gap }]}>
      {action('select-page', pageSelected ? '取消本页' : '选择本页', togglePage, busy)}
      {action('delete-selected', `删除所选 (${selected.length})`, () => { askDelete([...selected]) }, busy || !selected.length, selected.length > 0)}
    </View>}
  </View>
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  manageBar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4, borderTopWidth: StyleSheet.hairlineWidth },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  control: { paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  check: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 4 },
  title: { fontWeight: '600' },
  metricRow: { flexDirection: 'row' },
  metricCard: { flex: 1, minWidth: 0, borderWidth: 1, justifyContent: 'center', gap: 4 },
  metricValue: { ...tabularNumerals, fontWeight: '600' },
  heatmap: { flexDirection: 'row', gap: 3 },
  track: { paddingVertical: 8, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  trackBody: { flex: 1, minWidth: 0, alignItems: 'center', flexDirection: 'row' },
  trackTitle: { flex: 1, minWidth: 0 },
})
