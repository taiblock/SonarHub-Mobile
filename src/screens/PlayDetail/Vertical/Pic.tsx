// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Pressable, View } from 'react-native'
import { createStyle } from '@/utils/tools'
import { useSettingValue } from '@/store/setting/hook'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { useWindowSize } from '@/utils/hooks'
import { useNavigationComponentDidAppear } from '@/navigation'
import { HEADER_HEIGHT } from './components/Header'
import { useStatusbarHeight } from '@/store/common/hook'
import commonState from '@/store/common/state'
import Vinyl from './Vinyl'

interface Props {
  componentId: string
  onPress: () => void
  accessibilityLabel: string
  active: boolean
  animate: boolean
}

export default ({ componentId, onPress, accessibilityLabel, active, animate }: Props) => {
  const musicInfo = usePlayerMusicInfo()
  const motion = useSettingValue('playDetail.motion')
  const { width, height } = useWindowSize()
  const statusBarHeight = useStatusbarHeight()
  const [appeared, setAppeared] = useState(!!commonState.componentIds.playDetail)
  const [pic, setPic] = useState(musicInfo.pic)
  const [stage, setStage] = useState({ width: 0, height: 0 })
  const reveal = useRef(new Animated.Value(1)).current
  useEffect(() => {
    if (appeared) setPic(musicInfo.pic)
  }, [musicInfo.pic, appeared])
  useEffect(() => {
    let alive = true
    reveal.setValue(1)
    if (!motion) return
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!alive || reduced) return
      reveal.setValue(0)
      Animated.timing(reveal, { toValue: 1, duration: 260, useNativeDriver: true, isInteraction: false }).start()
    }).catch(() => {
      if (alive) reveal.setValue(1)
    })
    return () => { alive = false; reveal.stopAnimation() }
  }, [pic, reveal, motion])
  useNavigationComponentDidAppear(componentId, () => { setAppeared(true) })

  const budget = stage.height || (height - statusBarHeight - HEADER_HEIGHT) * 0.52
  const diameter = Math.max(0, Math.min((stage.width || width) * 0.84, (budget - 10) / 1.27, 375))
  return (
    <View style={styles.container} onLayout={({ nativeEvent: { layout } }) => {
      setStage({ width: Math.round(layout.width), height: Math.round(layout.height) })
    }}>
      <Pressable style={styles.tapStage} accessibilityRole="button" accessibilityLabel={accessibilityLabel} testID="sonar-play-cover-tap" onPress={onPress}>
        <Animated.View style={{ opacity: reveal }}>
          <Vinyl diameter={diameter} pic={pic} active={active} motion={animate} />
        </Animated.View>
      </Pressable>
    </View>
  )
}

const styles = createStyle({
  container: { flex: 1, overflow: 'hidden' },
  tapStage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
