import { useEffect, useState } from 'react'
import { Alert, ScrollView, TouchableOpacity, View } from 'react-native'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'
import Image from '@/components/common/Image'
import { useTheme } from '@/store/theme/hook'
import { clearHistory, getHistory, subscribeHistory } from '@/core/history'
import { playDiscoveryTracks } from '@/core/discoveryPlayback'

const dayKey = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
export default () => {
  const [entries, setEntries] = useState(getHistory)
  const theme = useTheme()
  const density = useInterfaceDensity()
  useEffect(() => subscribeHistory(() => { setEntries(getHistory()) }), [])
  const counts = new Map<string, number>()
  const hours = Array.from({ length: 24 }, () => 0)
  const songs = new Map<string, { id: string, name: string, singer: string, count: number, at: number, music?: LX.Music.MusicInfo }>()
  entries.forEach(e => { const day = dayKey(e.at); counts.set(day, (counts.get(day) ?? 0) + 1); hours[new Date(e.at).getHours()]++; const old = songs.get(e.id); songs.set(e.id, { ...e, count: (old?.count ?? 0) + 1 }) })
  let streak = 0
  const now = new Date()
  for (let i = 0; i < 366; i++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i); if (!counts.has(dayKey(d.getTime()))) break; streak++ }
  const peak = entries.length ? `${String(hours.indexOf(Math.max(...hours))).padStart(2, '0')}:00` : '--:--'
  const cells = Array.from({ length: 7 * 26 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (181 - i)); return counts.get(dayKey(d.getTime())) ?? 0 })
  const recent = [...songs.values()].sort((a, b) => b.at - a.at).slice(0, 30)
  const tracks = recent.flatMap(item => item.music ? [item.music] : [])
  return <ScrollView style={{ flex: 1, backgroundColor: theme['c-content-background'] }} contentContainerStyle={{ padding: 12, gap: density.sectionGap }}>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text size={density.fontSize} style={{ flex: 1 }}>共听过 {entries.length} 次</Text><TouchableOpacity style={{ minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' }} accessibilityRole="button" onPress={() => { Alert.alert('清空收听历史', '确定清空所有收听记录？', [{ text: '取消', style: 'cancel' }, { text: '清空', style: 'destructive', onPress: () => { void clearHistory() } }]) }}><Text size={density.fontSize}>清空</Text></TouchableOpacity></View>
    <View style={{ flexDirection: 'row', gap: 6 }}>{[[String(entries.length), '累计播放'], [String(counts.size), '活跃天数'], [String(streak), '连续收听'], [peak, '最常收听']].map(([value, label]) => <View key={label} style={{ flex: 1, borderWidth: 1, borderColor: theme['c-border-background'], borderRadius: 6, paddingVertical: 10, alignItems: 'center' }}><Text size={18}>{value}</Text><Text size={11} color={theme['c-font-label']}>{label}</Text></View>)}</View>
    <Text size={density.titleSize} style={{ fontWeight: '600' }}>收听热力</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false}><View style={{ flexDirection: 'row', gap: 3 }}>{Array.from({ length: 26 }, (_, col) => <View key={col} style={{ gap: 3 }}>{cells.slice(col * 7, col * 7 + 7).map((v, row) => <View key={row} style={{ width: 11, height: 11, borderRadius: 2, backgroundColor: v ? theme['c-font'] : theme['c-border-background'], opacity: v ? Math.min(1, 0.3 + v * 0.15) : 1 }} />)}</View>)}</View></ScrollView>
    <Text size={density.titleSize} style={{ fontWeight: '600' }}>最近播放 · {recent.length} 首</Text>
    {recent.length ? recent.map(item => <TouchableOpacity key={item.id} disabled={!item.music} onPress={() => { if (!item.music) return; void playDiscoveryTracks(tracks, tracks.findIndex(track => track.id === item.music?.id), 'history') }} style={{ paddingVertical: 9, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 0.5, borderColor: theme['c-border-background'] }}><Image url={item.music?.meta.picUrl} style={{ width: 44, height: 44, borderRadius: 5, marginRight: 10 }} /><View style={{ flex: 1 }}><Text size={density.fontSize} numberOfLines={1}>{item.name}</Text><Text size={12} color={theme['c-font-label']}>{item.singer}</Text></View><Text size={12} color={theme['c-font-label']}>{item.count} 次</Text></TouchableOpacity>) : <Text size={13} color={theme['c-font-label']}>播放歌曲后，这里会显示收听记录</Text>}
  </ScrollView>
}
