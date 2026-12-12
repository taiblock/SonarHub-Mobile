// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useEffect, useState } from 'react'
// import { View, StyleSheet } from 'react-native'
import { useHorizontalMode } from '@/utils/hooks'

import Vertical from './Vertical'
import Horizontal from './Horizontal'
import StageBackground from './components/StageBackground'
import StatusBar from '@/components/common/StatusBar'
import { setComponentId } from '@/core/common'
import { COMPONENT_IDS } from '@/config/constant'

export default ({ componentId }: { componentId: string }) => {
  const isHorizontalMode = useHorizontalMode()
  const [reading, setReading] = useState(false)
  useEffect(() => {
    if (isHorizontalMode) setReading(false)
  }, [isHorizontalMode])

  useEffect(() => {
    setComponentId(COMPONENT_IDS.playDetail, componentId)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <StageBackground reading={reading && !isHorizontalMode}>
      <StatusBar />
      {
        isHorizontalMode
          ? <Horizontal componentId={componentId} />
          : <Vertical componentId={componentId} onReadingChange={setReading} />
      }
    </StageBackground>
  )
}
