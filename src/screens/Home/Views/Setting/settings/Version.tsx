// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo } from 'react'
import AppReleases from './AppReleases'
import Section from '../components/Section'
import { useI18n } from '@/lang'
import Text from '@/components/common/Text'

export default memo(() => {
  const t = useI18n()
  return (
    <Section title={t('setting_version')}>
      <Text selectable size={15}>Sonar Hub · {process.versions.app}</Text>
      <Text selectable size={13}>dev.sonar.hub.mobile</Text>
      <Text size={13} style={{ marginTop: 10 }}>{t('sonar_update_policy')}</Text>
      <AppReleases />
    </Section>
  )
})
