import Btn from './Btn'
import { useI18n } from '@/lang'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'


export default () => {
  const t = useI18n()
  const handleShowCommentScreen = () => {
    navigations.pushCommentScreen(commonState.componentIds.playDetail!)
  }

  return <Btn label={t('play_detail_tab_comments')} icon="comment" onPress={handleShowCommentScreen} />
}
