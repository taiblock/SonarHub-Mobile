// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { navigations } from '@/navigation'
import { usePlayerMusicInfo } from '@/store/player/hook'
import commonState from '@/store/common/state'
import playerState from '@/store/player/state'
import { LIST_IDS, NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import Image from '@/components/common/Image'
import { useI18n } from '@/lang'
import { useCallback } from 'react'
import { setLoadErrorPicUrl, setMusicInfo } from '@/core/player/playInfo'

const styles = StyleSheet.create({
  target: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  disc: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#15151A',
    borderColor: '#39393E',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groove: { position: 'absolute', width: 32, height: 32, borderRadius: 16, borderWidth: 0.75, borderColor: '#46464D' },
  image: { width: 26, height: 26, borderRadius: 13 },
})

export default ({ isHome }: { isHome: boolean }) => {
  const musicInfo = usePlayerMusicInfo()
  const t = useI18n()
  const handlePress = () => {
    if (!musicInfo.id) return
    navigations.pushPlayDetailScreen(commonState.componentIds.home!)
  }

  const handleLongPress = () => {
    if (!isHome) return
    const listId = playerState.playMusicInfo.listId
    if (!listId || listId == LIST_IDS.DOWNLOAD) return
    global.app_event.jumpListPosition()
  }

  const handleError = useCallback((url: string | number) => {
    // An old request may finish after the next track has taken over.
    if (url !== playerState.musicInfo.pic) return
    setLoadErrorPicUrl(url)
    setMusicInfo({
      pic: null,
    })
  }, [])

  return (
    <TouchableOpacity style={styles.target} testID="sonar-mini-pic" disabled={!musicInfo.id} accessibilityRole="button" accessibilityLabel={musicInfo.name || t('play_detail_idle')}
      accessibilityState={{ disabled: !musicInfo.id }} onLongPress={handleLongPress} onPress={handlePress} activeOpacity={0.7} >
      <View style={styles.disc}>
        <View style={styles.groove} />
        <Image url={musicInfo.pic} nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_pic} style={styles.image} onError={handleError} />
      </View>
    </TouchableOpacity>
  )
}
