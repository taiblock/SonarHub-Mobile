import { Image } from 'react-native'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { getApplicationIconArtwork } from '@/config/applicationIconArtwork'

export default ({ size }: { size: number }) => {
  const t = useI18n()
  const choice = useSettingValue('common.applicationIcon')
  return <Image testID="sonar-app-mark" source={getApplicationIconArtwork(choice)} accessibilityLabel={t('sonar_brand_name')} style={{ width: size, height: size }} />
}
