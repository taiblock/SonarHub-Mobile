// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useRef } from 'react'
import { search } from '@/core/search/songlist'
import Songlist, { type SonglistType } from '@/screens/Home/Views/SongList/components/Songlist'
import type { ListInfoItem } from '@/store/search/songlist/state'
import { useSearchResults, type SearchQuery } from './useSearchResults'

const showPlaylists = (view: SonglistType, items: ListInfoItem[], append: boolean, showSource: boolean) => {
  view.setList(items, showSource)
}

export default ({ query }: { query: SearchQuery }) => {
  const list = useRef<SonglistType>(null)
  const handlers = useSearchResults(query, list, search, showPlaylists)
  return <Songlist ref={list} {...handlers} />
}
