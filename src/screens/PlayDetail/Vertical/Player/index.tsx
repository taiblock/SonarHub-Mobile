// Modified by Sonar Hub for Android. Upstream attribution: NOTICE.
import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import MoreBtn from './components/MoreBtn'
import PlayInfo from './components/PlayInfo'
import ControlBtn from './components/ControlBtn'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { useTheme } from '@/store/theme/hook'

export default memo(() => {
  const theme = useTheme()
  return (
    <View style={styles.container} nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_player}>
      <View testID="sonar-full-transport-panel" style={[styles.panel, {
        backgroundColor: theme['c-content-background'], borderColor: theme['c-border-background'],
      }]}>
        <PlayInfo />
        <ControlBtn />
      </View>
      <MoreBtn />
    </View>
  )
})

const styles = StyleSheet.create({
  container: { width: '100%', paddingHorizontal: 12, paddingBottom: 9, paddingTop: 2 },
  panel: { paddingHorizontal: 10, paddingTop: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10 },
})
