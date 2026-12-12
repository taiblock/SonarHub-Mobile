// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { ScrollView } from 'react-native'
import { useI18n } from '@/lang'
import About from '../settings/About'
import Section from '../components/Section'
import Theme from '../settings/Theme'
import Source from '../settings/Basic/Source'
import InterfaceDensity from '../settings/Basic/InterfaceDensity'
import AudioEffects from '../settings/Player/AudioEffects'
import PlayHighQuality from '../settings/Player/PlayHighQuality'
import PlaybackOptions from '../settings/Player/PlaybackOptions'
import Backup from '../settings/Backup'

export default () => {
  const t = useI18n()
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, paddingBottom: 24 }}>
    <Section title={t('setting_basic')}><InterfaceDensity /><Theme /><Source /></Section>
    <Section title={t('setting_player')}><PlayHighQuality /><AudioEffects /><PlaybackOptions /></Section>
    <Backup />
    <About />
  </ScrollView>
}
