import AsyncStorage from '@react-native-async-storage/async-storage'
import playerState from '@/store/player/state'

export interface HistoryEntry { id: string, name: string, singer: string, at: number, music?: LX.Music.MusicInfo }
const KEY = '@sonar_history_v1'
let entries: HistoryEntry[] = []
const listeners = new Set<() => void>()
let recorded = false
let listenedSeconds = 0
let lastProgress: { position: number, at: number } | null = null
let initialized = false
let writeQueue = Promise.resolve()
const notify = () => { for (const listener of listeners) listener() }
export const getHistory = () => entries.slice()
export const subscribeHistory = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const persist = () => { const data = JSON.stringify(entries); writeQueue = writeQueue.catch(() => {}).then(() => AsyncStorage.setItem(KEY, data)); return writeQueue }
export const clearHistory = async() => { entries = []; notify(); await persist() }
export const initHistory = async() => {
  if (initialized) return
  initialized = true
  try {
    const raw = await AsyncStorage.getItem(KEY)
    const value: unknown = raw ? JSON.parse(raw) : []
    if (Array.isArray(value)) entries = value.filter(x => x && typeof x.id === 'string' && typeof x.at === 'number').slice(-10000) as HistoryEntry[]
  } catch { entries = [] }
  notify()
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
    entries = [...entries, { id: music.id, name: info.name, singer: info.singer, at: Date.now(), music: info }].slice(-10000)
    notify()
    void persist().catch(() => {})
  })
}
