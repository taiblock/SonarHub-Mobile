// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useEffect, useRef, useState } from 'react'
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
import { getUserApiScript } from '@/utils/data'
import { checkSyntax, scriptNotice, scriptPreview, syntaxReason } from './sourceCatalog'

type Group = 'passed' | 'gone' | 'problem'
type Check = { group?: Group, item: LX.UserApi.UserApiInfo, label: string, problem?: boolean }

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
  const [checks, setChecks] = useState<Record<string, Check>>({})
  const [checking, setChecking] = useState(false)
  const previousChecks = useRef<Record<string, Check>>({})
  const checkJob = useRef<symbol | null>(null)
  useEffect(() => () => { checkJob.current = null }, [])
  const query = filter.trim().toLowerCase()
  const matches = installed.filter(api => (api.name + ' ' + api.author).toLowerCase().includes(query))
  const counts = { passed: 0, gone: 0, problem: 0, pending: 0 }
  for (const item of matches) {
    const row = checks[item.id]
    counts[row?.item === item && row.group ? row.group : 'pending']++
  }
  const stopCheck = () => {
    checkJob.current = null
    setChecking(false)
    setChecks(old => {
      const next = { ...old }
      for (const [id, row] of Object.entries(next)) if (!row.group) {
        if (previousChecks.current[id]?.item === row.item) next[id] = previousChecks.current[id]
        else delete next[id]
      }
      return next
    })
  }
  const checkFiles = async(selected?: LX.UserApi.UserApiInfo) => {
    if (checkJob.current || pending.current) return
    const rows = selected ? installed.filter(item => item === selected) : matches.slice(0, 20)
    if (!rows.length) return
    const token = Symbol('local source file check')
    previousChecks.current = checks
    checkJob.current = token
    setChecking(true)
    setChecks(old => {
      const next = { ...old }
      for (const item of rows) next[item.id] = { item, label: '检查中' }
      return next
    })
    let cursor = 0
    const worker = async() => {
      while (checkJob.current === token && cursor < rows.length) {
        const item = rows[cursor++]
        let label: string
        let group: Group = 'problem'
        try {
          const file = await getUserApiScript(item.id)
          const notice = scriptNotice(file)
          if (notice === 'unavailable') { label = '已失效 · 来源文件声明停用'; group = 'gone' }
          else if (notice === 'degraded') label = '来源声明异常 · 未验证播放'
          else if (!scriptPreview(file)) label = '文件格式异常'
          else {
            const result = await checkSyntax(file)
            if (result === 'ok') { label = '文件可导入 · 语法通过 · 本地无原链接无法复查 · 未验证播放'; group = 'passed' }
            else label = syntaxReason(result)
          }
        } catch {
          label = '暂无法判断 · 本地文件不可读'
        }
        if (checkJob.current !== token) return
        setChecks(old => ({ ...old, [item.id]: { item, label, group, problem: group !== 'passed' } }))
      }
    }
    await Promise.all(Array.from({ length: Math.min(3, rows.length) }, worker))
    if (checkJob.current === token) {
      checkJob.current = null
      setChecking(false)
    }
  }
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
            <Text accessibilityRole="header" size={14} style={styles.title}>已安装音源检测</Text>
            <Text size={12} color={colors.secondary}>{`总数 ${matches.length} · 格式通过 ${counts.passed} · 已失效 ${counts.gone} · 异常 ${counts.problem} · 待检 ${counts.pending}`}</Text>
            <View style={styles.checkBar}>
              <Text size={12} color={colors.secondary}>仅检查本地音源文件，不试播或启用。</Text>
              {checking
                ? <SourceButton label="停止检查" kind="quiet" onPress={stopCheck} />
                : <SourceButton label="检查音源" kind="soft" disabled={!matches.length || !!busy} onPress={() => checkFiles()} />}
            </View>
            {installed.length > 5 || filter
              ? <SearchField accessibilityLabel="筛选音源" placeholder="搜索音源或作者" value={filter} onChangeText={setFilter} />
              : null}
            {query && !matches.length ? <Text size={13} style={styles.hint} color={colors.secondary}>没有匹配的音源，换个关键词试试</Text> : null}
            {matches.map(item => {
              const checked = checks[item.id]?.item === item ? checks[item.id] : null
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
                        <Text size={12} color={checked?.problem ? colors.danger : colors.secondary}>{checked?.label ?? '未检测'}</Text>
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
                          <SourceButton label={t('sonar_source_check_one')} kind="soft" disabled={checking || !!busy} onPress={() => checkFiles(item)} />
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
  checkBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  choice: { flex: 1, minHeight: 54, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, gap: 3 },
  expand: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  details: { borderTopWidth: StyleSheet.hairlineWidth, marginRight: 10, paddingVertical: 7, gap: 6 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  update: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  empty: { alignItems: 'center', gap: 7, paddingVertical: 18, paddingHorizontal: 18 },
})
