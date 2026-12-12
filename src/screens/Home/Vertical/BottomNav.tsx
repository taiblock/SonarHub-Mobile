import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import { Icon } from '@/components/common/Icon'
import { View, TouchableOpacity } from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import Text from '@/components/common/Text'
import { useNavActiveId } from '@/store/common/hook'
import { useTheme } from '@/store/theme/hook'
import { setNavActiveId } from '@/core/common'
import type { InitState } from '@/store/common/state'

const tabs: Array<{ id: InitState['navActiveId'], label: string, icon: string }> = [
  { id: 'nav_songlist', label: '歌单', icon: 'circle' },
  { id: 'nav_top', label: '排行榜', icon: 'chart' },
  { id: 'nav_love', label: '我的列表', icon: 'heart' },
  { id: 'nav_history', label: '收听历史', icon: 'history' },
  { id: 'nav_setting', label: '设置', icon: 'slider' },
]
const NavGlyph = ({ name, color }: { name: string, color: string }) => {
  if (name === 'slider') return <Icon name="slider" rawSize={22} color={color} />
  if (name === 'chart') {
    return <View style={{ width: 20, height: 20, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, paddingBottom: 1 }}>
      {[11, 18, 14].map(height => <View key={height} style={{ width: 4, height, borderRadius: 2, backgroundColor: color }} />)}
    </View>
  }
  if (name === 'history') {
    return <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialCommunityIcons name="history" size={24} color={color} />
      <View style={{ position: 'absolute', top: 4, left: 5 }}>
        <MaterialCommunityIcons name="clock" size={14} color={color} />
      </View>
    </View>
  }
  return <MaterialCommunityIcons name={name} size={21} color={color} />
}

export default () => {
  const density = useInterfaceDensity()
  const active = useNavActiveId()
  const theme = useTheme()
  return <View style={{ minHeight: 46 + density.gap - 6, flexDirection: 'row', backgroundColor: theme['c-content-background'], borderTopWidth: 0.5, borderTopColor: theme['c-border-background'] }}>
    {tabs.map(tab => <TouchableOpacity key={tab.id} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected: active === tab.id }} onPress={() => { setNavActiveId(tab.id) }} style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: density.tabGap }}>
      <NavGlyph name={tab.icon} color={active === tab.id ? theme['c-font'] : theme['c-font-label']} />
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} size={density.fontSize - 3} color={active === tab.id ? theme['c-font'] : theme['c-font-label']}>{tab.label}</Text>
    </TouchableOpacity>)}
  </View>
}
