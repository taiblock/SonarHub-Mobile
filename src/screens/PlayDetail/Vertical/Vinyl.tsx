import { memo, useEffect, useRef, useState } from 'react'
import { Animated, AppState, Easing, View } from 'react-native'
import { createStyle } from '@/utils/tools'
import Image from '@/components/common/Image'
import { useIsPlay } from '@/store/player/hook'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'

interface Props {
  diameter: number
  pic: LX.Player.MusicInfo['pic']
  active: boolean
  motion: boolean
}

const circle = (size: number) => ({ width: size, height: size, borderRadius: size / 2 })
const grooves = [0.971, 0.949, 0.924, 0.907, 0.872, 0.858, 0.843, 0.801, 0.783, 0.756, 0.719]

const Turntable = memo(({ diameter: d, pic, active, motion }: Props) => {
  const playing = useIsPlay()
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  const turn = useRef(new Animated.Value(0)).current
  const lift = useRef(new Animated.Value(0)).current
  const spin = active && motion && foreground && playing && !!pic

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { setForeground(state === 'active') })
    return () => { sub.remove() }
  }, [])

  useEffect(() => {
    // Do not enqueue per-frame JS callbacks or block the virtualized lyrics.
    if (!spin) return
    turn.setValue(0)
    const motor = Animated.loop(Animated.timing(turn, {
      toValue: 1, duration: 30000, easing: Easing.linear, isInteraction: false, useNativeDriver: true,
    }))
    motor.start()
    return () => { motor.stop() }
  }, [spin, turn])
  useEffect(() => {
    if (!motion) turn.setValue(0)
    const toValue = playing && pic ? 1 : 0
    if (!active || !motion || !foreground) {
      lift.setValue(toValue)
      return
    }
    const move = Animated.timing(lift, { toValue, duration: 360, useNativeDriver: true, isInteraction: false })
    move.start()
    return () => { move.stop() }
  }, [active, foreground, lift, motion, pic, playing, turn])

  const hub = d * 0.68
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] })
  const needle = lift.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '14deg'] })
  return (
    <View testID="sonar-turntable" pointerEvents="none" style={{ width: d, height: d * 1.27 }}>
      <View style={[styles.rim, circle(d), { marginTop: d * 0.25 }]}>
        <View style={[styles.vinyl, circle(d * 0.94)]}>
          {grooves.map((f, index) => (
            <View key={f} style={[styles.groove, circle(d * f * 0.94), { opacity: index % 3 === 0 ? 0.14 : 0.064 }]} />
          ))}
          <View style={[styles.glint, circle(d * 0.887), { borderWidth: d * 0.094 }]} />
          <Animated.View style={[styles.print, circle(hub), { transform: [{ rotate }] }]}>
            <Image url={pic} nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_pic} style={circle(hub)} />
          </Animated.View>
        </View>
      </View>
      {/* The arm rotates about the centre of this square, not the cartridge. */}
      <Animated.View style={[styles.arm, { top: d * -0.455, width: d, height: d, transform: [{ rotate: needle }] }]}>
        <View style={[styles.stem, { left: d * 0.447, top: d * 0.595, width: d * 0.278, height: d * 0.019 }]} />
        <View style={[styles.elbow, { left: d * 0.658, top: d * 0.741, width: d * 0.225, height: d * 0.018 }]} />
        <View style={[styles.head, { left: d * 0.83, top: d * 0.767, width: d * 0.112, height: d * 0.047 }]} />
        <View style={[styles.pivot, circle(d * 0.058), { left: d * 0.471, top: d * 0.471 }]}>
          <View style={[styles.pin, circle(d * 0.024)]} />
        </View>
      </Animated.View>
    </View>
  )
})
export default Turntable

const styles = createStyle({
  rim: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(165,147,130,0.20)', borderWidth: 1, borderColor: 'rgba(239,222,199,0.17)' },
  vinyl: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#121215', borderColor: '#08080B', borderWidth: 1, overflow: 'hidden' },
  groove: { position: 'absolute', borderWidth: 0.75, borderColor: '#EFEBE6' },
  glint: { position: 'absolute', borderColor: 'transparent', borderTopColor: 'rgba(255,255,255,0.054)', borderBottomColor: 'rgba(255,255,255,0.036)', transform: [{ rotate: '-42deg' }] },
  print: { overflow: 'hidden', backgroundColor: '#24262B' },
  arm: { position: 'absolute', left: 0 },
  stem: { position: 'absolute', borderRadius: 9, backgroundColor: '#F0EBE4', transform: [{ rotate: '51deg' }] },
  elbow: { position: 'absolute', borderRadius: 9, backgroundColor: '#E4DFDA', transform: [{ rotate: '22deg' }] },
  head: { position: 'absolute', borderRadius: 2, backgroundColor: '#FAF8F2', borderColor: '#BEBAB4', borderWidth: 1, transform: [{ rotate: '22deg' }] },
  pivot: { position: 'absolute', backgroundColor: '#F5F2ED', borderWidth: 1, borderColor: '#BDBAB5', alignItems: 'center', justifyContent: 'center' },
  pin: { backgroundColor: '#ACA9A4' },
})
