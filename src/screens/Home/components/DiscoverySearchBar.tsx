import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import SearchField from '@/components/common/SearchField'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import { useI18n } from '@/lang'
import { headerControlMetrics } from '@/components/common/headerControl'
import { discoveryMetrics } from './DiscoveryShelf'

interface Props {
  action: ReactNode
  children?: ReactNode
  onPress?: () => void
}

export default ({ action, children, onPress }: Props) => {
  const density = useInterfaceDensity()
  const t = useI18n()
  return (
    <View style={{ ...styles.row, gap: density.gap }}>
      <View style={styles.field}>
        {onPress ? <SearchField testID="sonar-playlist-search" placeholder={t('search_music_artist_playlist')} onPress={onPress} /> : children}
      </View>
      {action}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: discoveryMetrics.inset, height: headerControlMetrics.touchHeight },
  field: { flex: 1, minWidth: 0 },
})
