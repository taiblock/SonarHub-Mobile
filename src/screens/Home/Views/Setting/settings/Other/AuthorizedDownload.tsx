import { memo, useState } from 'react'
import { Alert, Linking, View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import Button from '../../components/Button'
import Text from '@/components/common/Text'
import Input from '@/components/common/Input'
import { useI18n } from '@/lang'
import { parseAuthorizedAudioLink } from '@/core/authorizedAudioLink'

export default memo(() => {
  const t = useI18n()
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)

  const open = () => {
    const link = parseAuthorizedAudioLink(value)
    if (!link) {
      setInvalid(true)
      return
    }
    Alert.alert(t('authorized_download_title'), t('authorized_download_confirm', { host: link.host }), [
      { text: t('dialog_cancel'), style: 'cancel' },
      {
        text: t('authorized_download_open'),
        onPress: () => {
          void Linking.openURL(link.url).then(() => setValue('')).catch(() => {
            Alert.alert(t('authorized_download_title'), t('authorized_download_failed'))
          })
        },
      },
    ], { cancelable: true })
  }

  return (
    <SubTitle title={t('authorized_download_title')}>
      <Text>{t('authorized_download_help')}</Text>
      <Input value={value} onChangeText={text => { setValue(text); setInvalid(false) }}
        autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={2048}
        accessibilityLabel={t('authorized_download_title')} placeholder="https://example.org/song.mp3" />
      {invalid ? <Text>{t('authorized_download_invalid')}</Text> : null}
      <View style={{ flexDirection: 'row' }}>
        <Button onPress={open} disabled={!value.trim()}>{t('authorized_download_open')}</Button>
      </View>
    </SubTitle>
  )
})
