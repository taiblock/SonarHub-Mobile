import { View, StyleSheet, TouchableOpacity } from 'react-native'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import { headerControlSurface } from '@/components/common/headerControl'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { updateSetting } from '@/core/common'

const modes = [['compact', '紧凑'], ['standard', '标准'], ['relaxed', '宽松']] as const

export default () => {
  const density = useInterfaceDensity()
  const theme = useTheme()
  return (
    <View style={{ marginVertical: density.gap }}>
      <Text size={density.fontSize} style={styles.title}>界面字号与间距</Text>
      <View accessibilityRole="radiogroup" style={[styles.row, { gap: density.gap }]}>
        {modes.map(([mode, label]) => {
          const active = density.mode === mode
          return (
            <TouchableOpacity key={mode} testID={'sonar-density-' + mode}
              accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: active }}
              style={styles.button}
              onPress={() => { if (!active) updateSetting({ 'common.interfaceDensity': mode }) }}>
              <View pointerEvents="none" style={[density.frame, headerControlSurface(theme, active)]} />
              <Text size={density.fontSize} style={active ? styles.title : undefined}>{label}</Text>
            </TouchableOpacity>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  title: { fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  button: { minHeight: 44, minWidth: 54, flexGrow: 1, flexBasis: 54, alignItems: 'center', justifyContent: 'center' },
})
