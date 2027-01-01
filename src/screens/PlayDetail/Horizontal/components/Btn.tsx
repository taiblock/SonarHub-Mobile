import { TouchableOpacity } from 'react-native'
import { Icon } from '@/components/common/Icon'
import { headerControlMetrics } from '@/components/common/headerControl'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'

export const BTN_WIDTH = headerControlMetrics.touchHeight
export const BTN_ICON_SIZE = 20

export default ({ icon, label, size, color, selected, onPress, onLongPress }: {
  icon: string
  label: string
  size?: number
  color?: string
  selected?: boolean
  onPress: () => void
  onLongPress?: () => void
}) => {
  const theme = useTheme()
  return (
    <TouchableOpacity style={styles.button}
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={selected == null ? undefined : { selected }}
      activeOpacity={0.5} onPress={onPress} onLongPress={onLongPress}>
      <Icon name={icon} color={color ?? theme['c-font-label']} size={size ?? BTN_ICON_SIZE} />
    </TouchableOpacity>
  )
}

const styles = createStyle({
  button: {
    width: BTN_WIDTH,
    height: BTN_WIDTH,
    justifyContent: 'center',
    alignItems: 'center',
  },
})
