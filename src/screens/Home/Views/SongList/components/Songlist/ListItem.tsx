// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo, useRef, useState } from 'react'
import { ActivityIndicator, View, StyleSheet, TouchableOpacity } from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { discoveryMetrics } from '@/screens/Home/components/DiscoveryShelf'
import { type ListInfoItem } from '@/store/songlist/state'
import Text from '@/components/common/Text'
import { tabularNumerals } from '@/components/common/headerControl'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { useTheme } from '@/store/theme/hook'
import Image from '@/components/common/Image'
import { listenLabel } from '@/core/discoveryMusic'
import { playDiscoveryPlaylist } from '@/core/discoveryPlayback'

export default memo(({ item, index, width, showSource, onPress, inRail }: {
  item: ListInfoItem
  index: number
  showSource?: boolean
  width: number
  inRail?: boolean
  onPress: (item: ListInfoItem, index: number) => void
}) => {
  const theme = useTheme()
  const [loading, setLoading] = useState(false)
  const pending = useRef(false)
  const count = listenLabel(item.play_count)
  const play = () => {
    if (pending.current) return
    pending.current = true
    setLoading(true)
    void playDiscoveryPlaylist(item).finally(() => {
      pending.current = false
      setLoading(false)
    })
  }
  return (
    <View style={{ width, marginBottom: inRail ? 0 : 14 }}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={item.name}
        accessibilityHint={count ? '播放量 ' + count + '，打开歌单' : '打开歌单'}
        onPress={() => { onPress(item, index) }}
      >
        <View style={[styles.cover, { backgroundColor: theme['c-button-background'] }]}>
          <Image url={item.img} nativeID={`${NAV_SHEAR_NATIVE_IDS.songlistDetail_pic}_from_${item.id}`} style={{ width, height: width, borderRadius: discoveryMetrics.radius }} />
          {count ? (
            <View style={styles.badge}>
              <MaterialCommunityIcons name="headphones" size={12} color="#fff" />
              <Text numberOfLines={1} size={10} color="#fff" style={styles.count}>{count}</Text>
            </View>
          ) : null}
          {showSource ? <Text style={styles.source} size={10} color="#fff">{item.source}</Text> : null}
        </View>
        <Text size={12} numberOfLines={2}>{item.name}</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={'播放歌单：' + item.name}
        accessibilityState={{ busy: loading }} disabled={loading}
        onPress={play} style={[styles.playTarget, { top: Math.max(0, width - 44) }]}>
        <View pointerEvents="none" style={styles.play}>
          {loading ? <ActivityIndicator size="small" color="#fff" /> : <MaterialCommunityIcons name="play" size={20} color="#fff" />}
        </View>
      </TouchableOpacity>
    </View>
  )
})

const styles = StyleSheet.create({
  cover: { borderRadius: discoveryMetrics.radius, marginBottom: 5, overflow: 'hidden' },
  badge: { position: 'absolute', right: 4, top: 4, flexDirection: 'row', gap: 3, maxWidth: '82%', alignItems: 'center', paddingHorizontal: 5, minHeight: 18, backgroundColor: 'rgba(8,12,18,0.61)', borderRadius: 9 },
  count: { ...tabularNumerals, fontWeight: '500', flexShrink: 1 },
  source: { position: 'absolute', left: 4, bottom: 6, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, backgroundColor: 'rgba(8,12,18,0.61)' },
  playTarget: { position: 'absolute', right: 0, width: 44, height: 44, paddingBottom: 6, paddingRight: 6, alignItems: 'flex-end', justifyContent: 'flex-end' },
  play: { width: 28, height: 28, borderRadius: 14, borderColor: 'rgba(255,255,255,0.82)', borderWidth: 1, backgroundColor: 'rgba(8,12,18,0.58)', alignItems: 'center', justifyContent: 'center' },
})
