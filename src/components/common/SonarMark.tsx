import { Image } from 'react-native'
import { useI18n } from '@/lang'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const mark = require('@/resources/images/sonar.png')

export default ({ size }: { size: number }) => {
  const t = useI18n()
  return <Image source={mark} accessibilityLabel={t('sonar_brand_name')} style={{ width: size, height: size }} />
}
