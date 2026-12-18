import { memo, useEffect, useRef, useState } from 'react'
import { Alert, Linking, View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import Button from '../../components/Button'
import Text from '@/components/common/Text'
import Input from '@/components/common/Input'
import { useI18n } from '@/lang'
import { parseAuthorizedAudioLink } from '@/core/authorizedAudioLink'

type DownloadAttempt = { phase: 'confirming' | 'opening' }

export default memo(({ context }: { context?: { name: string, collection: boolean } } = {}) => {
  const t = useI18n()
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [busy, setBusy] = useState(false)
  const request = useRef<DownloadAttempt | null>(null)
  useEffect(() => () => { request.current = null }, [])

  const open = () => {
    if (request.current) return
    const link = parseAuthorizedAudioLink(value)
    if (!link) {
      setInvalid(true)
      return
    }
    const attempt: DownloadAttempt = { phase: 'confirming' }
    request.current = attempt
    setBusy(true)
    const finish = () => {
      if (request.current !== attempt) return
      request.current = null
      setBusy(false)
    }
    const dismiss = () => {
      if (attempt.phase === 'confirming') finish()
    }
    Alert.alert(t('authorized_download_title'), t('authorized_download_confirm', { host: link.host }), [
      { text: t('dialog_cancel'), style: 'cancel', onPress: dismiss },
      {
        text: t('authorized_download_open'),
        onPress: () => {
          if (request.current !== attempt || attempt.phase !== 'confirming') return
          attempt.phase = 'opening'
          void Promise.resolve().then(async() => Linking.openURL(link.url)).then(() => {
            if (request.current === attempt) setValue('')
          }).catch(() => {
            if (request.current === attempt) Alert.alert(t('authorized_download_title'), t('authorized_download_failed'))
          }).finally(finish)
        },
      },
    ], { cancelable: true, onDismiss: dismiss })
  }

  return (
    <SubTitle title={t('authorized_download_title')}>
      <Text>{t('authorized_download_help')}</Text>
      {context ? <>
        <Text>{context.name}</Text>
        <Text>{t(context.collection ? 'authorized_download_list_help' : 'authorized_download_track_help')}</Text>
      </> : null}
      <Input value={value} onChangeText={text => { setValue(text); setInvalid(false) }}
        autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={2048} editable={!busy}
        accessibilityLabel={t('authorized_download_title')} placeholder="https://example.org/song.mp3" />
      {invalid ? <Text>{t('authorized_download_invalid')}</Text> : null}
      <View style={{ flexDirection: 'row' }}>
        <Button onPress={open} disabled={busy || !value.trim()}>{t('authorized_download_open')}</Button>
      </View>
    </SubTitle>
  )
})
