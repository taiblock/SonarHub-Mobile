import { StyleSheet, TouchableOpacity } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { Icon } from './Icon'

interface Props {
  testID: string
  label: string
  icon: string
  primary?: boolean
  hint?: string
  value?: string
  disabled?: boolean
  onPress: () => void
}

// Fixed native dp targets: the global style scaler must not shrink these.
// Keep equal slots, a slightly larger primary glyph,
// and no button-specific circle or backdrop. The title and cover are siblings.
export default function CompactTransportButton({ testID, label, icon, primary, hint, value, disabled, onPress }: Props) {
  const theme = useTheme()
  return (
    <TouchableOpacity testID={testID} accessibilityRole="button" accessibilityLabel={label}
      accessibilityHint={hint} accessibilityValue={value === undefined ? undefined : { text: value }}
      accessibilityState={disabled ? { disabled: true } : undefined}
      disabled={disabled} activeOpacity={0.64} style={styles.target}
      onPress={event => {
        event?.stopPropagation()
        if (!disabled) onPress()
      }}>
      <Icon name={icon} rawSize={primary ? 23 : 21} color={disabled ? theme['c-font-label'] : theme['c-font']} />
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  target: { width: 48, height: 48, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
})
