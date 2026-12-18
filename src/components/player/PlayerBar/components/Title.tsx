// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { TouchableOpacity } from 'react-native'
import { navigations } from '@/navigation'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { useTheme } from '@/store/theme/hook'
import commonState from '@/store/common/state'
import playerState from '@/store/player/state'
import Text from '@/components/common/Text'
import { LIST_IDS } from '@/config/constant'
import { createStyle } from '@/utils/tools'
import { useI18n } from '@/lang'

export default ({ isHome }: { isHome: boolean }) => {
  const { id, name, singer } = usePlayerMusicInfo()
  const theme = useTheme()
  const t = useI18n()
  const title = id && name ? name : t('play_detail_idle')

  const handlePress = () => {
    if (id) navigations.pushPlayDetailScreen(commonState.componentIds.home!)
  }
  const handleLongPress = () => {
    const listId = playerState.playMusicInfo.listId
    if (isHome && listId && listId !== LIST_IDS.DOWNLOAD) global.app_event.jumpListPosition()
  }

  return (
    <TouchableOpacity testID="sonar-mini-title" accessibilityRole="button" disabled={!id}
      accessibilityLabel={id && singer ? title + ' · ' + singer : title}
      style={styles.container} onLongPress={handleLongPress} onPress={handlePress} activeOpacity={0.7}>
      <Text numberOfLines={1} ellipsizeMode="tail" size={14} style={styles.title} color={id ? theme['c-font'] : theme['c-font-label']}>
        {title}
        {id && singer ? <Text size={12} style={styles.singer} color={theme['c-font-label']}>{'  ·  ' + singer}</Text> : null}
      </Text>
    </TouchableOpacity>
  )
}

const styles = createStyle({
  container: { minHeight: 44, justifyContent: 'center' },
  title: { fontWeight: '600' },
  singer: { fontWeight: '400' },
})
