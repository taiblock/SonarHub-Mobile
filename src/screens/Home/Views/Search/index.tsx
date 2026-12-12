// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useRef, useEffect, useCallback, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import HeaderBar, { type HeaderBarProps, type HeaderBarType } from './HeaderBar'
import searchState, { type SearchType } from '@/store/search/state'
import searchMusicState, { type Source } from '@/store/search/music/state'
import searchSonglistState from '@/store/search/songlist/state'
import { getSearchSetting, saveSearchSetting } from '@/utils/data'
import { useTheme } from '@/store/theme/hook'
import TipList, { type TipListType } from './TipList'
import List, { type ListType } from './List'
import { addHistoryWord, setSearchText, setSearchType } from '@/core/search/search'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { closeSearch } from '@/screens/Home/Vertical/searchNavigation'
import commonState from '@/store/common/state'

export default () => {
  const theme = useTheme()
  const header = useRef<HeaderBarType>(null)
  const tips = useRef<TipListType>(null)
  const list = useRef<ListType>(null)
  const draft = useRef(searchState.searchText)
  const [type, setType] = useState(searchState.searchType)
  const source = useRef<Source>('all')
  const filtersChanged = useRef(false)

  const hideTips = useCallback(() => { tips.current?.hide() }, [])
  const blur = useCallback(() => {
    hideTips()
    header.current?.blur()
  }, [hideTips])

  useBackHandler(useCallback(() => {
    if (commonState.navActiveId !== 'nav_search' || Object.keys(commonState.componentIds).length !== 1) return false
    blur()
    draft.current = searchState.searchText
    header.current?.setText(draft.current)
    closeSearch()
    return true
  }, [blur]))

  const applyFilters = useCallback((nextType: SearchType, nextSource: Source, userAction: boolean) => {
    const sources = nextType === 'music' ? searchMusicState.sources : searchSonglistState.sources
    source.current = sources.includes(nextSource) ? nextSource : (sources[0] ?? 'all')
    setSearchType(nextType)
    setType(nextType)
    header.current?.setSourceList(sources, source.current)
    if (userAction) {
      filtersChanged.current = true
      blur()
      setSearchText(draft.current)
      void saveSearchSetting({ type: nextType, source: source.current })
    }
    list.current?.loadList(searchState.searchText, source.current, nextType)
  }, [blur])

  useEffect(() => {
    let active = true
    header.current?.setText(draft.current)
    void getSearchSetting().then(info => {
      if (active && !filtersChanged.current) applyFilters(info.type, info.source, false)
    }).catch(() => {
      if (active && !filtersChanged.current) applyFilters('music', 'all', false)
    })
    const handleTypeChange = (next: SearchType) => { applyFilters(next, source.current, true) }
    global.app_event.on('searchTypeChanged', handleTypeChange)
    return () => {
      active = false
      global.app_event.off('searchTypeChanged', handleTypeChange)
    }
  }, [applyFilters])

  const handleSourceChange: HeaderBarProps['onSourceChange'] = next => { applyFilters(type, next, true) }
  const handleTipSearch = (text: string) => {
    draft.current = text
    tips.current?.search(text)
  }
  const handleSearch = (keyword: string, forceMusic = false) => {
    const text = keyword.trim()
    blur()
    draft.current = text
    setSearchText(text)
    header.current?.setText(text)
    if (text) void addHistoryWord(text)
    if (forceMusic && type !== 'music') applyFilters('music', source.current, true)
    else list.current?.loadList(text, source.current, type)
  }
  const handleClear = () => {
    hideTips()
    draft.current = ''
    setSearchText('')
    list.current?.loadList('', source.current, type)
  }

  return (
    <View style={[styles.container, { backgroundColor: theme['c-content-background'] }]}>
      <HeaderBar
        ref={header}
        searchType={type}
        onSourceChange={handleSourceChange}
        onTipSearch={handleTipSearch}
        onSearch={handleSearch}
        onClear={handleClear}
        onHideTipList={hideTips}
        onShowTipList={() => { tips.current?.search(draft.current) }}
      />
      <View style={styles.content}>
        <TipList ref={tips} onSearch={handleSearch} />
        <List ref={list} onSearch={handleSearch} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { width: '100%', flex: 1 },
  content: { flex: 1 },
})
