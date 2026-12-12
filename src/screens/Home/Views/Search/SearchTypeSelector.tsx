// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useMemo, useState } from 'react'
import { StyleSheet, ScrollView, TouchableOpacity, View } from 'react-native'

import { headerControlMetrics } from '@/components/common/headerControl'
import searchState, { type SearchType } from '@/store/search/state'
import { useI18n } from '@/lang'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'

const SEARCH_TYPE_LIST = [
  'music',
  'songlist',
] as const

export default ({ selected }: { selected?: SearchType }) => {
  const t = useI18n()
  const theme = useTheme()
  const density = useInterfaceDensity()
  const [localType, setType] = useState(searchState.searchType)
  const type = selected ?? localType

  const list = useMemo(() => {
    return SEARCH_TYPE_LIST.map(type => ({ label: t(`search_type_${type}`), id: type }))
  }, [t])

  const handleTypeChange = (next: SearchType) => {
    if (next === type) return
    if (!selected) setType(next)
    global.app_event.searchTypeChanged(next)
  }

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="always" horizontal showsHorizontalScrollIndicator={false}>
      {
        list.map(t => (
          <TouchableOpacity accessibilityRole="tab" accessibilityState={{ selected: type === t.id }} style={styles.button} onPress={() => { handleTypeChange(t.id) }} key={t.id}>
            <Text size={density.fontSize} color={type === t.id ? theme['c-font'] : theme['c-font-label']} style={{ fontWeight: type === t.id ? '700' : '400' }}>{t.label}</Text>
            {type === t.id ? <View style={[styles.underline, { backgroundColor: theme['c-font'] }]} /> : null}
          </TouchableOpacity>
        ))
      }
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { height: '100%', flexGrow: 0, flexShrink: 1 },
  button: { minWidth: 48, minHeight: headerControlMetrics.touchHeight, position: 'relative', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, marginRight: 4 },
  underline: { position: 'absolute', bottom: 4, left: 6, right: 6, height: 2, borderRadius: 1 },
})
