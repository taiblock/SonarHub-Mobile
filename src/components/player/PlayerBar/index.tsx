// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo } from 'react'
import { View } from 'react-native'
import { useKeyboard } from '@/utils/hooks'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import Pic from './components/Pic'
import Title from './components/Title'
import ControlBtn from './components/ControlBtn'

export default memo(({ isHome = false }: { isHome?: boolean }) => {
  const { keyboardShown } = useKeyboard()
  const theme = useTheme()
  const autoHide = useSettingValue('common.autoHidePlayBar')
  if (autoHide && keyboardShown) return null

  return (
    <View testID="sonar-mini-bar" style={[styles.container, { backgroundColor: theme['c-content-background'], borderTopColor: theme['c-border-background'] }]}>
      <Pic isHome={isHome} />
      <View style={styles.center}><Title isHome={isHome} /></View>
      <ControlBtn />
    </View>
  )
})

const styles = createStyle({
  container: {
    width: '100%',
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderTopWidth: 0.5,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 5,
  },
  center: { flex: 1, minWidth: 0, paddingLeft: 6, paddingRight: 3 },
})
