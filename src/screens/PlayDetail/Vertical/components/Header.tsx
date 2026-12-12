// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo, useRef } from 'react'

import { View, StyleSheet } from 'react-native'

import { pop } from '@/navigation'
import StatusBar from '@/components/common/StatusBar'
import { useTheme } from '@/store/theme/hook'
import { usePlayerMusicInfo } from '@/store/player/hook'
import Text from '@/components/common/Text'
import Image from '@/components/common/Image'
import { scaleSizeH } from '@/utils/pixelRatio'
import { HEADER_HEIGHT as _HEADER_HEIGHT, NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import commonState from '@/store/common/state'
import SettingPopup, { type SettingPopupType } from '../../components/SettingPopup'
import { useStatusbarHeight } from '@/store/common/hook'
import Btn from './Btn'
import { useI18n } from '@/lang'

export const HEADER_HEIGHT = Math.max(44, Math.min(50, scaleSizeH(_HEADER_HEIGHT)))


const Title = ({ comments }: { comments: boolean }) => {
  const theme = useTheme()
  const musicInfo = usePlayerMusicInfo()
  const t = useI18n()


  if (comments && musicInfo.id) {
    return (
      <View style={styles.track} testID="sonar-comments-track">
        <View style={styles.disc}><Image url={musicInfo.pic} style={styles.art} /></View>
        <Text numberOfLines={1} style={styles.trackTitle} size={14}>
          {musicInfo.name}
          {musicInfo.singer ? <Text size={12} color={theme['c-font-label']}>{'  ·  ' + musicInfo.singer}</Text> : null}
        </Text>
      </View>
    )
  }
  return (
    <View style={styles.titleContent}>
      <Text numberOfLines={1} style={styles.title} size={15}>{musicInfo.name || t('play_detail_idle')}</Text>
      {musicInfo.singer ? <Text numberOfLines={1} style={styles.singer} size={11} color={theme['c-font-label']}>{musicInfo.singer}</Text> : null}
    </View>
  )
}

export default memo(({ comments = false }: { comments?: boolean }) => {
  const t = useI18n()
  const popupRef = useRef<SettingPopupType>(null)
  const statusBarHeight = useStatusbarHeight()

  const back = () => {
    void pop(commonState.componentIds.playDetail!)
  }
  const showSetting = () => {
    popupRef.current?.show()
  }

  return (
    <View style={{ height: HEADER_HEIGHT + statusBarHeight, paddingTop: statusBarHeight }} nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_header}>
      <StatusBar />
      <View style={styles.container}>
        <Btn label={t('back')} icon="chevron-left" onPress={back} />
        <Title comments={comments} />
        <Btn label={t('play_detail_setting_title')} icon="slider" onPress={showSetting} />
      </View>
      <SettingPopup ref={popupRef} direction="vertical" />
    </View>
  )
})


const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    // justifyContent: 'center',
    height: '100%',
  },
  track: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  disc: { width: 33, height: 33, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#16161B' },
  art: { width: 23, height: 23, borderRadius: 12 },
  trackTitle: { flexShrink: 1, fontWeight: '600' },
  titleContent: {
    flex: 1,
    paddingHorizontal: 5,
    // alignItems: 'center',
    justifyContent: 'center',
  },
  title: { textAlign: 'center', fontWeight: '700' },
  singer: { textAlign: 'center', marginTop: 1 },
})
