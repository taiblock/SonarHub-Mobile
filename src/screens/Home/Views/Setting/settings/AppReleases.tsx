import { TouchableOpacity } from 'react-native'
import { useI18n } from '@/lang'
import { openUrl, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'

export const ANDROID_RELEASES_URL = 'https://github.com/taiblock/SonarHub-Mobile/releases'

// Opening the page is opt-in. No background version checks, updater, or APK installation.
export default () => {
  const t = useI18n()
  const theme = useTheme()
  return (
    <TouchableOpacity accessibilityRole="link" accessibilityLabel={t('sonar_releases')} accessibilityHint={ANDROID_RELEASES_URL}
      style={{ minHeight: 44, flexShrink: 1, justifyContent: 'center' }}
      onPress={() => { void openUrl(ANDROID_RELEASES_URL).catch(() => { toast(t('sonar_release_failed'), 'long') }) }}>
      <Text size={13} color={theme['c-primary-font']}>{t('sonar_releases')} ↗</Text>
    </TouchableOpacity>
  )
}
