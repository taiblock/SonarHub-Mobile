import { TouchableOpacity } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import { Icon } from './Icon'

interface Props {
  testID: string
  label: string
  icon: string
  hint?: string
  value?: string
  disabled?: boolean
  onPress: () => void
}

// One surface for the mini strip: full-sized touch targets, equal glyphs,
// and no button-specific circle or backdrop. The title and cover are siblings.
export default function CompactTransportButton({ testID, label, icon, hint, value, disabled, onPress }: Props) {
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
      <Icon name={icon} rawSize={18} color={disabled ? theme['c-font-label'] : theme['c-font']} />
    </TouchableOpacity>
  )
}

const styles = createStyle({
  target: { width: 44, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
})
