// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useRef, forwardRef, useImperativeHandle } from 'react'
import { StyleSheet, View } from 'react-native'
import { SearchAction } from '@/components/common/SearchField'
import { headerControlMetrics } from '@/components/common/headerControl'
import DiscoverySearchBar from '@/screens/Home/components/DiscoverySearchBar'
import { discoveryMetrics } from '@/screens/Home/components/DiscoveryShelf'
import { useI18n } from '@/lang'
import type { SearchType } from '@/store/search/state'
import SearchTypeSelector from '../SearchTypeSelector'

import SourceSelector, {
  type SourceSelectorType as _SourceSelectorType,
  type SourceSelectorProps as _SourceSelectorProps,
} from '@/components/SourceSelector'
import SearchInput, { type SearchInputType, type SearchInputProps } from './SearchInput'
import { type Source as MusicSource } from '@/store/search/music/state'
import { type Source as SonglistSource } from '@/store/search/songlist/state'

type Sources = Readonly<Array<MusicSource | SonglistSource>>
type SourceSelectorProps = _SourceSelectorProps<Sources>
type SourceSelectorType = _SourceSelectorType<Sources>

export interface HeaderBarProps {
  searchType: SearchType
  onSourceChange: SourceSelectorProps['onSourceChange']
  onTipSearch: SearchInputProps['onChangeText']
  onClear: SearchInputProps['onClear']
  onSearch: SearchInputProps['onSubmit']
  onHideTipList: SearchInputProps['onBlur']
  onShowTipList: SearchInputProps['onTouchStart']
}

export interface HeaderBarType {
  setSourceList: SourceSelectorType['setSourceList']
  setText: SearchInputType['setText']
  blur: SearchInputType['blur']
}


export default forwardRef<HeaderBarType, HeaderBarProps>(({ searchType, onSourceChange, onTipSearch, onClear, onSearch, onHideTipList, onShowTipList }, ref) => {
  const sourceSelectorRef = useRef<SourceSelectorType>(null)
  const searchInputRef = useRef<SearchInputType>(null)
  const t = useI18n()

  useImperativeHandle(ref, () => ({
    setSourceList(list, source) {
      sourceSelectorRef.current?.setSourceList(list, source)
    },
    setText(text) {
      searchInputRef.current?.setText(text)
    },
    blur() {
      searchInputRef.current?.blur()
    },
  }), [])


  return (
    <View>
      <DiscoverySearchBar action={(
        <SearchAction label={t('nav_search')} onPress={() => { onSearch(searchInputRef.current?.getText() ?? '') }} />
      )}>
        <SearchInput
          ref={searchInputRef}
          onChangeText={onTipSearch}
          onSubmit={onSearch}
          onClear={onClear}
          onBlur={onHideTipList}
          onTouchStart={onShowTipList}
        />
      </DiscoverySearchBar>
      <View style={styles.options}>
        <View style={styles.types}><SearchTypeSelector selected={searchType} /></View>
        <View style={styles.source}>
          <SourceSelector ref={sourceSelectorRef} onSourceChange={onSourceChange} center compact />
        </View>
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  options: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: discoveryMetrics.inset, height: headerControlMetrics.touchHeight },
  source: { height: headerControlMetrics.touchHeight, flexShrink: 0 },
  types: { flex: 1, height: headerControlMetrics.touchHeight },
})
