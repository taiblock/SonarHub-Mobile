import { toNewMusicInfo } from '@/utils'

type Song = LX.Music.MusicInfoOnline
interface NativePage { list: Song[], source: LX.OnlineSource | null, page: number, limit: number, total: number }
interface Cursor<T> {
  info?: T
  loaded: Song[]
  ids: Set<string>
  page: number
  pages: number
  received: number
  pending?: Promise<void>
}

const PAGE_SIZE = 30

// Provider pages may contain 10, 100 or all songs. Never derive a native cursor from a
// 30-row UI page: the scroller and the player frequently request the same suffix together.
export const createSourcePages = <T extends NativePage>(fetch: (source: LX.OnlineSource, id: string, page: number) => Promise<T>) => {
  const cache = new Map<string, Cursor<T>>()
  const load = async(source: LX.OnlineSource, id: string, page: number, refresh: boolean) => {
    const key = source + '__' + id
    const cursor: Cursor<T> = (refresh ? undefined : cache.get(key)) ?? { loaded: [], ids: new Set(), page: 0, pages: 1, received: 0 }
    cache.set(key, cursor)
    const advance = async() => {
      const next = cursor.page + 1
      const result = await fetch(source, id, next)
      if (cache.get(key) !== cursor) throw new Error('Replaced list')
      if (result.source !== source || Number(result.page) !== next || !Array.isArray(result.list)) throw new Error('Invalid list page')
      const total = Number(result.total)
      if (!total && result.list.length) throw new Error('Missing list size')
      const limit = Number(result.limit)
      if (!Number.isSafeInteger(total) || total < 0 || (total > 0 && (!Number.isSafeInteger(limit) || limit < 1))) throw new Error('Invalid list size')
      if (cursor.info && Number(cursor.info.total) !== total) throw new Error('List changed during loading')
      const songs = result.list.map(m => toNewMusicInfo(m) as Song)
      if (songs.some(song => song.source !== source || !song.id)) throw new Error('Invalid song source')
      const album = /^(?:digest-13|album)__([1-9]\d{0,18})$/.exec(id)?.[1]
      if (album && songs.some(song => song.meta.albumId != null && String(song.meta.albumId) !== album)) throw new Error('Wrong album')
      if (total && !songs.some(song => !cursor.ids.has(song.id))) throw new Error('Missing or repeated list page')
      if (!cursor.info) {
        cursor.info = { ...result, list: [], total }
        cursor.pages = total > 0 ? Math.ceil(total / limit) : 1
      }
      for (const song of songs) {
        if (cursor.ids.has(song.id)) continue
        cursor.ids.add(song.id)
        cursor.loaded.push(song)
      }
      cursor.received += songs.length
      cursor.page = cursor.received >= total ? cursor.pages : next
    }

    const target = page ? page * PAGE_SIZE : Infinity
    while (cursor.page < cursor.pages && cursor.loaded.length < target) {
      // Never advance a failed cursor, including a provider returning an empty success.
      cursor.pending ??= advance().finally(() => { cursor.pending = undefined })
      await cursor.pending
    }
    const info = cursor.info!
    const finished = cursor.page >= cursor.pages
    const incomplete = finished && cursor.received < info.total
    if (!page && incomplete) {
      if (cache.get(key) === cursor) cache.delete(key)
      throw new Error('Incomplete source list')
    }
    const total = finished ? cursor.loaded.length : info.total
    return {
      ...info,
      page,
      total,
      incomplete,
      limit: PAGE_SIZE,
      maxPage: Math.ceil(total / PAGE_SIZE),
      list: page ? cursor.loaded.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) : [...cursor.loaded],
    }
  }

  return {
    page: async(source: LX.OnlineSource, id: string, page: number, refresh: boolean) => load(source, id, page, refresh),
    all: async(source: LX.OnlineSource, id: string, refresh: boolean) => (await load(source, id, 0, refresh)).list,
  }
}
