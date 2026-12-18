// Modified by Sonar Hub contributors, 2026-12-16. See NOTICE.
import { arrShuffle } from '@/utils'


export const sortListMusicInfo = (list: LX.Music.MusicInfo[], sortType: 'up' | 'down' | 'random', fieldName: 'name' | 'singer' | 'album' | 'time' | 'source', localeId: string) => {
  localeId = localeId.replaceAll('_', '-')
  if (sortType === 'random') {
    arrShuffle(list)
    return list
  }
  if (sortType !== 'up' && sortType !== 'down') return list
  const descending = sortType === 'down'
  const large = list.length >= 64
  if (fieldName === 'time') {
    // Reuse exact legacy parse results for repeated labels in this sort only.
    // A large catalogue with all unique labels cannot grow this map unbounded.
    const cache = large ? new Map<string, number>() : null
    const read = (value: string) => {
      if (!value) return 0
      const cached = cache?.get(value)
      if (cached !== undefined) return cached
      const parts = value.split(':')
      let seconds = 0
      let unit = 1
      while (parts.length) {
        seconds += parseInt(parts.pop()!) * unit
        unit *= 60
      }
      if (cache && cache.size < 4096) cache.set(value, seconds)
      return seconds
    }
    list.sort((a, b) => {
      const left = descending ? b.interval : a.interval
      const right = descending ? a.interval : b.interval
      if (left == null) return right == null ? 0 : -1
      return right == null ? 1 : read(left) - read(right)
    })
    return list
  }
  if (fieldName !== 'name' && fieldName !== 'singer' && fieldName !== 'source' && fieldName !== 'album') return list
  const key = (row: LX.Music.MusicInfo) => fieldName === 'album' ? row.meta.albumName : row[fieldName]
  // Reusing a collator avoids an ICU setup per localeCompare. Older runtimes
  // without it and short lists follow the same string method as before.
  let compare: ((a: string, b: string) => number) | undefined
  list.sort((a, b) => {
    const left = key(descending ? b : a)
    const right = key(descending ? a : b)
    if (left == null) return right == null ? 0 : -1
    if (right == null) return 1
    if (typeof left !== 'string' || !large || typeof Intl === 'undefined' || typeof Intl.Collator !== 'function') return left.localeCompare(right, localeId)
    compare ??= new Intl.Collator(localeId).compare
    return compare(left, right)
  })
  return list
}

const variantRxp = /(\(|（).+(\)|）)/g
const variantRxp2 = /\s|'|\.|,|，|&|"|、|\(|\)|（|）|`|~|-|<|>|\||\/|\]|\[/g
export interface DuplicateMusicItem {
  id: string
  index: number
  group: string
  musicInfo: LX.Music.MusicInfo
}
/**
 * 过滤列表内重复的歌曲
 * @param list 歌曲列表
 * @param isFilterVariant 是否过滤 Live Explicit 等歌曲名
 * @returns
 */
export const filterDuplicateMusic = async(list: LX.Music.MusicInfo[], isFilterVariant: boolean = true) => {
  const listMap = new Map<string, DuplicateMusicItem[]>()
  const duplicateList = new Set<string>()
  const handleFilter = (name: string, index: number, musicInfo: LX.Music.MusicInfo) => {
    if (listMap.has(name)) {
      const targetMusicInfo = listMap.get(name)
      targetMusicInfo!.push({
        id: musicInfo.id,
        index,
        musicInfo,
        group: name,
      })
      duplicateList.add(name)
    } else {
      listMap.set(name, [{
        id: musicInfo.id,
        index,
        musicInfo,
        group: name,
      }])
    }
  }
  if (isFilterVariant) {
    list.forEach((musicInfo, index) => {
      let musicInfoName = musicInfo.name.toLowerCase().replace(variantRxp, '').replace(variantRxp2, '')
      musicInfoName ||= musicInfo.name.toLowerCase().replace(/\s+/g, '')
      handleFilter(musicInfoName, index, musicInfo)
    })
  } else {
    list.forEach((musicInfo, index) => {
      const musicInfoName = musicInfo.name.toLowerCase().trim()
      handleFilter(musicInfoName, index, musicInfo)
    })
  }
  // console.log(duplicateList)
  const duplicateNames = Array.from(duplicateList)
  duplicateNames.sort((a, b) => a.localeCompare(b))
  return duplicateNames.map(name => listMap.get(name)!).flat()
}
