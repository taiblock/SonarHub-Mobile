import { useRef, useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'

export const matchesSetting = (raw: string, terms: readonly string[]): boolean => {
  const words = raw.normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean)
  const haystack = terms.join(' ').normalize('NFKC').toLowerCase()
  return words.every(word => haystack.includes(word))
}

export default ({ value, onChange }: { value: string, onChange: (value: string) => void }) => {
  const theme = useTheme()
  const t = useI18n()
  const ref = useRef<TextInput>(null)
  const [focused, setFocused] = useState(false)
  return <View style={[styles.field, {
    backgroundColor: theme['c-primary-input-background'],
    borderColor: focused ? theme['c-primary-font'] : theme['c-border-background'],
  }]}>
    <View accessible={false} importantForAccessibility="no"><Icon name="search-2" size={17} color={theme['c-font-label']} /></View>
    <TextInput ref={ref} testID="sonar-settings-filter" accessibilityLabel={t('sonar_settings_filter')}
      placeholder={t('sonar_settings_filter')} value={value} onChangeText={onChange}
      onFocus={() => { setFocused(true) }} onBlur={() => { setFocused(false) }} returnKeyType="search"
      autoCorrect={false} autoCapitalize="none" underlineColorAndroid="transparent"
      placeholderTextColor={theme['c-font-label']} style={[styles.input, { color: theme['c-font'] }]} />
    {value.length > 0 && <Pressable testID="sonar-settings-clear" accessibilityRole="button"
      accessibilityLabel={t('search_clear_input')} onPress={() => { onChange(''); ref.current?.focus() }}
      style={styles.clear}><Icon name="remove" size={14} color={theme['c-font-label']} /></Pressable>}
  </View>
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', minHeight: 44, alignItems: 'center', gap: 8, paddingLeft: 10,
    borderWidth: 1, borderRadius: 8, marginBottom: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 14, paddingVertical: 4, paddingHorizontal: 0 },
  clear: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
})
