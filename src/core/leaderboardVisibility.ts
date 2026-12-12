import { useEffect, useSyncExternalStore } from 'react'
import { getData, saveData } from '@/plugins/storage'

type Visibility = Partial<Record<LX.OnlineSource, string[]>>
const key = 'sonar.leaderboard.hidden.v1'
let visibility: Visibility = {}
let ready = false
let loading: Promise<void> | undefined
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
const notify = () => { for (const listener of listeners) listener() }
export const readLeaderboardVisibility = (source: LX.OnlineSource) => visibility[source]
const getSnapshot = () => visibility

export const loadLeaderboardVisibility = async() => {
  if (ready) return
  loading ??= getData<Visibility>(key).then(value => {
    if (value && typeof value === 'object') visibility = value
    ready = true
    notify()
  }).finally(() => { loading = undefined })
  return loading
}

export const useLeaderboardVisibility = () => {
  useEffect(() => { void loadLeaderboardVisibility().catch(() => {}) }, [])
  return useSyncExternalStore(subscribe, getSnapshot)
}

export const visibleLeaderboardBoards = <T extends { id: string }>(boards: T[], hidden?: readonly string[]) => {
  if (!Array.isArray(hidden) || !hidden.length) return boards
  const excluded = new Set(hidden)
  const visible = boards.filter(board => !excluded.has(board.id))
  return visible.length ? visible : boards.slice(0, 1)
}

let writes: Promise<void> = Promise.resolve()
export const saveLeaderboardVisibility = async(source: LX.OnlineSource, hidden: string[]) => {
  const ids = [...new Set(hidden)]
  const operation = writes.catch(() => {}).then(async() => {
    await loadLeaderboardVisibility()
    const next = { ...visibility, [source]: ids }
    await saveData(key, next)
    // Writes are serialized before this callback runs.
    // eslint-disable-next-line require-atomic-updates
    visibility = next
    notify()
  })
  writes = operation
  return operation
}
