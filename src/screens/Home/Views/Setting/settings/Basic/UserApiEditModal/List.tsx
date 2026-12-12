// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { headerControlMetrics } from '@/components/common/headerControl'
import Text from '@/components/common/Text'
import SearchField from '@/components/common/SearchField'
import { confirmDialog } from '@/utils/tools'
import { useI18n } from '@/lang'
import { useStatus, useUserApiList } from '@/store/userApi'
import { useSettingValue } from '@/store/setting/hook'
import { removeUserApi, setUserApiAllowShowUpdateAlert } from '@/core/userApi'
import settingState from '@/store/setting/state'
import { setApiSource } from '@/core/apiSource'
import { SourceButton, sourceStatus, useSourceColors } from './sourceUi'

export default () => {
  const installed = useUserApiList()
  const current = useSettingValue('common.apiSource')
  const status = useStatus()
  const colors = useSourceColors()
  const t = useI18n()
  const [details, setDetails] = useState('')
  const [filter, setFilter] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const pending = useRef(false)
  const query = filter.trim().toLowerCase()
  const matches = installed.filter(api => (api.name + ' ' + api.author).toLowerCase().includes(query))
  const mutate = async(item: LX.UserApi.UserApiInfo, enabled?: boolean) => {
    if (pending.current) return
    pending.current = true
    setError('')
    setBusy(item.id)
    try {
      if (enabled != null) {
        await setUserApiAllowShowUpdateAlert(item.id, enabled)
      } else if (await confirmDialog({
        message: t('user_api_remove_tip', { name: item.name }) + (current === item.id ? '\n当前音源将停用，其他脚本不会自动启用。' : ''),
        confirmButtonText: t('list_remove'),
        bgClose: false,
      })) {
        await removeUserApi([item.id])
        if (settingState.setting['common.apiSource'] === item.id) setApiSource('')
        setDetails('')
        setFilter('')
      }
    } catch {
      setError(enabled == null ? '移除失败，已保留当前选择。请重试。' : '更新提醒未能保存，请重试。')
    } finally {
      pending.current = false
      setBusy('')
    }
  }

  return (
    <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
      {installed.length
        ? <>
            {installed.length > 5 || filter
              ? <SearchField accessibilityLabel="筛选音源" placeholder="搜索音源或作者" value={filter} onChangeText={setFilter} />
              : null}
            {query && !matches.length ? <Text size={13} style={styles.hint} color={colors.secondary}>没有匹配的音源，换个关键词试试</Text> : null}
            {matches.map(item => {
              const active = current === item.id
              const failed = active && !status.status && status.message !== 'initing'
              const expanded = details === item.id
              const label = active ? sourceStatus(status) : '启用'
              const metadata = [/^\d/.test(item.version) ? 'v' + item.version : item.version, item.author].filter(Boolean).join('  ·  ')
              return (
                <View key={item.id} style={[styles.item, { backgroundColor: active ? colors.tint : colors.page, borderColor: active ? colors.accent : colors.line }]}>
                  <View style={styles.row}>
                    <Pressable accessibilityRole="radio" accessibilityLabel={item.name + '，' + (failed ? '初始化失败，点按重试' : label)}
                      accessibilityState={{ checked: active, disabled: !!busy || (active && !failed) }}
                      disabled={!!busy || (active && !failed)} onPress={() => { setError(''); setApiSource(item.id) }}
                      style={({ pressed }) => [styles.choice, { opacity: pressed ? 0.6 : 1 }]}>
                      <View style={styles.name}>
                        <Text size={14} style={styles.title} numberOfLines={2}>{item.name}</Text>
                        {metadata ? <Text size={12} color={colors.secondary} numberOfLines={1}>{metadata}</Text> : null}
                      </View>
                      {active && status.message === 'initing' && !status.status ? <ActivityIndicator size="small" color={colors.accent} /> : null}
                      <Text size={12} color={failed ? colors.danger : colors.accent} style={styles.title}>{failed ? '失败，重试' : label}</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={item.name + ' 详情'} accessibilityState={{ expanded }}
                      style={styles.expand} onPress={() => { setDetails(expanded ? '' : item.id); setError('') }}>
                      <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.secondary} />
                    </Pressable>
                  </View>
                  {expanded
                    ? <View style={[styles.details, { borderColor: colors.line }]}>
                        {item.description ? <Text size={13} color={colors.secondary}>{item.description}</Text> : null}
                        <View style={styles.controls}>
                          <View style={styles.update}>
                            <Text size={13}>更新提醒</Text>
                            <Switch accessibilityLabel={item.name + ' 更新提醒'} disabled={!!busy} value={item.allowShowUpdateAlert}
                              onValueChange={value => { void mutate(item, value) }} />
                          </View>
                          <SourceButton label="移除" kind="danger" icon="delete-outline" hint={'移除 ' + item.name} disabled={!!busy} loading={busy === item.id}
                            onPress={() => { void mutate(item) }} />
                        </View>
                        {error ? <Text accessibilityLiveRegion="polite" size={13} color={colors.danger}>{error}</Text> : null}
                      </View>
                    : null}
                </View>
              )
            })}
          </>
        : <View style={styles.empty}>
            <MaterialCommunityIcons name="waveform" size={36} color={colors.accent} />
            <Text size={16} style={styles.title}>还没有安装音源</Text>
            <Text size={13} color={colors.secondary} style={styles.hint}>只支持手动导入已获授权的本地文件或 HTTPS 脚本直链。导入后点按名称才会启用。</Text>
          </View>}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { paddingHorizontal: 16, paddingVertical: 12, gap: 9 },
  title: { fontWeight: '600' },
  hint: { textAlign: 'center', paddingVertical: 3, lineHeight: 20 },
  item: { borderRadius: headerControlMetrics.radius, borderWidth: 1, paddingLeft: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
  choice: { flex: 1, minHeight: 54, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, gap: 3 },
  expand: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  details: { borderTopWidth: StyleSheet.hairlineWidth, marginRight: 10, paddingVertical: 7, gap: 6 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  update: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  empty: { alignItems: 'center', gap: 7, paddingVertical: 18, paddingHorizontal: 18 },
})
