// Modified by Sonar Hub for Android, 2026-12-16. Upstream attribution: NOTICE.
import { useMemo, useState, useEffect, useRef } from 'react'
import { View, ScrollView, Alert } from 'react-native'
import { Navigation } from 'react-native-navigation'

import Button from '@/components/common/Button'
import Text from '@/components/common/Text'
import { createStyle, openUrl } from '@/utils/tools'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { exitApp } from '@/utils/nativeModules/utils'
import { updateSetting } from '@/core/common'
import { initDeeplink } from '@/core/init/deeplink'
import ModalContent from './ModalContent'
import { UPSTREAM_TERMS } from './pactUpstream'

const PACT_SECONDS = 20

const Content = () => {
  const theme = useTheme()
  const t = useI18n()
  const isAgreePact = useSettingValue('common.isAgreePact')
  const [showUpstream, setShowUpstream] = useState(false)
  const openLicense = () => {
    void openUrl('https://www.apache.org/licenses/LICENSE-2.0.html').catch(() => {})
  }
  const linkStyle = { ...styles.text, color: theme['c-primary-font'], textDecorationLine: 'underline' } as const

  return (
    <View style={styles.main}>
      <Text style={styles.title} size={18} accessibilityRole="header">{t('sonar_pact_title')}</Text>
      <ScrollView key={showUpstream ? 'upstream' : 'summary'} style={styles.content} keyboardShouldPersistTaps="always">
        {showUpstream ? (
          <>
            <Button accessibilityRole="button" onPress={() => { setShowUpstream(false) }} style={styles.linkBtn}>
              <Text style={linkStyle}>{t('sonar_pact_upstream_back')}</Text>
            </Button>
            <Text style={styles.bold}>{t('sonar_pact_upstream_note')}</Text>
            <Text selectable style={styles.text}>{UPSTREAM_TERMS}</Text>
          </>
        ) : (
          <>
            {!isAgreePact ? <Text selectable style={styles.bold}>{t('sonar_pact_intro')}</Text> : null}
            <Text selectable style={styles.text}>{t('sonar_pact_free')}</Text>
            <Text selectable style={styles.bold}>{t('sonar_pact_sources_heading')}</Text>
            <Text selectable style={styles.text}>{t('sonar_pact_sources')}</Text>
            <Text selectable style={styles.bold}>{t('sonar_pact_rights_heading')}</Text>
            <Text selectable style={styles.text}>{t('sonar_pact_rights')}</Text>
            <Text selectable style={styles.bold}>{t('sonar_pact_limits_heading')}</Text>
            <Text selectable style={styles.text}>{t('sonar_pact_limits')}</Text>
            <Text selectable style={styles.bold}>{t('sonar_pact_open_source_heading')}</Text>
            <Text selectable style={styles.text}>{t('sonar_pact_open_source')}</Text>
            <Text accessibilityRole="link" style={linkStyle} onPress={openLicense}>Apache License 2.0</Text>
            <Button accessibilityRole="button" onPress={() => { setShowUpstream(true) }} style={styles.linkBtn}>
              <Text style={linkStyle}>{t('sonar_pact_upstream_open')}</Text>
            </Button>
          </>
        )}
      </ScrollView>
    </View>
  )
}

const Footer = ({ componentId }: { componentId: string }) => {
  const theme = useTheme()
  const t = useI18n()
  const isAgreePact = useSettingValue('common.isAgreePact')
  const [time, setTime] = useState(PACT_SECONDS)
  const pressed = useRef(false)

  const confirm = () => {
    if (pressed.current || (!isAgreePact && time > 0)) return
    pressed.current = true
    if (!isAgreePact) updateSetting({ 'common.isAgreePact': true })
    void Navigation.dismissOverlay(componentId)
    if (!isAgreePact) {
      setTimeout(() => {
        Alert.alert('', t('sonar_pact_after_accept'), [{
          text: t('ok'),
          onPress: () => { void initDeeplink() },
        }])
      }, 2000)
    }
  }

  const confirmBtn = useMemo(() => {
    if (isAgreePact) return { disabled: false, text: t('close') }
    return time > 0
      ? { disabled: true, text: t('sonar_pact_wait', { time }) }
      : { disabled: false, text: t('sonar_pact_accept') }
  }, [isAgreePact, time, t])

  useEffect(() => {
    if (isAgreePact || time === 0) return
    const step = setTimeout(() => { setTime(value => Math.max(0, value - 1)) }, 1000)
    return () => { clearTimeout(step) }
  }, [isAgreePact, time])

  return (
    <>
      {!isAgreePact ? <Text selectable style={styles.tip} size={13}>{t('sonar_pact_decision')}</Text> : null}
      <View style={styles.btns}>
        {!isAgreePact ? (
          <Button accessibilityRole="button" style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={exitApp}>
            <Text color={theme['c-button-font']}>{t('sonar_pact_refuse')}</Text>
          </Button>
        ) : null}
        <Button accessibilityRole="button" accessibilityState={{ disabled: confirmBtn.disabled }}
          disabled={confirmBtn.disabled} style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={confirm}>
          <Text color={theme['c-button-font']}>{confirmBtn.text}</Text>
        </Button>
      </View>
    </>
  )
}

const PactModal = ({ componentId }: { componentId: string }) => (
  <ModalContent>
    <Content />
    <Footer componentId={componentId} />
  </ModalContent>
)

const styles = createStyle({
  main: {
    // flexGrow: 0,
    flexShrink: 1,
    marginTop: 15,
    marginBottom: 10,
  },
  content: {
    flexGrow: 0,
    marginLeft: 5,
    marginRight: 5,
    paddingLeft: 10,
    paddingRight: 10,
  },
  title: {
    textAlign: 'center',
    marginBottom: 15,
  },
  linkBtn: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  text: {
    fontSize: 14,
    textAlignVertical: 'bottom',
    marginBottom: 5,
  },
  bold: {
    fontSize: 14,
    textAlignVertical: 'bottom',
    fontWeight: 'bold',
  },
  tip: {
    textAlignVertical: 'bottom',
    fontWeight: 'bold',
    paddingLeft: 15,
    paddingRight: 15,
    paddingBottom: 15,
  },
  btns: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingBottom: 15,
    paddingLeft: 15,
    // paddingRight: 15,
  },
  btn: {
    flex: 1,
    paddingTop: 10,
    paddingBottom: 10,
    paddingLeft: 10,
    paddingRight: 10,
    alignItems: 'center',
    borderRadius: 4,
    marginRight: 15,
  },
})

export default PactModal

