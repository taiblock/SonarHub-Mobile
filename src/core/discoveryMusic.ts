import type { HistoryEntry } from './history'
import type { BoardItem } from '@/store/leaderboard/state'

type Track = LX.Music.MusicInfoOnline
const dayMs = 86400000

export const dayStamp = (date = new Date()) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')

// A stable order for today's device-local date. Do not send the listening history to a provider.
const jitter = (key: string) => {
  let hash = 2166136261
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619)
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296
}

const clean = (text?: string) => typeof text === 'string' ? text.trim().toLowerCase().replace(/\s+/g, ' ') : ''
const artistNames = (singer: string) => {
  if (typeof singer !== 'string') return []
  return [...new Set(singer.split(/[、;；，]|\s[&/]\s/).map(value => value.trim()).filter(name => name && !/^(?:群星|佚名|未知歌手|unknown|various artists)$/i.test(name)))]
}
const songKey = (track: Pick<Track, 'singer' | 'name'>) => clean(track.name) + '|' + clean(track.singer)

export const uniqueTracks = (songs: Track[]) => {
  const ids = new Set<string>()
  const keys = new Set<string>()
  return songs.filter(song => {
    if (!song?.id || !clean(song.name)) return false
    const key = songKey(song)
    if (keys.has(key) || ids.has(song.id)) return false
    keys.add(key)
    ids.add(song.id)
    return true
  })
}

// This is a ranking within the sampled hot chart, not an official all-platform artist chart.
export const chartArtists = (songs: Track[]) => {
  const artists = new Map<string, { name: string, appearances: number, points: number }>()
  uniqueTracks(songs).forEach((track, index) => {
    for (const name of artistNames(track.singer)) {
      const key = clean(name)
      const item = artists.get(key) ?? { name, appearances: 0, points: 0 }
      item.appearances++
      item.points += 1 / Math.log2(index + 2)
      artists.set(key, item)
    }
  })
  return [...artists.values()].sort((a, b) => b.points - a.points).slice(0, 12)
}

export const findDiscoveryBoards = (items: BoardItem[]) => ({
  hot: items.find(item => /^(热歌榜|熱歌榜|TOP\s*500)$/i.test(item.name)) ??
    items.find(item => /热歌|熱歌|畅销|暢銷|流行指数|流行指數/.test(item.name) && !/快手|抖音|DJ|网络|網絡|后|後/.test(item.name)),
  fresh: items.find(item => /^(?:咪咕尖叫)?新歌/.test(item.name)) ?? items.find(item => /飙升|飆升|上升|新歌/.test(item.name)),
  douyin: items.find(item => item.name.includes('抖音')),
  folk: items.find(item => /民谣|民謠/.test(item.name)),
})

export const rankDiscovery = (tracks: Track[], history: HistoryEntry[], date = new Date(), batch = 0) => {
  const today = dayStamp(date)
  const now = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const preferences = new Map<string, number>()
  const repeats = new Set<string>()
  for (const record of history.slice(-500)) {
    if (!Number.isFinite(record.at)) continue
    const age = Math.max(0, (now - record.at) / dayMs)
    if (age > 90) continue
    if (age < 7) repeats.add(songKey(record))
    for (const artist of artistNames(record.singer)) {
      const key = clean(artist)
      preferences.set(key, (preferences.get(key) ?? 0) + Math.pow(0.5, age / 14))
    }
  }

  const candidates = uniqueTracks(tracks).map((track, index) => {
    const artists = artistNames(track.singer).map(clean)
    const affinity = Math.max(0, ...artists.map(artist => preferences.get(artist) ?? 0))
    const repeated = repeats.has(songKey(track))
    const novelty = repeated ? -2 : 0
    const base = today + ':' + track.id
    return {
      track,
      artist: artists[0] ?? songKey(track),
      personalized: affinity > 0 && !repeated,
      daily: novelty + jitter(base) + 0.4 / (1 + index / 10),
      taste: novelty + Math.min(1.6, Math.log1p(affinity)) + jitter(base + ':' + String(batch)) * 0.65,
    }
  })

  const take = (criterion: 'daily' | 'taste', limit: number, excluded: Set<string>) => {
    const counts = new Map<string, number>()
    const chosen: typeof candidates = []
    const sorted = candidates.filter(item => !excluded.has(item.track.id)).sort((a, b) => b[criterion] - a[criterion])
    // Diverse artists first, then fill small/single-artist catalogues rather than leaving holes.
    for (const cap of [1, 2, limit]) {
      for (const item of sorted) {
        if (chosen.length >= limit) return chosen
        const count = counts.get(item.artist) ?? 0
        if (count >= cap || chosen.includes(item)) continue
        counts.set(item.artist, count + 1)
        chosen.push(item)
      }
    }
    return chosen
  }

  // Keep the best genuine matches in the personal shelf, not in both rows.
  const reserved = new Set(candidates.filter(row => row.personalized).sort((a, b) => b.taste - a.taste)
    .slice(0, Math.min(4, Math.floor(candidates.length / 3))).map(item => item.track.id))
  const daily = take('daily', Math.min(12, Math.ceil(candidates.length / 2)), reserved).map(item => item.track)
  const guessed = take('taste', 12, new Set(daily.map(track => track.id)))
  return { daily, personal: guessed.map(item => item.track), matched: guessed.some(item => item.personalized) }
}

// A missing count is unknown, not zero listeners. Keep upstream 万 / 亿 units intact.
export const listenLabel = (raw?: string | number) => {
  const text = String(raw ?? '').trim().replace(/,/g, '').replace(/(?:次播放|次收听|人收听|人听|次|人)$/u, '')
  if (/^\d+(?:\.\d+)?[万萬亿億]$/.test(text)) return text
  if (!/^\d+(?:\.\d+)?$/.test(text)) return ''
  const count = Number(text)
  if (!Number.isSafeInteger(count)) return ''
  if (count >= 1e8) return String(Math.floor(count / 1e7) / 10) + '亿'
  if (count >= 1e4) return String(Math.floor(count / 1e3) / 10) + '万'
  return String(count)
}
