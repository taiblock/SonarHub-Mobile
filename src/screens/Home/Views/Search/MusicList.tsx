// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useRef } from 'react'
import OnlineList, { type OnlineListType } from '@/components/OnlineList'
import { search } from '@/core/search/music'
import { useSearchResults, type SearchQuery } from './useSearchResults'

const showSongs = (view: OnlineListType, items: LX.Music.MusicInfoOnline[], append: boolean, showSource: boolean) => {
  view.setList(items, append, showSource)
}

export default ({ query }: { query: SearchQuery }) => {
  const list = useRef<OnlineListType>(null)
  const handlers = useSearchResults(query, list, search, showSongs)
  return <OnlineList ref={list} {...handlers} checkHomePagerIdle />
}
