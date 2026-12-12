import type { Source } from '@/store/search/music/state'

interface SearchState<Item> {
  searchText: string
  source: Source
  sources: Source[]
  listInfos: Partial<Record<Source, {
    list: Item[]
    limit: number
    page: number
    key: string | null
    maxPage?: number
  }>>
  maxPages: Partial<Record<Source, number>>
}

export interface SearchPage<Item> {
  list: Item[]
  page: number
  end: boolean
}

// One active query per result tab, including source changes and cache hits.
// Only a completed request can own a cache key. Pending requests never reuse
// the previous keyword's rows, even when a refresh fails or A → B → A races.
export const createPagedSearch = <Item, Result extends { list: unknown[] }>(
  state: SearchState<Item>,
  fetchPage: (source: LX.OnlineSource, text: string, page: number, limit: number) => Promise<Result>,
  setListInfo: (data: Result | Result[], page: number, text: string) => Item[],
) => {
  let revision = 0
  return async(text: string, page: number, source: Source, refresh = false): Promise<SearchPage<Item> | null> => {
    const request = ++revision
    const info = state.listInfos[source]
    if (!info || !text) return null
    const snapshot = () => ({
      list: info.list,
      page: info.page,
      end: info.page >= (info.maxPage ?? state.maxPages[source] ?? 0),
    })
    const sameQuery = state.source === source && state.searchText === text && info.key === text
    if (page === 1 && sameQuery && !refresh && info.list.length) return snapshot()
    if (page > 1 && (!sameQuery || page !== info.page + 1 || snapshot().end)) return null

    const providers = source === 'all'
      ? state.sources.filter((id): id is LX.OnlineSource => id !== 'all' && (page === 1 || page <= (state.maxPages[id] ?? 0)))
      : [source]
    const responses = await Promise.allSettled(providers.map(async id => fetchPage(id, text, page, info.limit)))
    if (request !== revision) return null

    const results: Result[] = []
    for (const response of responses) {
      if (response.status === 'fulfilled') results.push(response.value)
    }
    if (!results.length) throw new Error('No search provider returned a result')
    if (source === 'all' && page === 1) state.maxPages = {}
    setListInfo(source === 'all' ? results : results[0], page, text)
    state.searchText = text
    state.source = source
    info.key = text
    // Providers can report more pages than actually exist. Remember the
    // first empty page so re-entering the results cannot restart pagination.
    if (!results.some(data => data.list.length)) {
      if (info.maxPage != null) info.maxPage = page
      else state.maxPages[source] = page
    }
    return snapshot()
  }
}
