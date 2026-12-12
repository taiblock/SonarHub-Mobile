// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { discoveryMetrics } from '@/screens/Home/components/DiscoveryShelf'
import musicSdk from '@/utils/musicSdk'
import searchState from '@/store/search/state'

export interface TipListType {
  search: (keyword: string) => void
  hide: () => void
}

const ROW_HEIGHT = 44
export default forwardRef<TipListType, { onSearch: (keyword: string) => void }>(({ onSearch }, ref) => {
  const theme = useTheme()
  const request = useRef(0)
  const target = useRef('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [rows, setRows] = useState<string[]>([])

  const cancel = () => {
    request.current++
    if (timer.current != null) clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => cancel, [])

  useImperativeHandle(ref, () => ({
    search(keyword) {
      if (!keyword || keyword === target.current) return
      cancel()
      target.current = keyword
      setRows([])
      const token = request.current
      timer.current = setTimeout(() => {
        timer.current = null
        void musicSdk[searchState.temp_source].tipSearch.search(keyword).then((result: string[]) => {
          if (token !== request.current) return
          setRows([...new Set(result)].filter(Boolean).slice(0, 10))
        }).catch(() => {
          if (token === request.current) target.current = ''
        })
      }, 250)
    },
    hide() {
      target.current = ''
      cancel()
      setRows([])
    },
  }), [])

  if (!rows.length) return null
  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      <View style={[styles.panel, { backgroundColor: theme['c-content-background'], borderColor: theme['c-border-background'] }]}>
        <FlatList
          data={rows}
          keyboardShouldPersistTaps="always"
          keyExtractor={item => item}
          getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
          renderItem={({ item }) => (
            <TouchableOpacity accessibilityRole="button" style={[styles.row, { borderBottomColor: theme['c-border-background'] }]} onPress={() => { onSearch(item) }}>
              <Text numberOfLines={1} size={discoveryMetrics.fontSize}>{item}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  overlay: { position: 'absolute', left: discoveryMetrics.inset, right: discoveryMetrics.inset, top: 2, bottom: 0, zIndex: 10 },
  panel: { flexShrink: 1, maxHeight: ROW_HEIGHT * 5 + 2, elevation: 6, borderRadius: discoveryMetrics.radius, borderWidth: 1, overflow: 'hidden' },
  row: { height: ROW_HEIGHT, justifyContent: 'center', paddingHorizontal: 12, borderBottomWidth: 0.5 },
})
