import { useEffect, useState, useMemo, useCallback } from 'react'
import { AppState, StyleSheet, TouchableOpacity } from 'react-native'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { getHistory, subscribeHistory } from '@/core/history'
import { hasDislike } from '@/core/dislikeList'
import { event as dislikeEvent } from '@/store/dislikeList/event'
import { rankDiscovery, chartArtists, dayStamp } from '@/core/discoveryMusic'
import { loadCandidates, loadPlaylists, loadTopic } from '@/core/discoveryFeed'
import { DiscoveryTracks, HotArtists } from './DiscoveryTracks'
import PlaylistRail from './PlaylistRail'
import { discoveryMetrics } from './DiscoveryShelf'

type Source = LX.OnlineSource

export const useDiscoveryDay = () => {
  const [day, setDay] = useState(dayStamp)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const sync = () => {
      clearTimeout(timer)
      const now = new Date()
      setDay(dayStamp(now))
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = setTimeout(sync, next.getTime() - now.getTime() + 1000)
    }
    sync()
    const sub = AppState.addEventListener('change', state => { if (state === 'active') sync() })
    return () => { sub.remove(); clearTimeout(timer) }
  }, [])
  return day
}

const useFeed = <T,>(load: (retry: boolean) => Promise<T>) => {
  const [data, setData] = useState<T>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setData(undefined)
    setError(false)
    void load(attempt > 0).then(result => {
      if (active) setData(result)
    }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [load, attempt])
  return { data, error, retry: () => { setAttempt(value => value + 1) } }
}

const Retry = ({ retry, title }: { retry: () => void, title: string }) => {
  const theme = useTheme()
  return (
    <TouchableOpacity style={styles.retry} accessibilityRole="button" onPress={retry}>
      <Text size={13} color={theme['c-font-label']}>{title + '暂时不可用，点击重试'}</Text>
    </TouchableOpacity>
  )
}

const useAllowed = (songs?: LX.Music.MusicInfoOnline[]) => {
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const refresh = () => { setRevision(value => value + 1) }
    dislikeEvent.on('dislike_changed', refresh)
    return () => { dislikeEvent.off('dislike_changed', refresh) }
  }, [])
  return useMemo(() => {
    // The blocklist store is mutated in place. Revision invalidates this derived list.
    void revision
    return songs?.filter(song => !hasDislike(song)) ?? []
  }, [songs, revision])
}

export const DiscoveryPicks = ({ source, day, daily = true, personal = true, onArtist }: {
  source: Source
  day: string
  daily?: boolean
  personal?: boolean
  onArtist?: (name: string) => void
}) => {
  const { data, error, retry } = useFeed(useCallback(async refresh => loadCandidates(source, day, refresh), [day, source]))
  const [history, setHistory] = useState(() => getHistory().slice(-500))
  const [batch, setBatch] = useState(0)
  useEffect(() => {
    const update = () => { setHistory(getHistory().slice(-500)) }
    update()
    return subscribeHistory(update)
  }, [])
  const tracks = useAllowed(data?.tracks)
  const popular = useAllowed(data?.popular)
  const artists = useMemo(() => chartArtists(popular), [popular])
  const picks = useMemo(() => rankDiscovery(tracks, history, new Date(), batch), [tracks, history, batch])
  if (error) return <Retry title={daily || personal ? '推荐歌曲' : '热门歌手'} retry={retry} />
  if (!data) return null
  return (
    <>
      {daily ? <DiscoveryTracks title="每日推荐" tracks={picks.daily} /> : null}
      {personal ? <DiscoveryTracks title="猜你喜欢" tracks={picks.personal}
        shuffle={picks.personal.length > 1 ? () => { setBatch(value => value + 1) } : undefined}
        note={picks.matched ? '根据本机收听' : '热门尝鲜'} /> : null}
      {onArtist ? <HotArtists chart={data.chartName} artists={artists} onSearch={onArtist} /> : null}
    </>
  )
}

export const PlaylistPicks = ({ source }: { source: Source }) => {
  const { data, retry, error } = useFeed(useCallback(async refresh => loadPlaylists(source, '', 1, refresh), [source]))
  if (error || (data && !data.list.length)) return <Retry title="推荐歌单" retry={retry} />
  return data ? <PlaylistRail title="推荐歌单" items={data.list} /> : null
}

export const TopicPicks = ({ source, topic, day, onSearch }: {
  source: Source
  topic: 'folk' | 'douyin'
  day: string
  onSearch: (word: string) => void
}) => {
  const { data, error, retry } = useFeed(useCallback(async refresh => loadTopic(source, topic, day, refresh), [source, topic, day]))
  const tracks = useAllowed(data?.tracks)
  const theme = useTheme()
  const title = topic === 'folk' ? '民谣' : '抖音精选'
  if (error) return <Retry title={title} retry={retry} />
  if (!data) return null
  if (tracks.length) return <DiscoveryTracks title={title} tracks={tracks.slice(0, 12)} note={data.label} />
  if (data.playlists.length) return <PlaylistRail title={title} items={data.playlists} />
  return (
    <TouchableOpacity accessibilityRole="button" style={styles.retry} onPress={() => { onSearch(title) }}>
      <Text size={13} color={theme['c-font-label']}>{'当前音源暂无专题，搜索「' + title + '」'}</Text>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  retry: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: discoveryMetrics.inset },
})
