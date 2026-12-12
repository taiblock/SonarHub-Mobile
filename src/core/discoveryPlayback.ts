import { LIST_IDS } from '@/config/constant'
import { setTempList } from './list'
import { playList } from './player/player'
import { getListDetail, getListDetailAll } from './songlist'
import playerState from '@/store/player/state'
import listState from '@/store/list/state'
import type { ListInfoItem } from '@/store/songlist/state'
import { toast } from '@/utils/tools'

let intent = 0
let writes: Promise<void> = Promise.resolve()
const enqueue = async(fn: () => Promise<void>) => {
  const operation = writes.catch(() => {}).then(fn)
  writes = operation
  return operation
}

type Track = LX.Music.MusicInfoOnline
interface QueueRequest {
  id: string
  first: () => Promise<{ list: Track[], total: number, incomplete?: boolean }>
  all: () => Promise<Track[]>
  rows?: Track[]
  index?: number
  clamp?: boolean
}

// Cards, lists, rankings, albums and links share one intent counter AND one TEMP writer.
// A slow response must neither start after a newer selection nor replace a newer A→B→A queue.
const start = async(serial: number, listId: string, songs: LX.Music.MusicInfo[], index: number, before: typeof playerState.playMusicInfo) => {
  if (intent !== serial || playerState.playMusicInfo !== before) return false
  if (!songs[index]) throw new Error('Empty selection')
  let started = false
  await enqueue(async() => {
    if (intent !== serial || playerState.playMusicInfo !== before) return
    await setTempList(listId, [...songs])
    if (intent !== serial || playerState.playMusicInfo !== before || listState.tempListMeta.id !== listId) return
    started = true
    void playList(LIST_IDS.TEMP, index, true).catch(() => {
      if (intent === serial) toast('播放失败，请检查当前音源')
    })
  })
  return started
}

export const playDiscoveryTracks = async(songs: LX.Music.MusicInfo[], index: number, origin?: 'history') => {
  const serial = ++intent
  try {
    await start(serial, origin ?? 'sonar-discovery:' + String(serial), songs, index, playerState.playMusicInfo)
  } catch {
    if (intent === serial) toast('暂时无法播放，点按重试')
  }
}

export const playSourceQueue = async({ id, first, all, rows, index = 0, clamp = false }: QueueRequest) => {
  const serial = ++intent
  const before = playerState.playMusicInfo
  try {
    const page = rows?.length ? null : await first()
    if (serial !== intent || before !== playerState.playMusicInfo) return
    const shown = page?.list ?? rows ?? []
    if (clamp && index >= shown.length) {
      const full = await all()
      await start(serial, id, full, Math.min(index, full.length - 1), before)
      return
    }
    if (!await start(serial, id, shown, index, before)) return
    if (page && !page.incomplete && page.total <= shown.length) return

    const owner = listState.tempListMeta
    const active = () => intent === serial && listState.tempListMeta === owner && owner.id === id &&
      playerState.playInfo.playerListId === LIST_IDS.TEMP
    // Only append a matching suffix. A chart refreshed during playback may have a
    // different order; replacing its prefix could silently move the current track.
    void all().then(async tracks => {
      if (!active()) return
      if (shown.some((song, i) => song.id !== tracks[i]?.id)) throw new Error('Queue changed')
      if (tracks.length <= shown.length) return
      await enqueue(async() => {
        if (active()) await setTempList(id, [...shown, ...tracks.slice(shown.length)])
      })
    }).catch(() => {
      if (active()) toast('仅播放已加载的歌曲，点按列表重试补全')
    })
  } catch {
    if (intent === serial && playerState.playMusicInfo === before) toast('列表暂时无法播放，请稍后重试')
  }
}

export const playSourcePlaylist = async(source: LX.OnlineSource, id: string, rows?: Track[], index = 0, clamp = false) =>
  playSourceQueue({
    id: source + '__' + id,
    first: async() => getListDetail(id, source, 1),
    all: async() => getListDetailAll(source, id),
    rows,
    index,
    clamp,
  })

export const playDiscoveryPlaylist = async(item: ListInfoItem) => playSourcePlaylist(item.source, item.id)
