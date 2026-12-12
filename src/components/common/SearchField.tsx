import { forwardRef } from 'react'
import { StyleSheet, TextInput, TouchableOpacity, View, type TextInputProps } from 'react-native'
import { Icon } from '@/components/common/Icon'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import { headerControlMetrics } from '@/components/common/headerControl'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { setSpText } from '@/utils/pixelRatio'

type SearchFieldProps = {
  placeholder: string
  accessibilityLabel?: string
  testID?: string
} & (
  | { onPress: () => void }
  | ({ value: string, onChangeText: (text: string) => void } & Pick<TextInputProps, 'onFocus' | 'onBlur' | 'onTouchStart' | 'onSubmitEditing'>)
)

// The outline is visual only. The input remains tappable over the magnifier and the full 44 dp row.
export default forwardRef<TextInput, SearchFieldProps>((props, ref) => {
  const density = useInterfaceDensity()
  const theme = useTheme()
  const t = useI18n()
  const label = props.accessibilityLabel ?? props.placeholder
  const outline = (
    <View pointerEvents="none" style={[density.frame, styles.outline, { borderColor: theme.isDark ? '#62666D' : '#E5E8ED' }]}>
      <Icon accessible={false} name="search-2" rawSize={13} color={theme['c-700']} />
    </View>
  )
  if ('onPress' in props) {
    return (
      <TouchableOpacity style={styles.field} testID={props.testID} accessibilityRole="button" accessibilityLabel={label} onPress={props.onPress}>
        {outline}
        <Text size={density.fontSize} numberOfLines={1} style={styles.text} color={theme['c-650']}>{props.placeholder}</Text>
      </TouchableOpacity>
    )
  }
  return (
    <View style={styles.field}>
      {outline}
      <TextInput
        ref={ref}
        testID={props.testID}
        style={[styles.text, styles.input, { color: theme['c-font'], fontSize: setSpText(density.fontSize) }]}
        accessibilityLabel={label}
        placeholder={props.placeholder}
        placeholderTextColor={theme['c-650']}
        underlineColorAndroid="transparent"
        selectionColor={theme['c-primary-light-100-alpha-600']}
        returnKeyType={props.onSubmitEditing ? 'search' : 'done'}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect={false}
        value={props.value}
        onChangeText={props.onChangeText}
        onSubmitEditing={props.onSubmitEditing}
        onFocus={props.onFocus}
        onBlur={props.onBlur}
        onTouchStart={props.onTouchStart}
      />
      {props.value.length > 0 ? (
        <TouchableOpacity style={styles.clear} accessibilityRole="button" accessibilityLabel={t('search_clear_input')} onPress={() => { props.onChangeText('') }}>
          <Icon accessible={false} name="remove" rawSize={14} color={theme['c-700']} />
        </TouchableOpacity>
      ) : null}
    </View>
  )
})

export const SearchAction = ({ label, onPress }: { label: string, onPress: () => void }) => {
  const density = useInterfaceDensity()
  return (
    <TouchableOpacity style={styles.action} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <Text size={density.fontSize} numberOfLines={1} style={styles.caption}>{label}</Text>
    </TouchableOpacity>
  )
}

const touch = headerControlMetrics.touchHeight
const styles = StyleSheet.create({
  field: { height: touch, flexDirection: 'row', alignItems: 'center' },
  outline: { backgroundColor: 'transparent', borderWidth: 1, justifyContent: 'center', paddingLeft: 10 },
  text: { flex: 1, minWidth: 0, paddingLeft: 31, paddingRight: 8 },
  input: { height: touch, paddingVertical: 0, backgroundColor: 'transparent' },
  clear: { width: touch, height: touch, justifyContent: 'center', alignItems: 'center' },
  action: { minWidth: touch, height: touch, maxWidth: 116, paddingHorizontal: 4, justifyContent: 'center', alignItems: 'center' },
  caption: { fontWeight: '600' },
})
