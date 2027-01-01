// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Keyboard, Modal, NativeModules, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { headerControlMetrics } from '@/components/common/headerControl'
import Input from '@/components/common/Input'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { handleImportScript } from './action'
import { githubCatalogCandidates, githubCatalogRequest, savedGithubCatalog, normalizeAddress, scriptNotice, scriptPreview, checkSyntax, syntaxReason } from './sourceCatalog'
import { SourceButton, useSourceColors } from './sourceUi'

type Verdict = 'passed' | 'gone' | 'problem'
type RowCheck = { kind: Verdict, note: string, ms: number }
const rememberedKey = 'sonar:manual-script-address:v1'
const catalogKey = 'sonar:manual-source-catalog:v1'
const downloader = NativeModules.UserApiModule as {
  downloadSource: (url: string) => Promise<string>
  cancelSourceDownload: () => void
}

export interface ScriptImportOnlineType {
  show: (tab?: 'direct' | 'repo') => void
}

export default forwardRef<ScriptImportOnlineType, {}>((props, ref) => {
  const t = useI18n()
  const colors = useSourceColors()
  const [visible, setVisible] = useState(false)
  const [mode, setMode] = useState<'direct' | 'repo'>('direct')
  const [editingRepo, setEditingRepo] = useState(false)
  const [repository, setRepository] = useState('')
  const [branch, setBranch] = useState('')
  const [directory, setDirectory] = useState('')
  const [candidates, setCandidates] = useState<ReturnType<typeof githubCatalogCandidates>>([])
  const [results, setResults] = useState<Record<string, RowCheck>>({})
  const [batch, setBatch] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadingCatalog, setLoadingCatalog] = useState(false)
  const addressEpoch = useRef(0)
  const storingAddress = useRef(false)
  const [savingAddress, setSavingAddress] = useState(false)
  const changeSavedAddress = async(clear: boolean) => {
    if (storingAddress.current || request.current) return
    const source = normalizeAddress(input)
    setError('')
    if (!clear && (!source || source.includes('?'))) {
      setError(t('sonar_source_remember_invalid'))
      return
    }
    const epoch = ++addressEpoch.current
    storingAddress.current = true
    setSavingAddress(true)
    try {
      if (clear) await AsyncStorage.removeItem(rememberedKey)
      else if (source) await AsyncStorage.setItem(rememberedKey, source)
      if (addressEpoch.current === epoch) {
        if (clear) { setInput(''); checked.current = null }
        setNotice(clear ? t('sonar_source_forgot') : t('sonar_source_remembered'))
      }
    } catch {
      if (addressEpoch.current === epoch) setError(t('sonar_source_remember_failed'))
    } finally {
      storingAddress.current = false
      setSavingAddress(false)
    }
  }
  const request = useRef<symbol | null>(null)
  const checked = useRef<{ url: string, body: string, at: number } | null>(null)
  const cancel = () => {
    const active = !!request.current
    request.current = null
    if (active) downloader.cancelSourceDownload()
    checked.current = null
  }
  useEffect(() => () => { ++addressEpoch.current; cancel() }, [])
  useImperativeHandle(ref, () => ({
    show(tab = 'direct') {
      cancel()
      setError('')
      setNotice('')
      setMode(tab); setEditingRepo(false)
      setRepository(''); setBranch(''); setDirectory(''); setCandidates([])
      setInput('')
      setResults({}); setBatch(false)
      setBusy(false); setLoadingCatalog(false)
      setVisible(true)
      const epoch = ++addressEpoch.current
      void AsyncStorage.getItem(rememberedKey).then(value => {
        if (addressEpoch.current === epoch && value && !value.includes('?') && normalizeAddress(value)) setInput(value)
      }).catch(() => {})
      void AsyncStorage.getItem(catalogKey).then(value => {
        if (addressEpoch.current !== epoch || !value) return
        const stored = savedGithubCatalog(JSON.parse(value))
        if (!stored) return
        setRepository(stored.repository); setBranch(stored.branch); setDirectory(stored.directory)
      }).catch(() => {})
    },
  }))
  const close = () => {
    ++addressEpoch.current
    cancel()
    setInput('')
    setVisible(false)
  }
  const saveCatalog = async(clear: boolean) => {
    if (request.current || storingAddress.current) return
    const address = savedGithubCatalog({ repository, branch, directory })
    if (!clear && !address) { setError(t('sonar_source_repo_invalid')); return }
    const epoch = ++addressEpoch.current
    storingAddress.current = true; setSavingAddress(true); setError(''); setNotice('')
    try {
      if (clear) await AsyncStorage.removeItem(catalogKey)
      else if (address) await AsyncStorage.setItem(catalogKey, JSON.stringify(address))
      if (addressEpoch.current !== epoch) return
      if (clear) { setRepository(''); setBranch(''); setDirectory(''); setCandidates([]); setResults({}); setEditingRepo(true) }
      else if (address) { setRepository(address.repository); setBranch(address.branch); setDirectory(address.directory) }
      setNotice(clear ? '已清除保存的目录地址。' : '目录地址已保存，下次可以直接拉取。')
    } catch {
      if (addressEpoch.current === epoch) setError(t('sonar_source_remember_failed'))
    } finally { storingAddress.current = false; setSavingAddress(false) }
  }
  const refreshCatalog = async() => {
    if (request.current || storingAddress.current) return
    setError(''); setNotice('')
    const catalog = githubCatalogRequest(repository, branch, directory)
    if (!catalog) {
      setError(t('sonar_source_repo_invalid'))
      return
    }
    const priorCount = candidates.length
    const token = Symbol('manual GitHub directory list')
    request.current = token
    setBusy(true); setLoadingCatalog(true); setNotice('正在拉取目录…')
    try {
      const body = await downloader.downloadSource(catalog.api)
      if (request.current !== token) return
      const listed = githubCatalogCandidates(body, catalog)
      setCandidates(listed); setResults({}); setEditingRepo(false); Keyboard.dismiss()
      setNotice(listed.length ? t('sonar_source_repo_listed') : t('sonar_source_repo_empty'))
    } catch {
      if (request.current === token) {
        setError(t('sonar_source_repo_failed'))
        setNotice(priorCount ? '保留上次目录和检测结果。' : '')
      }
    } finally {
      if (request.current === token) {
        request.current = null
        setBusy(false); setLoadingCatalog(false)
      }
    }
  }
  const stopCatalog = () => {
    if (!loadingCatalog || !request.current) return
    cancel(); setBusy(false); setLoadingCatalog(false); setError('')
    setNotice(candidates.length ? '已停止拉取，保留上次目录和检测结果。' : '已停止拉取。')
  }
  const counts = { passed: 0, gone: 0, problem: 0, pending: 0 }
  for (const row of candidates) counts[results[row.url]?.kind ?? 'pending']++
  const rank = { passed: 0, pending: 1, problem: 2, gone: 3 }
  const shown = batch ? candidates : [...candidates].sort((a,b) => rank[results[a.url]?.kind ?? 'pending'] - rank[results[b.url]?.kind ?? 'pending'])
  const stopBatch = () => {
    cancel(); setBatch(false); setBusy(false); setNotice('已停止，保留已完成的检测结果。')
  }
  const checkBatch = async() => {
    if (request.current || storingAddress.current || !candidates.length) return
    const token = Symbol('user requested directory check')
    request.current = token; checked.current = null
    setBusy(true); setBatch(true); setNotice(''); setError('')
    // A stopped pass resumes only pending rows; a completed pass can be checked afresh.
    const pending = candidates.filter(row => !results[row.url])
    const selected = pending.length ? pending : candidates
    if (!pending.length) setResults({})
    try {
      for (const row of selected) {
        if (request.current !== token) return
        const start = Date.now()
        let kind: Verdict = 'problem', note: string
        try {
          // One request at a time. Parse without execution; do not cache batch bodies.
          const body = await downloader.downloadSource(row.url)
          if (request.current !== token) return
          const declared = scriptNotice(body)
          if (declared === 'unavailable') { kind = 'gone'; note = '来源声明停用' }
          else if (declared === 'degraded') note = '来源声明异常'
          else if (!scriptPreview(body)) note = '文件格式异常'
          else {
            const parsed = await checkSyntax(body)
            if (parsed === 'ok') { kind = 'passed'; note = '语法通过 · 未试播' }
            else note = syntaxReason(parsed)
          }
        } catch (err) {
          const code = (err as { code?: string } | null)?.code
          if (code === 'SOURCE_GONE') { kind = 'gone'; note = '文件已移除' }
          else if (code === 'SOURCE_ACCESS_REQUIRED') note = '访问受限，未能验证'
          else if (code === 'SCRIPT_LIMIT') note = '文件超过大小限制'
          else note = '暂无法判断，请稍后重试'
        }
        if (request.current !== token) return
        const check = { kind, note, ms: Math.max(0, Date.now() - start) }
        setResults(old => ({ ...old, [row.url]: check }))
      }
    } finally {
      if (request.current === token) { request.current = null; setBatch(false); setBusy(false) }
    }
  }
  const submit = async(adding: boolean, explicit?: string) => {
    if (request.current || storingAddress.current) return
    const source = normalizeAddress(explicit ?? input)
    if (!source) {
      setError(t('user_api_btn_import_online_input_tip'))
      return
    }
    Keyboard.dismiss()
    setBusy(true)
    setError('')
    setNotice('')
    const task = Symbol(adding ? 'manual import' : 'address check')
    request.current = task
    try {
      const cached = checked.current
      const age = cached ? Date.now() - cached.at : -1
      const script = adding && cached?.url === source && age >= 0 && age < 30_000
        ? cached.body : await downloader.downloadSource(source)
      if (request.current !== task) return
      checked.current = null
      const status = scriptNotice(script)
      if (status || !scriptPreview(script)) {
        setError(status === 'unavailable' ? '来源声明已停用，未导入。'
          : status === 'degraded' ? '来源声明状态异常，未导入。' : '地址可访问，但文件格式不符合音源要求。')
        return
      }
      const parsed = adding && cached?.url === source && age >= 0 && age < 30_000 ? 'ok' : await checkSyntax(script)
      if (request.current !== task) return
      if (parsed === 'invalid' || parsed === 'empty' || (parsed === 'unknown' && !adding)) { setError(syntaxReason(parsed)); return }
      if (!adding) {
        checked.current = { url: source, body: script, at: Date.now() }
        setNotice('地址可访问，文件格式通过，脚本语法通过；未验证播放，也未启用。')
        return
      }
      const imported = await handleImportScript(script, () => request.current === task, parsed)
      if (request.current === task && imported) {
        setInput('')
        setVisible(false)
      }
    } catch (error) {
      if (request.current === task) {
        checked.current = null
        const code = (error as { code?: string } | null)?.code
        setError(code === 'SOURCE_GONE' ? '文件不存在或已移除，未导入。'
          : code === 'SOURCE_ACCESS_REQUIRED' ? '暂时无法判断：来源拒绝访问或需要授权。'
          : code === 'SCRIPT_LIMIT' ? '文件超过 9 MB，未导入。'
          : '暂时无法判断：请检查网络，使用无需跳转的 HTTPS 脚本直链。')
      }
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
          <View style={[styles.dialog, { backgroundColor: colors.page }]} accessibilityViewIsModal>
            <View style={[styles.header, { borderColor: colors.line }]}>
              <Text size={16} accessibilityRole="header" style={styles.title}>{t('user_api_btn_import_online')}</Text>
              <View style={[styles.tabs, { backgroundColor: colors.input }]} accessibilityRole="tablist">
                {(['direct', 'repo'] as const).map(tab => (
                  <Pressable key={tab} accessibilityRole="tab" accessibilityLabel={tab === 'direct' ? '脚本直链' : '在线收集'}
                    accessibilityState={{ selected: mode === tab, disabled: busy || savingAddress }} disabled={busy || savingAddress}
                    style={[styles.tab, mode === tab && { backgroundColor: colors.page }]}
                    onPress={() => { setMode(tab); setError(''); setNotice(''); Keyboard.dismiss() }}>
                    <Text size={13} style={styles.title} color={mode === tab ? colors.accent : colors.secondary}>{tab === 'direct' ? '脚本直链' : '在线收集'}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            {mode === 'repo' && candidates.length > 0 ? (
              <View testID="source-repo-summary" style={[styles.summary, { backgroundColor: colors.panel, borderColor: colors.line }]}>
                <View style={styles.metrics}>
                  {[
                    { label: '已列出', value: candidates.length, color: colors.ink },
                    { label: '语法通过', value: counts.passed, color: colors.accent },
                    { label: '已失效', value: counts.gone, color: colors.danger },
                    { label: '异常', value: counts.problem, color: colors.danger },
                    { label: '待检', value: counts.pending, color: colors.secondary },
                  ].map(item => <View key={item.label} style={styles.metric}>
                    <Text size={16} style={styles.title} color={item.color}>{item.value}</Text>
                    <Text size={10} color={colors.secondary}>{item.label}</Text>
                  </View>)}
                </View>
                <Text size={11} color={colors.secondary}>
                  {candidates.length >= 20 ? '最多显示 20 项 · 仅查语法，不试播' : '仅查语法，不试播'}
                </Text>
                <View accessibilityRole="progressbar" accessibilityLabel="音源检测进度"
                  accessibilityValue={{ min: 0, max: candidates.length, now: candidates.length - counts.pending }}
                  style={[styles.progress, { backgroundColor: colors.input }]}>
                  <View style={{ width: `${(candidates.length - counts.pending) * 100 / candidates.length}%`, backgroundColor: colors.accent, height: 3 }} />
                </View>
              </View>
            ) : null}
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.body}>
              {mode === 'direct' ? <>
                <Text size={13} color={colors.secondary}>{t('sonar_source_direct_hint')}</Text>
                <Input size={13} autoCorrect={false} keyboardType="url" returnKeyType="search" accessibilityLabel="脚本网址" autoCapitalize="none" placeholder={t('user_api_btn_import_online_input_tip')}
                  value={input} editable={!busy && !savingAddress} onChangeText={text => { ++addressEpoch.current; checked.current = null; setInput(text); setError(''); setNotice('') }}
                  onSubmitEditing={() => submit(false)} style={[styles.input, { backgroundColor: colors.input }]} />
                <View style={styles.misc}>
                  <SourceButton label={t('sonar_source_remember')} kind="quiet" disabled={busy || savingAddress} onPress={() => changeSavedAddress(false)} />
                  <SourceButton label={t('sonar_source_forget')} kind="quiet" disabled={busy || savingAddress} onPress={() => changeSavedAddress(true)} />
                </View>
              </> : <>
                {(!candidates.length || editingRepo) ? <View style={styles.repo}>
                  <Text size={13} color={colors.secondary}>{t('sonar_source_repo_heading')}</Text>
                  <Input size={13} autoCorrect={false} autoCapitalize="none" keyboardType="url" accessibilityLabel={t('sonar_source_repo_label')} placeholder="仓库地址或 owner/repo"
                    value={repository} editable={!busy} onChangeText={value => { ++addressEpoch.current; setRepository(value); setCandidates([]); setResults({}); setError(''); setNotice('') }} style={[styles.input, { backgroundColor: colors.input }]} />
                  <View style={styles.misc}>
                    <Input size={13} autoCorrect={false} autoCapitalize="none" accessibilityLabel={t('sonar_source_repo_branch')} placeholder={t('sonar_source_repo_branch_hint')}
                      value={branch} editable={!busy} onChangeText={value => { ++addressEpoch.current; setBranch(value); setCandidates([]); setResults({}); setError(''); setNotice('') }} style={[styles.input, styles.shortInput, { backgroundColor: colors.input }]} />
                    <Input size={13} autoCorrect={false} autoCapitalize="none" accessibilityLabel={t('sonar_source_repo_dir')} placeholder={t('sonar_source_repo_dir_hint')}
                      value={directory} editable={!busy} onChangeText={value => { ++addressEpoch.current; setDirectory(value); setCandidates([]); setResults({}); setError(''); setNotice('') }} style={[styles.input, styles.shortInput, { backgroundColor: colors.input }]} />
                  </View>
                  <View style={styles.misc}>
                    <SourceButton label="保存目录" kind="quiet" disabled={busy || savingAddress} onPress={() => { void saveCatalog(false) }} />
                    <SourceButton label="清除已存地址" kind="quiet" disabled={busy || savingAddress} onPress={() => { void saveCatalog(true) }} />
                  </View>
                </View> : <SourceButton label="更改目录" kind="quiet" disabled={busy} onPress={() => { setEditingRepo(true); setError(''); setNotice('') }} />}
                {shown.map(item => {
                  const result = results[item.url]
                  const ready = result?.kind === 'passed'
                  return <View key={item.url} style={[styles.entry, { borderColor: colors.line, backgroundColor: colors.panel }]}>
                    <Text size={14} style={styles.title} numberOfLines={2}>{item.name}</Text>
                    <Text size={12} color={result?.kind === 'gone' ? colors.danger : ready ? colors.accent : colors.secondary}>
                      {result ? `${result.note} · ${result.ms} ms` : '待检测'}
                    </Text>
                    <View style={styles.entryActions}>
                      <SourceButton label="使用直链" hint={item.name} kind="quiet" disabled={busy} onPress={() => {
                        ++addressEpoch.current; checked.current = null; setInput(item.url); setMode('direct'); setError(''); setNotice(t('sonar_source_repo_selected'))
                      }} />
                      <SourceButton label="导入" hint={'导入 ' + item.name} kind="soft" disabled={busy || savingAddress || !ready} onPress={() => submit(true, item.url)} />
                    </View>
                  </View>
                })}
              </>}
            </ScrollView>
            <View testID="source-online-footer" style={[styles.footer, { borderColor: colors.line }]}>
              {error ? <Text size={13} accessibilityLiveRegion="polite" color={colors.danger}>{error}</Text> : null}
              {notice ? <Text size={12} accessibilityLiveRegion="polite" color={colors.secondary}>{notice}</Text> : null}
              <View style={styles.actions}>
                <SourceButton label={t('cancel')} kind="quiet" onPress={close} />
                {mode === 'direct' ? <>
                  <SourceButton label="检查链接" kind={checked.current ? 'soft' : 'primary'} disabled={busy || savingAddress} onPress={() => submit(false)} />
                  <SourceButton label={t('user_api_btn_import')} kind={checked.current ? 'primary' : 'soft'} disabled={busy || savingAddress} onPress={() => submit(true)} />
                </> : loadingCatalog ? (
                  <SourceButton label="停止拉取" kind="danger" onPress={stopCatalog} />
                ) : batch ? (
                  <SourceButton label="停止检测" kind="danger" onPress={stopBatch} />
                ) : candidates.length && !editingRepo ? (
                  <>
                    <SourceButton label="重新拉取" kind="soft" disabled={busy || savingAddress} onPress={refreshCatalog} />
                    <SourceButton label="开始检测" kind="primary" disabled={busy || savingAddress} onPress={checkBatch} />
                  </>
                ) : (
                  <SourceButton label={t('sonar_source_repo_refresh')} kind="primary" disabled={busy || savingAddress} onPress={refreshCatalog} />
                )}
              </View>
            </View>
          </View>
        </View>
      </Modal>
    : null
})

const styles = StyleSheet.create({
  shade: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.46)', paddingHorizontal: 12, paddingVertical: 12 },
  dialog: { width: '100%', maxWidth: 480, maxHeight: '96%', flexShrink: 1, borderRadius: headerControlMetrics.sheetRadius, overflow: 'hidden' },
  header: { gap: 8, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  tabs: { flexDirection: 'row', borderRadius: headerControlMetrics.radius, paddingHorizontal: 3, paddingVertical: 3, gap: 4 },
  tab: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', padding: 4, borderRadius: headerControlMetrics.radius },
  scroll: { flexGrow: 0, flexShrink: 1, minHeight: 72 },
  body: { gap: 9, padding: 14 },
  title: { fontWeight: '700', flexShrink: 1 },
  input: { minHeight: 44, borderRadius: headerControlMetrics.radius, paddingHorizontal: 10 },
  shortInput: { flexBasis: 112, flexGrow: 1 },
  repo: { gap: 8 },
  misc: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  entry: { borderWidth: StyleSheet.hairlineWidth, borderRadius: headerControlMetrics.radius, paddingHorizontal: 10, paddingTop: 7, gap: 3 },
  entryActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 },
  footer: { paddingHorizontal: 14, paddingTop: 7, paddingBottom: 4, borderTopWidth: StyleSheet.hairlineWidth, gap: 5 },
  summary: { paddingHorizontal: 12, paddingVertical: 8, gap: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  metric: { flexGrow: 1, flexShrink: 1, minWidth: 42, alignItems: 'center', gap: 2 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 4, rowGap: 3 },
  progress: { borderRadius: 2, height: 3, overflow: 'hidden' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 },
})
