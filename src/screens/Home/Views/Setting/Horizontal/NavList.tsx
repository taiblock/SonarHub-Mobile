import { memo, useRef, useState } from 'react'
import { View, TouchableOpacity, FlatList, type FlatListProps } from 'react-native'

import { Icon } from '@/components/common/Icon'
import { headerControlMetrics } from '@/components/common/headerControl'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import { SETTING_SCREENS, type SettingScreenIds } from '../Main'
import { useI18n } from '@/lang'

type FlatListType = FlatListProps<SettingScreenIds>
const ITEM_HEIGHT = headerControlMetrics.touchHeight

const ListItem = memo(({ id, activeId, onPress }: {
  onPress: (item: SettingScreenIds) => void
  activeId: string
  id: SettingScreenIds
}) => {
  const theme = useTheme()
  const density = useInterfaceDensity()
  const t = useI18n()
  const active = activeId === id
  const label = t(`setting_${id}`)
  return (
    <TouchableOpacity accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: active }}
      style={{ ...styles.item, paddingHorizontal: density.gap, borderRadius: density.radius,
        backgroundColor: active ? theme['c-primary-input-background'] : 'transparent' }} onPress={() => { onPress(id) }}>
      <View style={styles.indicator} importantForAccessibility="no-hide-descendants">
        {active ? <Icon name="chevron-right" size={12} color={theme['c-primary-font']} /> : null}
      </View>
      <Text numberOfLines={1} size={density.fontSize} style={active ? styles.activeLabel : styles.label}
        color={active ? theme['c-primary-font'] : theme['c-font']}>{label}</Text>
    </TouchableOpacity>
  )
}, (prevProps, nextProps) => (
  prevProps.id === nextProps.id && (prevProps.activeId === prevProps.id) === (nextProps.activeId === nextProps.id) && prevProps.onPress === nextProps.onPress
))

export default ({ onChangeId }: { onChangeId: (id: SettingScreenIds) => void }) => {
  const flatListRef = useRef<FlatList>(null)
  const [activeId, setActiveId] = useState(global.lx.settingActiveId)

  const handleChangeId = (id: SettingScreenIds) => {
    onChangeId(id)
    setActiveId(id)
    global.lx.settingActiveId = id
  }
  const renderItem: FlatListType['renderItem'] = ({ item }) => (
    <ListItem key={item} id={item} activeId={activeId} onPress={handleChangeId} />
  )
  const getItemLayout: FlatListType['getItemLayout'] = (_data, index) => ({ length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index })

  return (
    <FlatList ref={flatListRef} style={styles.container} data={SETTING_SCREENS} extraData={activeId}
      maxToRenderPerBatch={9} windowSize={9} removeClippedSubviews initialNumToRender={18}
      renderItem={renderItem} keyExtractor={item => item} getItemLayout={getItemLayout} />
  )
}

const styles = createStyle({
  container: { flexShrink: 1, flexGrow: 0 },
  item: { height: ITEM_HEIGHT, flexDirection: 'row', alignItems: 'center' },
  indicator: { width: 20, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, minWidth: 0 },
  activeLabel: { flex: 1, minWidth: 0, fontWeight: '600' },
})
