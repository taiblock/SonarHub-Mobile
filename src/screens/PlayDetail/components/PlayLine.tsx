// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { View, TouchableOpacity, StyleSheet } from 'react-native'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { formatPlayTime2 } from '@/utils'
import { useI18n } from '@/lang'
import { Icon } from '@/components/common/Icon'

export default ({ time, onPlayLine }: { time: number, onPlayLine: (time: number) => void }) => {
  const theme = useTheme()
  const t = useI18n()
  const label = formatPlayTime2(time / 1000)
  return (
    <View pointerEvents="box-none" style={styles.guide}>
      <View pointerEvents="none" style={[styles.line, { backgroundColor: theme['c-primary-alpha-700'] }]} />
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('play') + ' ' + label} testID="sonar-lyric-seek"
        style={styles.target} onPress={() => { onPlayLine(time / 1000) }}>
        <View style={[styles.marker, { backgroundColor: theme['c-content-background'], borderColor: theme['c-border-background'] }]}>
          <Text size={12} color={theme['c-font']}>{label}</Text>
          <Icon name="play" color={theme['c-font']} size={14} />
        </View>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  guide: { position: 'absolute', left: 12, right: 8, top: '50%', height: 44, marginTop: -22, justifyContent: 'center' },
  line: { height: StyleSheet.hairlineWidth },
  target: { position: 'absolute', alignSelf: 'flex-end', height: 44, justifyContent: 'center' },
  marker: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 5, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14 },
})
