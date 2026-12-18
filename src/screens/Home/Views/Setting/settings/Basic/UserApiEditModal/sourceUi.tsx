import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { headerControlMetrics } from '@/components/common/headerControl'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'

export const useSourceColors = () => {
  const theme = useTheme()
  return {
    page: theme['c-content-background'],
    panel: theme.isDark ? '#252931' : '#F7F8FA',
    ink: theme['c-font'],
    line: theme['c-border-background'],
    input: theme['c-primary-input-background'],
    secondary: theme.isDark ? '#BBC0CB' : '#5B6270',
    accent: theme.isDark ? '#B1BCFF' : '#364BB5',
    tint: theme.isDark ? '#282F48' : '#EDF0FF',
    solid: theme.isDark ? '#4A58B6' : '#4256C9',
    danger: theme.isDark ? '#FFABAB' : '#AB3442',
  }
}

export const sourceStatus = ({ status, message }: LX.UserApi.UserApiStatus) => status ? '已启用' : message === 'initing' ? '初始化中' : '初始化失败'

export const SourceButton = ({ label, icon, onPress, kind = 'soft', disabled = false, loading = false, full, large, hint }: {
  label: string
  icon?: string
  onPress: () => void
  kind?: 'primary' | 'soft' | 'quiet' | 'danger'
  disabled?: boolean
  loading?: boolean
  full?: boolean
  large?: boolean
  hint?: string
}) => {
  const palette = useSourceColors()
  const color = kind === 'danger' ? palette.danger : kind === 'primary' ? '#FFFFFF' : palette.accent
  const backgroundColor = kind === 'primary' ? palette.solid : kind === 'soft' ? palette.tint : kind === 'danger' ? palette.panel : 'transparent'
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={hint ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading} onPress={onPress}
      style={({ pressed }) => [styles.button, full && styles.full, { opacity: pressed || (disabled && !loading) ? 0.58 : 1 }]}>
      <View style={[styles.surface, large && styles.large, { backgroundColor }]}>
        {loading ? <ActivityIndicator size="small" color={color} /> : icon ? <MaterialCommunityIcons name={icon} size={17} color={color} /> : null}
        <Text size={13} style={styles.caption} color={color}>{label}</Text>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: { minWidth: 56, minHeight: 48, justifyContent: 'center', flexShrink: 1 },
  full: { flex: 1 },
  large: { minHeight: 44 },
  surface: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: headerControlMetrics.radius, minHeight: headerControlMetrics.visualHeight, paddingHorizontal: 10, paddingVertical: 4 },
  caption: { fontWeight: '600', flexShrink: 1, textAlign: 'center' },
})
