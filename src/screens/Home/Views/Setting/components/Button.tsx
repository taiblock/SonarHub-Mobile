import { memo } from 'react'
import Button, { type BtnProps } from '@/components/common/Button'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'

export default memo(({ disabled, children, style, ...props }: BtnProps) => {
  const theme = useTheme()
  const d = useInterfaceDensity()
  return <Button accessibilityRole="button" {...props} disabled={disabled}
    accessibilityState={{ ...props.accessibilityState, disabled: !!disabled }}
    style={[{ minHeight: d.touchHeight, minWidth: d.touchHeight, maxWidth: '100%', paddingHorizontal: d.pageInset,
      paddingVertical: d.gap, marginRight: d.gap, alignItems: 'center', justifyContent: 'center',
      borderRadius: d.radius, backgroundColor: theme['c-button-background'] }, style]}>
    <Text size={d.fontSize} color={theme['c-button-font']}>{children}</Text>
  </Button>
})
