// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { TouchableOpacity } from 'react-native'
import { Icon } from '@/components/common/Icon'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { scaleSizeW } from '@/utils/pixelRatio'

export const BTN_WIDTH = Math.max(44, scaleSizeW(38))
export const BTN_ICON_SIZE = 20

export default ({ icon, color, onPress, onLongPress, label }: {
  icon: string
  color?: string
  onPress: () => void
  onLongPress?: () => void
  label?: string
}) => {
  const theme = useTheme()
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} style={{ ...styles.cotrolBtn, width: BTN_WIDTH, height: BTN_WIDTH }} activeOpacity={0.5} onPress={onPress} onLongPress={onLongPress}>
      <Icon name={icon} color={color ?? theme['c-font-label']} size={BTN_ICON_SIZE} />
    </TouchableOpacity>
  )
}

const styles = createStyle({
  cotrolBtn: {
    justifyContent: 'center',
    alignItems: 'center',

    // backgroundColor: '#ccc',
    shadowOpacity: 1,
    textShadowRadius: 1,
  },
})
