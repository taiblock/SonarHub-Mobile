import { memo } from 'react'
import { FlatList } from 'react-native'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'
import { type ListInfoItem } from '@/store/songlist/state'
import ListItem from '../Views/SongList/components/Songlist/ListItem'
import { DiscoveryShelf, discoveryMetrics, discoveryRailStyle } from './DiscoveryShelf'

const open = (item: ListInfoItem) => {
  if (commonState.componentIds.home) navigations.pushSonglistDetailScreen(commonState.componentIds.home, item)
}
const render = ({ item, index }: { item: ListInfoItem, index: number }) => (
  <ListItem item={item} index={index} onPress={open} width={discoveryMetrics.cardWidth} inRail />
)
const key = (item: ListInfoItem) => item.source + ':' + item.id

export default memo(({ title, items, loadMore }: { title: string, items: ListInfoItem[], loadMore?: () => void }) => (
  <DiscoveryShelf title={title}>
    <FlatList horizontal nestedScrollEnabled keyboardShouldPersistTaps="handled"
      testID={'sonar-playlists-' + title}
      data={items} keyExtractor={key} renderItem={render} showsHorizontalScrollIndicator={false}
      initialNumToRender={5} maxToRenderPerBatch={5} windowSize={5} removeClippedSubviews
      onEndReached={loadMore} onEndReachedThreshold={0.4} contentContainerStyle={discoveryRailStyle} />
  </DiscoveryShelf>
))
