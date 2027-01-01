// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import ScriptImportExport, { type ScriptImportExportType } from './ScriptImportExport'
import ScriptImportOnline, { type ScriptImportOnlineType } from './ScriptImportOnline'
import { useUserApiList } from '@/store/userApi'
import { SourceButton, useSourceColors } from './sourceUi'

export default () => {
  const t = useI18n()
  const colors = useSourceColors()
  const local = useRef<ScriptImportExportType>(null)
  const online = useRef<ScriptImportOnlineType>(null)
  const limit = useUserApiList().length >= 20

  return (
    <View style={[styles.footer, { borderColor: colors.line }]}>
      <Text size={12} color={colors.secondary} style={styles.hint}>
        {limit ? '已达 20 个音源上限，请先移除不需要的音源。' : '脚本会运行代码，请仅导入你信任的音源。'}
      </Text>
      <SourceButton large icon="format-list-bulleted" label="在线收集" kind="primary" disabled={limit} onPress={() => online.current?.show('repo')} />
      <View style={styles.actions}>
        <SourceButton full icon="folder-music-outline" label={t('user_api_btn_import_local')} disabled={limit} onPress={() => local.current?.import()} />
        <SourceButton full icon="link-variant" label="脚本直链" disabled={limit} kind="soft" onPress={() => online.current?.show()} />
      </View>
      <ScriptImportExport ref={local} />
      <ScriptImportOnline ref={online} />
    </View>
  )
}

const styles = StyleSheet.create({
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingTop: 8, gap: 3 },
  hint: { textAlign: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
})
