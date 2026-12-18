// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo } from 'react'
import { StyleSheet, View, TouchableOpacity } from 'react-native'
import Section from '../components/Section'
import AppReleases from './AppReleases'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import Text from '@/components/common/Text'
import { showPactModal } from '@/core/common'
import SonarMark from '@/components/common/SonarMark'

export default memo(() => {
  const theme = useTheme()
  const t = useI18n()
  return (
    <Section title={t('setting_about')}>
      <View style={styles.row}>
        <SonarMark size={42} />
        <View style={styles.copy}>
          <Text size={15} style={styles.title}>{t('sonar_brand_name')} · {process.versions.app}</Text>
          <Text size={13}>{t('sonar_about_project')}</Text>
        </View>
      </View>
      <Text size={13}>{t('sonar_policy')}</Text>
      <View style={styles.links}>
        <TouchableOpacity accessibilityRole="button" style={styles.link} onPress={showPactModal}>
          <Text size={13} color={theme['c-primary-font']}>{t('sonar_terms')}</Text>
        </TouchableOpacity>
        <AppReleases />
      </View>
    </Section>
  )
})

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  copy: { flex: 1, gap: 3 },
  title: { fontWeight: '600' },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 22 },
  link: { minHeight: 44, justifyContent: 'center' },
})
