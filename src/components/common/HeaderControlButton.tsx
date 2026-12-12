import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import type { ReactNode } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { headerControlMetrics, headerControlSurface } from './headerControl'

interface Props {
  label: string
  onPress: () => void
  selected?: boolean
  testID?: string
  icon?: ReactNode
}

export default ({ label, selected, onPress, testID, icon }: Props) => {
  const theme = useTheme()
  const density = useInterfaceDensity()
  return (
    <TouchableOpacity style={selected == null ? styles.button : { ...styles.button, paddingHorizontal: density.tabPadding }} testID={testID} accessibilityRole={selected == null ? 'button' : 'tab'}
      accessibilityState={selected == null ? undefined : { selected }} accessibilityLabel={label} onPress={onPress}>
      {selected !== false ? <View pointerEvents="none" style={[density.frame, headerControlSurface(theme, selected)]} /> : null}
      {icon ?? <Text size={density.fontSize} style={selected ? styles.selected : undefined} numberOfLines={1}>{label}</Text>}
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  button: { height: headerControlMetrics.touchHeight, minWidth: headerControlMetrics.touchHeight, maxWidth: 152, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  selected: { fontWeight: '700' },
})
