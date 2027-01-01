import AsyncStorage from '@react-native-async-storage/async-storage'
import playerState from '@/store/player/state'

export interface HistoryEntry { id: string, name: string, singer: string, at: number, music?: LX.Music.MusicInfo }
const KEY = '@sonar_history_v1'
// The committed snapshot is changed only after AsyncStorage succeeds. Each
// queued mutation reads that snapshot when it starts, never a stale UI copy.
const LIMIT = 10000
let committed: HistoryEntry[] = []
let pendingAdds: HistoryEntry[] = []
let entries: HistoryEntry[] = []
const listeners = new Set<() => void>()
let loaded = false
let loading: Promise<void> | null = null
let readError: Error | null = null
let listening = false
let recorded = false
let listenedSeconds = 0
let lastProgress: { position: number, at: number } | null = null
let writes: Promise<void> = Promise.resolve()
const notify = () => {
  entries = pendingAdds.length ? committed.concat(pendingAdds).slice(-LIMIT) : committed
  for (const listener of listeners) listener()
}
export const getHistory = () => entries.slice()
export const getHistoryReadError = () => readError
export const subscribeHistory = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

const hydrate = async(): Promise<void> => {
  if (loaded) return Promise.resolve()
  if (loading) return loading
  loading = (async() => {
    try {
      const raw = await AsyncStorage.getItem(KEY)
      const value: unknown = raw == null ? [] : JSON.parse(raw)
      if (!Array.isArray(value) || value.some(x => !x || typeof x.id !== 'string' || typeof x.at !== 'number')) throw new Error('Invalid history data')
      committed = value.slice(-LIMIT) as HistoryEntry[]
      loaded = true
      readError = null
    } catch (err) {
      readError = err instanceof Error ? err : new Error(String(err))
      throw readError
    } finally {
      loading = null
      notify()
    }
  })()
  return loading
}

const enqueue = async(change: (list: HistoryEntry[]) => HistoryEntry[], added?: HistoryEntry) => {
  const result = writes.then(async() => {
    await hydrate()
    const next = change(committed)
    if (next === committed) return
    await AsyncStorage.setItem(KEY, JSON.stringify(next))
    // Serialized: this is the only writer after hydrate; newer changes wait in writes.
    // eslint-disable-next-line require-atomic-updates
    committed = next
  }).finally(() => {
    if (added) pendingAdds = pendingAdds.filter(e => e !== added)
    notify()
  })
  writes = result.catch(() => {})
  return result
}

export const removeHistoryTracks = async(ids: readonly string[]) => {
  const keys = new Set(ids.filter(id => typeof id === 'string' && id.length > 0))
  if (!keys.size) return Promise.resolve()
  return enqueue(list => list.some(e => keys.has(e.id)) ? list.filter(e => !keys.has(e.id)) : list)
}
export const clearHistory = async() => enqueue(list => list.length ? [] : list)

export const initHistory = async() => {
  // History is optional: do not block unrelated app startup on a storage error.
  // Mutations still await hydrate() and cannot overwrite unread storage.
  try { await hydrate() } catch {}
  if (listening) return
  listening = true
  global.state_event.on('playMusicInfoChanged', () => { recorded = false; listenedSeconds = 0; lastProgress = null })
  global.state_event.on('playStateChanged', () => { lastProgress = null })
  global.state_event.on('playProgressChanged', progress => {
    const music = playerState.playMusicInfo.musicInfo
    if (!music || !playerState.isPlay || recorded) { lastProgress = null; return }
    const now = Date.now()
    const position = progress.nowPlayTime
    if (lastProgress) {
      const elapsed = Math.max(0, (now - lastProgress.at) / 1000)
      const delta = position - lastProgress.position
      const rate = Math.max(0.1, playerState.playRate || 1)
      // Ignore jumps caused by seeking; accumulate only time with advancing audio.
      if (delta > 0 && delta <= elapsed * rate + 2) listenedSeconds += Math.min(elapsed, delta / rate)
    }
    lastProgress = { position, at: now }
    if (listenedSeconds < 5) return
    const info = 'progress' in music ? music.metadata.musicInfo : music
    recorded = true
    const added = { id: music.id, name: info.name, singer: info.singer, at: Date.now(), music: info }
    pendingAdds.push(added)
    notify()
    void enqueue(list => list.concat(added).slice(-LIMIT), added).catch(() => {})
  })
}
