// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import Btn from './Btn'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'


export default () => {
  const handleShowCommentScreen = () => {
    navigations.pushCommentScreen(commonState.componentIds.playDetail!)
  }

  return <Btn icon="comment" label="评论" onPress={handleShowCommentScreen} />
}
