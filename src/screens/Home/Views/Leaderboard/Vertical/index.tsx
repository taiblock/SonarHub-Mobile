// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import { Icon } from '@/components/common/Icon'
import HeaderControlButton from '@/components/common/HeaderControlButton'
import { headerControlMetrics } from '@/components/common/headerControl'
import { discoveryMetrics } from '@/screens/Home/components/DiscoveryShelf'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { getLeaderboardSetting, saveLeaderboardSetting } from '@/utils/data'
import BoardSettings from './BoardSettings'
import { loadLeaderboardVisibility, readLeaderboardVisibility, saveLeaderboardVisibility, useLeaderboardVisibility, visibleLeaderboardBoards } from '@/core/leaderboardVisibility'
import { getBoardsList } from '@/core/leaderboard'
import { type BoardItem } from '@/store/leaderboard/state'
import MusicList, { type MusicListType } from '../MusicList'
import SourceSelector, { type SourceSelectorType } from './HeaderBar/SourceSelector'

export default () => {
  const theme = useTheme()
  const density = useInterfaceDensity()
  const selector = useRef<SourceSelectorType>(null)
  const music = useRef<MusicListType>(null)
  const serial = useRef(0)
  const sourceRef = useRef<LX.OnlineSource>('kw')
  const [boards, setBoards] = useState<BoardItem[]>([])
  const [active, setActive] = useState('')
  const visibility = useLeaderboardVisibility()
  const [show, setShow] = useState(false)
  const [error, setError] = useState(false)
  const select = useCallback((source: LX.OnlineSource, id: string) => {
    setActive(id)
    void saveLeaderboardSetting({ source, boardId: id })
    music.current?.loadList(source, id)
  }, [])
  const load = useCallback(async(source: LX.OnlineSource, preferred = '') => {
    const current = ++serial.current
    sourceRef.current = source; selector.current?.setSource(source)
    setShow(false); setBoards([]); setActive(''); setError(false)
    try {
      const [result] = await Promise.all([getBoardsList(source), loadLeaderboardVisibility().catch(() => {})])
      if (serial.current !== current) return
      setBoards(result)
      const visible = visibleLeaderboardBoards(result, readLeaderboardVisibility(source))
      if (serial.current !== current) return
      const id = visible.find(item => item.id === preferred)?.id ?? visible[0]?.id
      if (id) select(source, id)
      else { setActive(''); setError(true) }
    } catch { if (serial.current === current) { setBoards([]); setError(true) } }
  }, [select])
  useEffect(() => {
    let mounted = true
    const requests = serial
    void getLeaderboardSetting().then(({ source, boardId }) => {
      if (mounted) void load(source, boardId ?? '')
    }).catch(() => { if (mounted) void load(sourceRef.current) })
    return () => { mounted = false; requests.current++ }
  }, [load])
  const hidden = visibility[sourceRef.current]
  const visible = visibleLeaderboardBoards(boards, hidden)
  return <View style={{ flex: 1, backgroundColor: theme['c-content-background'] }}>
    <View testID="sonar-leaderboard-toolbar" style={{ height: headerControlMetrics.touchHeight, flexDirection: 'row', alignItems: 'center', gap: density.gap, paddingHorizontal: discoveryMetrics.inset }}>
      <SourceSelector ref={selector} onSourceChange={source => { void load(source) }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1, minWidth: 0 }} contentContainerStyle={{ alignItems: 'center', gap: density.tabGap }}>
        {visible.map(board => <HeaderControlButton key={board.id} label={board.name} selected={active === board.id} onPress={() => { select(sourceRef.current, board.id) }} />)}
      </ScrollView>
      {boards.length ? <HeaderControlButton label="榜单设置" icon={<Icon name="slider" rawSize={21} color={theme['c-font']} />} testID="sonar-leaderboard-menu" onPress={() => { setShow(true) }} /> : null}
    </View>
    {error ? <TouchableOpacity onPress={() => { void load(sourceRef.current) }} style={{ padding: 16 }}><Text>榜单加载失败，点击重试</Text></TouchableOpacity> : null}
    <View style={{ flex: 1, display: error || !active ? 'none' : 'flex' }}><MusicList ref={music} /></View>
    {show ? <BoardSettings boards={boards} hidden={hidden} active={active} onClose={() => { setShow(false) }}
      onPlayCurrent={() => { music.current?.playAll(sourceRef.current, active) }}
      onSave={async ids => {
        const source = sourceRef.current
        const next = visibleLeaderboardBoards(boards, ids)
        await saveLeaderboardVisibility(source, ids)
        if (source !== sourceRef.current || next.some(item => item.id === active)) return
        if (next[0]) select(source, next[0].id)
      }} /> : null}
  </View>
}
