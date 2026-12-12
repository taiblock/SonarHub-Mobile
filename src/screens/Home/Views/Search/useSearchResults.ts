import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { SearchPage } from '@/core/search/pagedSearch'
import type { Source } from '@/store/search/music/state'

export interface SearchQuery {
  text: string
  source: Source
}

interface ResultsView {
  setStatus: (status: 'loading' | 'refreshing' | 'end' | 'empty' | 'error' | 'idle') => void
}

export const useSearchResults = <Item, View extends ResultsView>(
  query: SearchQuery,
  list: RefObject<View>,
  search: (text: string, page: number, source: Source, refresh?: boolean) => Promise<SearchPage<Item> | null>,
  show: (view: View, items: Item[], append: boolean, showSource: boolean) => void,
) => {
  const actions = useRef<{ refresh: () => void, more: () => void } | null>(null)

  useLayoutEffect(() => {
    const { text, source } = query
    let active = true
    const cursor = { loading: false, nextPage: 1, failedRefresh: false }

    const load = async(refresh = false) => {
      if (!active || cursor.loading || (!refresh && !cursor.nextPage)) return
      const page = refresh ? 1 : cursor.nextPage
      cursor.loading = true
      list.current?.setStatus(refresh ? 'refreshing' : 'loading')
      try {
        const result = await search(text, page, source, refresh)
        if (!active || !list.current) return
        if (!result) {
          list.current.setStatus('error')
          return
        }
        cursor.failedRefresh = false
        cursor.nextPage = result.end ? 0 : result.page + 1
        show(list.current, result.list, page > 1, source === 'all')
        list.current.setStatus(!result.list.length ? 'empty' : result.end ? 'end' : 'idle')
      } catch {
        if (!active) return
        cursor.failedRefresh = refresh
        list.current?.setStatus('error')
      } finally {
        cursor.loading = false
      }
    }

    actions.current = {
      refresh: () => { void load(true) },
      more: () => { void load(cursor.failedRefresh) },
    }
    void load()
    return () => {
      active = false
      actions.current = null
    }
  }, [query, list, search, show])

  return {
    onRefresh: () => { actions.current?.refresh() },
    onLoadMore: () => { actions.current?.more() },
  }
}
