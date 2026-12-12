// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo } from 'react'
import { View, TouchableOpacity } from 'react-native'
import { Icon } from '@/components/common/Icon'
import { pop } from '@/navigation'
import StatusBar from '@/components/common/StatusBar'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import { useStatusbarHeight } from '@/store/common/hook'

export default memo(({ componentId, musicInfo, onRefresh }: {
  componentId: string
  musicInfo: LX.Music.MusicInfo | null
  onRefresh: () => void
}) => {
  const t = useI18n()
  const theme = useTheme()
  const statusBarHeight = useStatusbarHeight()

  return (
    <View style={{ paddingTop: statusBarHeight }}>
      <StatusBar />
      <View style={styles.container}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('back')} testID="sonar-comment-back"
          onPress={() => { void pop(componentId) }} style={styles.button}>
          <Icon name="chevron-left" size={19} />
        </TouchableOpacity>
        <View style={styles.title}>
          <Text numberOfLines={1} size={15} style={styles.heading}>{t('play_detail_tab_comments')}</Text>
        </View>
        <TouchableOpacity accessibilityRole="button" testID="sonar-comment-refresh"
          accessibilityLabel={t('comment_refresh_action')} onPress={onRefresh} style={styles.button}>
          <Icon name="available_updates" size={19} color={theme['c-font-label']} />
        </TouchableOpacity>
      </View>
      {musicInfo ? <View style={[styles.track, { backgroundColor: theme['c-primary-input-background'] }]}>
        <View style={[styles.trackIcon, { borderColor: theme['c-border-background'] }]}>
          <Icon name="album" size={21} color={theme['c-font-label']} />
        </View>
        <View style={styles.trackLabel}>
          <Text numberOfLines={1} size={14} style={styles.heading}>{musicInfo.name}</Text>
          {musicInfo.singer ? <Text numberOfLines={1} size={12} color={theme['c-font-label']}>{musicInfo.singer}</Text> : null}
        </View>
      </View> : null}
    </View>
  )
})

const styles = createStyle({
  container: { flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingHorizontal: 4 },
  button: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  title: { flex: 1, alignItems: 'center', paddingVertical: 5, paddingHorizontal: 4 },
  heading: { fontWeight: '700' },
  track: { flexDirection: 'row', minHeight: 60, alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  trackIcon: { width: 38, height: 38, borderWidth: 1, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  trackLabel: { flex: 1, minWidth: 0, gap: 3 },
})
