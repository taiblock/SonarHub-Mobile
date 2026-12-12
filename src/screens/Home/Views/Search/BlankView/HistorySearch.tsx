// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { StyleSheet, TouchableOpacity } from 'react-native'
import { DiscoveryShelf, SearchWords, discoveryMetrics } from '@/screens/Home/components/DiscoveryShelf'
import { type InitState } from '@/store/hotSearch/state'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { clearHistoryList, getSearchHistory, removeHistoryWord } from '@/core/search/search'


export type List = NonNullable<InitState['sourceList'][keyof InitState['sourceList']]>

interface HistorySearchProps {
  onHasContent: (value: boolean) => void
  onSearch: (keyword: string) => void
}
export interface HistorySearchType {
  show: () => void
}

export default forwardRef<HistorySearchType, HistorySearchProps>(({ onSearch, onHasContent }, ref) => {
  const [list, setList] = useState<List>([])
  const isUnmountedRef = useRef(false)
  const t = useI18n()
  useEffect(() => { onHasContent(list.length > 0) }, [list.length, onHasContent])
  const theme = useTheme()
  const density = useInterfaceDensity()

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

  useImperativeHandle(ref, () => ({
    show() {
      void getSearchHistory().then((list) => {
        if (isUnmountedRef.current) return
        setList([...list])
      }).catch(() => {
        if (!isUnmountedRef.current) setList([])
      })
    },
  }), [])

  const handleClear = () => {
    clearHistoryList()
    setList([])
  }

  const handleRemove = (keyword: string) => {
    const index = list.indexOf(keyword)
    if (index < 0) return
    removeHistoryWord(index)
    setList(list.filter(item => item !== keyword))
  }

  return (
    list.length
      ? (
          <DiscoveryShelf compact title={t('search_history_search')} action={(
            <TouchableOpacity accessibilityRole="button" onPress={handleClear} style={styles.titleBtn}>
              <Text size={density.fontSize} color={theme['c-font-label']}>{t('search_clear_history')}</Text>
            </TouchableOpacity>
          )}>
            <SearchWords testID="sonar-search-history-rail" words={list} onSearch={onSearch} onRemove={handleRemove} />
          </DiscoveryShelf>
        )
      : null
  )
})


const styles = StyleSheet.create({
  titleBtn: { minWidth: discoveryMetrics.touchHeight, minHeight: discoveryMetrics.touchHeight, justifyContent: 'center', alignItems: 'flex-end' },
})
