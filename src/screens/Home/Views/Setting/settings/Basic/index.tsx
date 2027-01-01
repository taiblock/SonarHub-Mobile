// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo } from 'react'

import Theme from '../Theme'
import Section from '../../components/Section'
import Source from './Source'
import SourceName from './SourceName'
import Language from './Language'
import InterfaceDensity from './InterfaceDensity'
import ApplicationIconPicker from './ApplicationIconPicker'
import ShareType from './ShareType'
import IsStartupAutoPlay from './IsStartupAutoPlay'
import IsStartupPushPlayDetailScreen from './IsStartupPushPlayDetailScreen'
import IsAutoHidePlayBar from './IsAutoHidePlayBar'
import IsAllowProgressBarSeek from './IsAllowProgressBarSeek'
import IsUseSystemFileSelector from './IsUseSystemFileSelector'
import IsAlwaysKeepStatusbarHeight from './IsAlwaysKeepStatusbarHeight'
import { useI18n } from '@/lang/i18n'

export default memo(() => {
  const t = useI18n()


  return (
    <Section title={t('setting_basic')}>
      <ApplicationIconPicker />
      <IsStartupAutoPlay />
      <IsStartupPushPlayDetailScreen />
      <IsAutoHidePlayBar />
      <IsAllowProgressBarSeek />
      <IsUseSystemFileSelector />
      <IsAlwaysKeepStatusbarHeight />
      <Theme />
      <Language />
      <InterfaceDensity />
      <ShareType />
      <Source />
      <SourceName />
    </Section>
  )
})
