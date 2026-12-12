// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { View } from 'react-native'
import { useStatusbarHeight } from '@/store/common/hook'
import { useTheme } from '@/store/theme/hook'
import StatusBar from '@/components/common/StatusBar'

export default () => {
  const theme = useTheme()
  const top = useStatusbarHeight()
  return <>
    <StatusBar />
    <View style={{ height: top, backgroundColor: theme['c-content-background'] }} />
  </>
}
