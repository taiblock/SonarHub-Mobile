// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { StyleSheet, View } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { Icon } from '@/components/common/Icon'
import type { SeekBarProps } from './useSeekBar'

export default ({ progress, buffered, preview, touchProps }: SeekBarProps) => {
  const theme = useTheme()
  const position = preview ?? progress
  return (
    <View style={styles.container}>
      <View style={[styles.track, { backgroundColor: theme.isDark ? 'rgba(255,255,255,0.20)' : 'rgba(21,25,30,0.16)' }]}>
        <View style={[styles.fill, { backgroundColor: theme.isDark ? 'rgba(255,255,255,0.19)' : 'rgba(21,25,30,0.13)', width: `${buffered * 100}%` }]} />
        {preview != null ? <View style={[styles.fill, { backgroundColor: theme['c-primary-light-100-alpha-700'], width: `${progress * 100}%` }]} /> : null}
        <View style={[styles.fill, { backgroundColor: theme['c-font'], width: `${position * 100}%` }]}>
          <Icon name="full_stop" color={theme['c-font']} rawSize={20} style={styles.dot} />
        </View>
      </View>
      <View style={StyleSheet.absoluteFill} testID="sonar-seek-bar" {...touchProps} />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { width: '100%', height: 44, justifyContent: 'center' },
  track: { height: 2, borderRadius: 2 },
  fill: { position: 'absolute', left: 0, height: '100%', borderRadius: 4 },
  dot: { width: 20, position: 'absolute', right: -10, top: -9 },
})
