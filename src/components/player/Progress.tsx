// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { StyleSheet, View } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import type { SeekBarProps } from './useSeekBar'

type Props = SeekBarProps & { paddingTop?: number }

export default ({ progress, buffered, preview, paddingTop, touchProps }: Props) => {
  const theme = useTheme()
  return (
    <View style={[styles.container, { paddingTop }]}>
      <View style={styles.track}>
        <View style={[styles.fill, { backgroundColor: theme['c-primary-light-600-alpha-900'], width: `${buffered * 100}%` }]} />
        {preview != null ? <View style={[styles.fill, { backgroundColor: theme['c-primary-light-200-alpha-900'], width: `${progress * 100}%` }]} /> : null}
        <View style={[styles.fill, { backgroundColor: theme['c-primary-alpha-900'], width: `${(preview ?? progress) * 100}%` }]} />
      </View>
      <View style={StyleSheet.absoluteFill} {...touchProps} />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, zIndex: 1 },
  track: { flex: 1 },
  fill: { position: 'absolute', left: 0, height: '100%', borderRadius: 3 },
})
