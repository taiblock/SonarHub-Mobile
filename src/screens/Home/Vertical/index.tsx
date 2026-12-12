// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import Content from './Content'
import PlayerBar from '@/components/player/PlayerBar'
import BottomNav from './BottomNav'
import { usePlayMusicInfo } from '@/store/player/hook'
import { useNavActiveId } from '@/store/common/hook'

export default () => {
  const active = useNavActiveId()
  const { musicInfo } = usePlayMusicInfo()
  return (
    <>
      <Content />
      {active !== 'nav_search' || musicInfo ? <PlayerBar isHome /> : null}
      {active !== 'nav_search' ? <BottomNav /> : null}
    </>
  )
}
