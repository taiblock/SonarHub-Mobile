import { LIST_IDS } from '@/config/constant'
import { setTempList } from './list'
import { playList } from './player/player'
import { getListDetail, getListDetailAll } from './songlist'
import playerState from '@/store/player/state'
import listState from '@/store/list/state'
import type { ListInfoItem } from '@/store/songlist/state'
import { assertApiSupport, toast } from '@/utils/tools'
import {
  currentCollectionPlaybackMode, getUserPlaybackModeRevision, setCollectionPlaybackMode, setOrderedPlayback,
  type CollectionPlaybackSelection, type CollectionPlayMode,
} from './collectionOrder'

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
  source?: LX.OnlineSource
  first: () => Promise<{ list: Track[], total: number, incomplete?: boolean }>
  all: () => Promise<Track[]>
  rows?: Track[]
  index?: number
  clamp?: boolean
  ordered?: boolean | CollectionPlaybackSelection
  firstSupported?: boolean
}

const chooseStartIndex = (songs: LX.Music.MusicInfo[], mode?: CollectionPlayMode) => {
  if (mode !== 'random') return songs.findIndex(song => assertApiSupport(song.source))
  const eligible = songs.flatMap((song, i) => assertApiSupport(song.source) ? [i] : [])
  return eligible[Math.floor(Math.random() * eligible.length)] ?? -1
}

const setMode = (mode: CollectionPlayMode) => {
  if (mode === 'list') setOrderedPlayback()
  else setCollectionPlaybackMode(mode)
}

const isPrefix = (shown: Track[], full: Track[]) => shown.every((song, i) => song.id === full[i]?.id && song.source === full[i]?.source)

export const playLocalCollection = async(id: string, songs: LX.Music.MusicInfo[], mode: CollectionPlaybackSelection) => {
  const serial = ++intent
  const index = chooseStartIndex(songs, mode === 'current' ? currentCollectionPlaybackMode() : mode)
  if (index < 0) {
    toast('当前列表没有已启用的音频来源，未更换播放队列')
    return
  }
  try {
    if (mode !== 'current') setMode(mode)
    await playList(id, index, true)
  } catch {
    if (intent === serial) toast('播放失败，请检查当前音源')
  }
}

// Cards, lists, rankings, albums and links share one intent counter AND one TEMP writer.
// A slow response must neither start after a newer selection nor replace a newer A→B→A queue.
const start = async(serial: number, listId: string, songs: LX.Music.MusicInfo[], index: number, before: typeof playerState.playMusicInfo, commitMode?: () => void) => {
  if (intent !== serial || playerState.playMusicInfo !== before) return false
  if (!songs[index]) throw new Error('Empty selection')
  let started = false
  await enqueue(async() => {
    if (intent !== serial || playerState.playMusicInfo !== before) return
    await setTempList(listId, [...songs])
    if (intent !== serial || playerState.playMusicInfo !== before || listState.tempListMeta.id !== listId) return
    commitMode?.()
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

export const playSourceQueue = async({ id, source, first, all, rows, index = 0, clamp = false, ordered = false, firstSupported = false }: QueueRequest) => {
  const serial = ++intent
  const before = playerState.playMusicInfo
  const requested = ordered === true ? 'list' : ordered || undefined
  const explicitMode = requested === 'current' ? undefined : requested
  const modeRevision = explicitMode ? getUserPlaybackModeRevision() : undefined
  const isNewMode = () => modeRevision !== undefined && modeRevision !== getUserPlaybackModeRevision()
  const resolveMode = () => requested === 'current' || isNewMode() ? currentCollectionPlaybackMode() : explicitMode
  const commitMode = explicitMode ? () => { if (!isNewMode()) setMode(explicitMode) } : undefined
  const bulk = requested !== undefined || firstSupported
  try {
    if (bulk && source && !assertApiSupport(source)) {
      toast('当前列表没有已启用的音频来源，未更换播放队列')
      return
    }
    const page = rows?.length ? null : await first()
    if (serial !== intent || before !== playerState.playMusicInfo) return
    const shown = page?.list ?? rows ?? []
    if (clamp && index >= shown.length) {
      const full = await all()
      await start(serial, id, full, Math.min(index, full.length - 1), before)
      return
    }
    const canAppend = !page || !!page.incomplete || page.total > shown.length
    const startIndex = bulk ? chooseStartIndex(shown, resolveMode()) : index
    if (startIndex < 0) {
      if (bulk && canAppend) {
        // A list's first page may contain only disabled providers. Check the remaining
        // pages before declaring it unplayable, without moving a stale or reordered list.
        const full = await all()
        if (serial !== intent || before !== playerState.playMusicInfo) return
        if (!isPrefix(shown, full)) throw new Error('Queue changed')
        const loadedIndex = chooseStartIndex(full, resolveMode())
        if (loadedIndex >= 0) {
          await start(serial, id, full, loadedIndex, before, commitMode)
          return
        }
      }
      toast('当前列表没有已启用的音频来源，未更换播放队列')
      return
    }
    if (!await start(serial, id, shown, startIndex, before, commitMode)) return
    if (!canAppend) return

    const owner = listState.tempListMeta
    const active = () => intent === serial && listState.tempListMeta === owner && owner.id === id &&
      playerState.playInfo.playerListId === LIST_IDS.TEMP
    // Only append a matching suffix. A chart refreshed during playback may have a
    // different order; replacing its prefix could silently move the current track.
    void all().then(async tracks => {
      if (!active()) return
      if (!isPrefix(shown, tracks)) throw new Error('Queue changed')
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

export const playSourcePlaylist = async(source: LX.OnlineSource, id: string, rows?: Track[], index = 0, clamp = false, ordered: boolean | CollectionPlaybackSelection = false, firstSupported = false) =>
  playSourceQueue({
    id: source + '__' + id,
    source,
    first: async() => getListDetail(id, source, 1),
    all: async() => getListDetailAll(source, id),
    rows,
    index,
    clamp,
    ordered,
    firstSupported,
  })

export const playDiscoveryPlaylist = async(item: ListInfoItem) => playSourcePlaylist(item.source, item.id, undefined, 0, false, false, true)
