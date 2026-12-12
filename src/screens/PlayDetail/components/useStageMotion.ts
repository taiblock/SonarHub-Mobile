import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'
import { useSettingValue } from '@/store/setting/hook'

// Disable motion until the OS preference arrives; a failed lookup stays still.
export const useStageMotion = () => {
  const enabled = useSettingValue('playDetail.motion')
  const [reduced, setReduced] = useState(true)
  useEffect(() => {
    let current = true
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      current = false
      setReduced(value)
    })
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (current) setReduced(value)
    }).catch(() => {})
    return () => { current = false; sub.remove() }
  }, [])
  return enabled && !reduced
}
