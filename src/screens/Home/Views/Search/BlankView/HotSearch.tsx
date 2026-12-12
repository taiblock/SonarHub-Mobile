// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { StyleSheet, TouchableOpacity } from 'react-native'
import { type Source } from '@/store/hotSearch/state'
import { getList } from '@/core/hotSearch'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { DiscoveryShelf, SearchWords, discoveryMetrics } from '@/screens/Home/components/DiscoveryShelf'

export interface HotSearchType {
  show: (source: Source) => void
}

export default forwardRef<HotSearchType, { onSearch: (keyword: string) => void, onHasContent: (value: boolean) => void }>(({ onSearch, onHasContent }, ref) => {
  const [list, setList] = useState<string[]>([])
  const [expanded, setExpanded] = useState(false)
  const requestRef = useRef(0)
  const lastSource = useRef<Source>()
  const t = useI18n()
  const theme = useTheme()
  const density = useInterfaceDensity()

  useEffect(() => { onHasContent(list.length > 0) }, [list.length, onHasContent])
  useEffect(() => () => { requestRef.current++ }, [])
  useImperativeHandle(ref, () => ({
    show(source) {
      const request = ++requestRef.current
      if (lastSource.current !== source) {
        lastSource.current = source
        setExpanded(false)
        setList([])
      }
      void getList(source).then(words => {
        if (request === requestRef.current) setList([...new Set(words.map(value => value.trim()).filter(Boolean))].slice(0, 10))
      }).catch(() => {
        if (request === requestRef.current) setList([])
      })
    },
  }), [])

  if (!list.length) return null
  const visible = list.slice(0, expanded ? 10 : 6)
  return (
    <DiscoveryShelf compact title={t('search_recommended_search')} action={list.length > 6 ? (
      <TouchableOpacity style={styles.expand} accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => { setExpanded(value => !value) }}>
        <Text size={density.fontSize} color={theme['c-font-label']}>{expanded ? t('search_collapse') : t('search_expand_all', { count: list.length })}</Text>
      </TouchableOpacity>
    ) : null}>
      <SearchWords testID="sonar-search-recommendation-rail" words={visible} expanded={expanded} onSearch={onSearch} />
    </DiscoveryShelf>
  )
})

const styles = StyleSheet.create({
  expand: { minWidth: discoveryMetrics.touchHeight, minHeight: discoveryMetrics.touchHeight, justifyContent: 'center', alignItems: 'flex-end' },
})
