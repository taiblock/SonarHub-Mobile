import { View, type ViewProps } from 'react-native'
import Button from './Button'
import Text from './Text'
import PlaybackModeButton from './PlaybackModeButton'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import { currentCollectionPlaybackMode, type CollectionPlayMode } from '@/core/collectionOrder'

interface Props {
  onPlay: (mode: CollectionPlayMode) => void
  disabled?: boolean
  style?: ViewProps['style']
}

// Play all remains one tap; cycling the separate mode button does not start playback.
export default function CollectionPlayControl({ onPlay, disabled, style }: Props) {
  const t = useI18n()
  return (
    <View style={[styles.row, style]}>
      <Button accessibilityRole="button" accessibilityLabel={t('play_all')}
        disabled={disabled} style={styles.play} onPress={() => { if (!disabled) onPlay(currentCollectionPlaybackMode()) }}>
        <Text numberOfLines={1} size={12}>{t('play_all')}</Text>
      </Button>
      <PlaybackModeButton disabled={disabled} />
    </View>
  )
}

const styles = createStyle({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexShrink: 1, gap: 2 },
  play: { minHeight: 44, minWidth: 44, paddingHorizontal: 6, flexShrink: 1, alignItems: 'center', justifyContent: 'center' },
})
