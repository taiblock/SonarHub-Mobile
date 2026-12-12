// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useState, useMemo, forwardRef, useImperativeHandle } from 'react'
import { FlatList, View, StyleSheet, RefreshControl, type FlatListProps } from 'react-native'

import ListItem from './ListItem'
import { type ListInfoItem } from '@/store/songlist/state'
import { useLayout } from '@/utils/hooks'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { discoveryMetrics } from '@/screens/Home/components/DiscoveryShelf'
import Text from '@/components/common/Text'

type FlatListType = FlatListProps<ListInfoItem>

const { inset, gap, cardWidth } = discoveryMetrics

export interface ListProps {
  onRefresh: () => void
  onLoadMore: () => void
  onOpenDetail: (item: ListInfoItem, index: number) => void
}
export type Status = 'loading' | 'refreshing' | 'end' | 'empty' | 'error' | 'idle'

export interface ListType {
  setList: (list: ListInfoItem[], showSource?: boolean) => void
  setStatus: (val: Status) => void
}

export default forwardRef<ListType, ListProps>(({ onRefresh, onLoadMore, onOpenDetail }, ref) => {
  const [currentList, setList] = useState<ListInfoItem[]>([])
  const [showSource, setShowSource] = useState(false)
  const [status, setStatus] = useState<Status>('idle')
  const { onLayout, width } = useLayout()
  const theme = useTheme()
  const inner = Math.max(0, width - 2 * inset)
  const columns = Math.max(1, Math.min(10, Math.round((inner + gap) / (cardWidth + gap))))
  const itemWidth = (inner - gap * (columns - 1)) / columns

  useImperativeHandle(ref, () => ({
    setList(list, showSource = false) {
      setList(list)
      setShowSource(showSource)
    },
    setStatus(val) {
      setStatus(val)
    },
  }))

  const handleLoadMore = () => {
    if (status != 'idle') return
    onLoadMore()
  }

  const renderItem: FlatListType['renderItem'] = ({ item, index }) => (
    <ListItem
      item={item}
      index={index}
      width={itemWidth}
      showSource={showSource}
      onPress={onOpenDetail}
    />
  )
  const getkey: FlatListType['keyExtractor'] = item => item.source + ':' + item.id
  const refreshControl = useMemo(() => (
    <RefreshControl
      colors={[theme['c-primary']]}
      // progressBackgroundColor={theme.primary}
      refreshing={status == 'refreshing'}
      onRefresh={onRefresh} />
  ), [status, onRefresh, theme])
  const footerComponent = useMemo(() => {
    let label: FooterLabel
    switch (status) {
      case 'refreshing': return null
      case 'loading':
        label = 'list_loading'
        break
      case 'empty':
        label = 'search_no_matches'
        break
      case 'end':
        label = 'list_end'
        break
      case 'error':
        label = 'list_error'
        break
      case 'idle':
        label = null
        break
    }
    return (
      <View style={{ width: '100%' }}>
        <Footer label={label} onLoadMore={onLoadMore} />
      </View>
    )
  }, [onLoadMore, status])


  return (
    <View style={styles.container} onLayout={onLayout}>
      {inner > 0 ? (
        <FlatList
          key={String(columns)}
          style={styles.list}
          contentContainerStyle={styles.content}
          columnWrapperStyle={columns > 1 ? styles.row : undefined}
          numColumns={columns}
          data={currentList}
          maxToRenderPerBatch={4}
          windowSize={8}
          removeClippedSubviews
          renderItem={renderItem}
          keyExtractor={getkey}
          onEndReachedThreshold={0.6}
          onEndReached={handleLoadMore}
          refreshControl={refreshControl}
          ListFooterComponent={footerComponent}
        />
      ) : null}
    </View>
  )
})

type FooterLabel = 'list_loading' | 'list_end' | 'search_no_matches' | 'list_error' | null
const Footer = ({ label, onLoadMore }: {
  label: FooterLabel
  onLoadMore: () => void
}) => {
  const theme = useTheme()
  const t = useI18n()
  const handlePress = () => {
    if (label != 'list_error') return
    onLoadMore()
  }
  return (
    label
      ? (
          <View>
            <Text onPress={handlePress} style={styles.footer} color={theme['c-font-label']}>{t(label)}</Text>
          </View>
        )
      : null
  )
}


const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  list: { flex: 1 },
  content: { paddingHorizontal: inset, paddingTop: 8, paddingBottom: 18 },
  row: { gap },
  footer: {
    textAlign: 'center',
    padding: 10,
  },
})
