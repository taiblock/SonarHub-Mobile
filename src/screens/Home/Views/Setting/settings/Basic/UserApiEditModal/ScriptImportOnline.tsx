// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Modal, NativeModules, ScrollView, StyleSheet, View } from 'react-native'
import Input from '@/components/common/Input'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { handleImportScript } from './action'
import { normalizeAddress } from './sourceCatalog'
import { SourceButton, useSourceColors } from './sourceUi'

const downloader = NativeModules.UserApiModule as {
  downloadSource: (url: string) => Promise<string>
  cancelSourceDownload: () => void
}

export interface ScriptImportOnlineType {
  show: () => void
}

export default forwardRef<ScriptImportOnlineType, {}>((props, ref) => {
  const t = useI18n()
  const colors = useSourceColors()
  const [visible, setVisible] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef<symbol | null>(null)
  const cancel = () => {
    if (request.current) downloader.cancelSourceDownload()
    request.current = null
  }
  useEffect(() => cancel, [])
  useImperativeHandle(ref, () => ({
    show() {
      cancel()
      setError('')
      setInput('')
      setBusy(false)
      setVisible(true)
    },
  }))
  const close = () => {
    cancel()
    setInput('')
    setVisible(false)
  }
  const submit = async() => {
    if (request.current) return
    const source = normalizeAddress(input)
    if (!source) {
      setError(t('user_api_btn_import_online_input_tip'))
      return
    }
    setBusy(true)
    setError('')
    const task = Symbol('manual import')
    request.current = task
    try {
      const script = await downloader.downloadSource(source)
      if (request.current !== task) return
      const imported = await handleImportScript(script, () => request.current === task)
      if (request.current === task && imported) {
        setInput('')
        setVisible(false)
      }
    } catch {
      if (request.current === task) setError('请使用无需跳转的 HTTPS 脚本直链，且文件不超过 9 MB。')
    } finally {
      if (request.current === task) {
        request.current = null
        setBusy(false)
      }
    }
  }

  return visible
    ? <Modal visible transparent onRequestClose={close} animationType="fade">
        <View style={styles.shade}>
          <ScrollView keyboardShouldPersistTaps="handled" style={[styles.dialog, { backgroundColor: colors.page }]} contentContainerStyle={styles.body}>
            <Text size={15} accessibilityRole="header" style={styles.title}>{t('user_api_btn_import_online')}</Text>
            <Text size={13} color={colors.secondary}>仅导入已获授权的 HTTPS 脚本直链，不保存链接，不自动启用。</Text>
            <Input size={13} autoFocus autoCorrect={false} keyboardType="url" accessibilityLabel="脚本网址" autoCapitalize="none" placeholder={t('user_api_btn_import_online_input_tip')}
              value={input} editable={!busy} onChangeText={text => { setInput(text); setError('') }} onSubmitEditing={submit}
              style={[styles.input, { backgroundColor: colors.input }]} />
            {error ? <Text size={13} accessibilityLiveRegion="polite" color={colors.danger}>{error}</Text> : null}
            <View style={styles.actions}>
              <SourceButton full label={t('cancel')} onPress={close} />
              <SourceButton full label={busy ? '导入中' : t('user_api_btn_import')} loading={busy} kind="primary" onPress={submit} />
            </View>
          </ScrollView>
        </View>
      </Modal>
    : null
})

const styles = StyleSheet.create({
  shade: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.46)' },
  dialog: { width: '90%', maxWidth: 420, flexGrow: 0, flexShrink: 1, borderRadius: 10 },
  body: { gap: 12, padding: 16 },
  title: { fontWeight: '700' },
  input: { height: 44, borderRadius: 6, paddingHorizontal: 10 },
  actions: { flexDirection: 'row', gap: 10 },
})
