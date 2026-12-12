import { useMemo } from 'react'
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import Image from '@/components/common/Image'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { playDiscoveryTracks } from '@/core/discoveryPlayback'
import { DiscoveryRail, DiscoveryShelf, discoveryMetrics, discoveryRailStyle } from './DiscoveryShelf'

type Track = LX.Music.MusicInfoOnline

export const DiscoveryTracks = ({ title, tracks, note, shuffle }: {
  title: string
  tracks: Track[]
  note?: string
  shuffle?: () => void
}) => {
  const theme = useTheme()
  const columns = useMemo(() => Array.from({ length: Math.ceil(tracks.length / 2) }, (_, i) => tracks.slice(i * 2, i * 2 + 2)), [tracks])
  if (!tracks.length) return null
  return (
    <DiscoveryShelf title={title} action={(
      <View style={styles.heading}>
        {note ? <Text numberOfLines={1} style={styles.note} color={theme['c-font-label']} size={11}>{note}</Text> : null}
        {shuffle ? (
          <TouchableOpacity style={styles.action} accessibilityRole="button" accessibilityLabel={'换一批' + title} onPress={shuffle}>
            <MaterialCommunityIcons name="refresh" size={15} color={theme['c-font']} />
            <Text size={12}>换一批</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.action} accessibilityRole="button" accessibilityLabel={'播放全部' + title} onPress={() => { void playDiscoveryTracks(tracks, 0) }}>
            <MaterialCommunityIcons name="play-circle-outline" size={16} color={theme['c-font']} />
            <Text size={12}>播放全部</Text>
          </TouchableOpacity>
        )}
      </View>
    )}>
      <FlatList horizontal nestedScrollEnabled keyboardShouldPersistTaps="handled" testID={'sonar-tracks-' + title}
        data={columns} keyExtractor={column => column[0].id} showsHorizontalScrollIndicator={false}
        initialNumToRender={3} maxToRenderPerBatch={3} windowSize={4} contentContainerStyle={discoveryRailStyle}
        renderItem={({ item: column, index }) => (
          <View style={styles.column}>
            {column.map((track, row) => (
              <TouchableOpacity key={track.id} style={styles.song} onPress={() => { void playDiscoveryTracks(tracks, index * 2 + row) }}
                accessibilityRole="button" accessibilityLabel={'播放' + track.name + '，' + track.singer}>
                {track.meta?.picUrl ? <Image url={track.meta.picUrl} style={styles.cover} /> : (
                  <View style={[styles.cover, styles.glyph, { backgroundColor: theme['c-primary-input-background'] }]}>
                    <MaterialCommunityIcons name="music-note" size={21} color={theme['c-font-label']} />
                  </View>
                )}
                <View style={styles.info}>
                  <Text numberOfLines={1} size={14}>{track.name}</Text>
                  <Text numberOfLines={1} size={12} color={theme['c-font-label']}>{track.singer}</Text>
                </View>
                <MaterialCommunityIcons name="play" size={19} color={theme['c-font-label']} />
              </TouchableOpacity>
            ))}
          </View>
        )} />
    </DiscoveryShelf>
  )
}

export const HotArtists = ({ chart, artists, onSearch }: {
  chart: string
  artists: Array<{ name: string, appearances: number }>
  onSearch: (name: string) => void
}) => {
  const theme = useTheme()
  if (!artists.length || !chart) return null
  return (
    <DiscoveryShelf title="最热歌手" action={<Text numberOfLines={1} style={styles.note} color={theme['c-font-label']} size={11}>{'按' + chart + '上榜歌曲统计'}</Text>}>
      <DiscoveryRail testID="sonar-chart-artists">
        {artists.map(artist => (
          <TouchableOpacity style={[styles.artist, { backgroundColor: theme['c-primary-input-background'] }]} key={artist.name}
            accessibilityRole="button" accessibilityLabel={'搜索歌手：' + artist.name} onPress={() => { onSearch(artist.name) }}>
            <MaterialCommunityIcons name="microphone-outline" size={18} color={theme['c-font-label']} />
            <Text numberOfLines={1} style={styles.name} size={13}>{artist.name}</Text>
          </TouchableOpacity>
        ))}
      </DiscoveryRail>
    </DiscoveryShelf>
  )
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  note: { flexShrink: 1, maxWidth: 165 },
  action: { height: 44, marginVertical: -7, flexDirection: 'row', gap: 3, alignItems: 'center' },
  column: { width: discoveryMetrics.cardWidth * 2 + discoveryMetrics.gap, gap: 7 },
  song: { minHeight: 46, flexDirection: 'row', gap: 9, alignItems: 'center' },
  cover: { width: 44, height: 44, borderRadius: discoveryMetrics.radius },
  glyph: { alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, gap: 3 },
  artist: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 12, gap: 6, borderRadius: discoveryMetrics.radius, maxWidth: 180 },
  name: { flexShrink: 1 },
})
