// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { forwardRef, useImperativeHandle, useState } from 'react'
import type { SearchType } from '@/store/search/state'
import type { SearchQuery } from './useSearchResults'
import MusicList from './MusicList'
import BlankView from './BlankView'
import SonglistList from './SonglistList'

interface ListProps {
  onSearch: (keyword: string, forceMusic?: boolean) => void
}

export interface ListType {
  loadList: (text: string, source: SearchQuery['source'], type: SearchType) => void
}

export default forwardRef<ListType, ListProps>(({ onSearch }, ref) => {
  const [query, setQuery] = useState<(SearchQuery & { type: SearchType }) | null>(null)
  useImperativeHandle(ref, () => ({
    loadList(text, source, type) {
      setQuery({ text, source, type })
    },
  }), [])

  if (!query) return null
  if (!query.text) return <BlankView source={query.source} onSearch={onSearch} />
  const Results = query.type === 'songlist' ? SonglistList : MusicList
  return <Results key={query.source + ':' + query.text} query={query} />
})
