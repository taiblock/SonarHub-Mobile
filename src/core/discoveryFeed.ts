import { getListDetail, getBoardsList } from './leaderboard'
import { getList, getTags, getListDetail as getPlaylistPage } from './songlist'
import musicSdk from '@/utils/musicSdk'
import songlistState, { type ListInfo, type ListInfoItem, type TagInfo } from '@/store/songlist/state'
import { type BoardItem } from '@/store/leaderboard/state'
import { findDiscoveryBoards, uniqueTracks } from './discoveryMusic'

type Source = LX.OnlineSource
type Track = LX.Music.MusicInfoOnline
type PlaylistRequest = Promise<ListInfo>

const tagLoads = new Map<Source, Promise<TagInfo>>()
const playlistLoads = new Map<string, PlaylistRequest>()
const playlistQueues = new Map<Source, PlaylistRequest>()
const chartLoads = new Map<string, Promise<Track[]>>()
const lastChartDay = new Map<string, string>()
const topicCache = new Map<string, { day: string, tracks: Track[], playlists: ListInfoItem[], label: string }>()

// The mobile SDK cancels its previous songList.getList request on a given source.
// Queue only that API per source; charts, tags and other providers can still load in parallel.
export const loadPlaylists = async(source: Source, tagId = '', page = 1, refresh = false) => {
  const sort = songlistState.sortList[source]?.[0]?.id
  if (!sort) return Promise.reject<ListInfo>(new Error('No playlist source'))
  const key = JSON.stringify([source, sort, tagId, page])
  const pending = playlistLoads.get(key)
  if (pending) return pending
  const start = async() => getList(source, tagId, sort, page, refresh)
  const previous = playlistQueues.get(source)
  const request: PlaylistRequest = (previous ? previous.then(start, start) : start()).finally(() => {
    playlistLoads.delete(key)
    if (playlistQueues.get(source) === request) playlistQueues.delete(source)
  })
  playlistLoads.set(key, request)
  playlistQueues.set(source, request)
  return request
}

export const loadTags = async(source: Source) => {
  const pending = tagLoads.get(source)
  if (pending) return pending
  const request = getTags(source).finally(() => { tagLoads.delete(source) })
  tagLoads.set(source, request)
  return request
}

export const loadChart = async(id: string, day: string, refresh = false) => {
  const pending = chartLoads.get(id)
  if (pending) return pending
  const expired = lastChartDay.has(id) && lastChartDay.get(id) !== day
  const request = getListDetail(id, 1, refresh || expired).then(result => {
    const tracks = uniqueTracks(result.list)
    if (tracks.length) lastChartDay.set(id, day)
    return tracks
  }).finally(() => { chartLoads.delete(id) })
  chartLoads.set(id, request)
  return request
}

export const loadCandidates = async(source: Source, day: string, refresh = false) => {
  const boards = await getBoardsList(source).catch(() => [])
  const { hot, fresh } = findDiscoveryBoards(boards)
  const fallback = boards.find(board => board.id !== fresh?.id)
  const get = async(board?: BoardItem) => board ? loadChart(board.id, day, refresh).catch(() => []) : []
  const [popular, recent] = await Promise.all([get(hot ?? fallback), get(fresh)])
  const tracks = uniqueTracks([...popular, ...recent])
  if (tracks.length) {
    return { tracks, popular: popular.length ? popular : recent, chartName: (popular.length ? (hot ?? fallback) : fresh)?.name ?? '' }
  }
  // An outage of the chart endpoint need not also blank both recommendation shelves.
  const first = (await loadPlaylists(source, '', 1, refresh)).list[0]
  if (first) {
    const page = await getPlaylistPage(first.id, source, 1, refresh)
    const songs = uniqueTracks(page.list)
    if (songs.length) return { tracks: songs, popular: [], chartName: '' }
  }
  throw new Error('No chart or playlist tracks')
}

export const loadTopic = async(source: Source, topic: 'folk' | 'douyin', day: string, refresh = false) => {
  const boards = await getBoardsList(source).catch(() => [])
  const board = findDiscoveryBoards(boards)[topic]
  const tracks = board ? await loadChart(board.id, day, refresh).catch(() => []) : []
  if (tracks.length) return { tracks, playlists: [], label: board!.name }
  const tags = await loadTags(source).catch(() => null)
  const pattern = topic === 'folk' ? /民谣|民謠/ : /抖音/
  const tag = [...(tags?.hotTag ?? []), ...(tags?.tags ?? []).flatMap(group => group.list ?? [])].find(item => pattern.test(item.name))
  if (tag?.id) {
    const result = await loadPlaylists(source, tag.id, 1, refresh).catch(() => null)
    if (result?.list.length) return { tracks: [], playlists: result.list, label: tag.name }
  }
  // Fixed public topics only. Don't mutate the user's active search, type, suggestions or history.
  const label = topic === 'folk' ? '民谣' : '抖音'
  const key = source + ':' + topic
  const cached = topicCache.get(key)
  if (cached && cached.day === day && !refresh) return cached
  const list = await musicSdk[source]?.songList?.search?.(label, 1, 12) as { list?: ListInfoItem[] } | undefined
  const playlists = (list?.list ?? []).filter(item => item?.source === source && item.id && pattern.test(item.name))
  const result = { day, tracks: [], playlists, label }
  if (playlists.length) topicCache.set(key, result)
  return result
}
