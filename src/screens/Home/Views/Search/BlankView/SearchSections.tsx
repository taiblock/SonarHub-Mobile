import { useEffect, useState } from 'react'
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { getData, saveData } from '@/plugins/storage'
import { useSourceNames } from '@/store/common/hook'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { discoveryMetrics } from '@/screens/Home/components/DiscoveryShelf'

const labels = {
  charts: '排行榜',
  playlists: '推荐歌单',
  daily: '每日推荐',
  personal: '猜你喜欢',
  artists: '最热歌手',
  douyin: '抖音精选',
  folk: '民谣',
}
const allLabels = { history: '搜索历史', terms: '推荐搜索', ...labels }
type Flags = Record<keyof typeof labels, boolean>
const keys = Object.keys(labels) as Array<keyof Flags>
const storageKey = 'sonar.search.sections.v1'

export const visibleSections = (saved: Partial<Flags> | null) =>
  Object.fromEntries(keys.map(id => [id, saved?.[id] !== false])) as Flags

export const useSearchSections = () => {
  const [flags, setFlags] = useState<Flags>()
  const history = useSettingValue('search.isShowHistorySearch')
  const terms = useSettingValue('search.isShowHotSearch')
  useEffect(() => {
    let active = true
    void getData<Flags>(storageKey).catch(() => null).then(saved => {
      if (active) setFlags(visibleSections(saved))
    })
    return () => { active = false }
  }, [])
  const save = async({ history, terms, ...value }: Flags & { history: boolean, terms: boolean }) => {
    await saveData(storageKey, value)
    setFlags(value)
    updateSetting({ 'search.isShowHistorySearch': history, 'search.isShowHotSearch': terms })
  }
  return { settings: flags ? { ...flags, history, terms } : undefined, save }
}

type Options = Flags & { history: boolean, terms: boolean }
export const SearchSections = ({ settings, save, provider }: {
  settings: Options
  save: (next: Options) => Promise<void>
  provider: LX.OnlineSource
}) => {
  const theme = useTheme()
  const density = useInterfaceDensity()
  const sources = useSourceNames()
  const [draft, setDraft] = useState<Options>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const cancel = () => { if (!busy) setDraft(undefined) }
  const apply = () => {
    if (!draft || busy) return
    setBusy(true)
    setError(false)
    void save(draft).then(() => { setDraft(undefined) }).catch(() => { setError(true) }).finally(() => { setBusy(false) })
  }
  return (
    <View style={styles.tools}>
      <Text numberOfLines={1} style={styles.provider} color={theme['c-font-label']} size={12}>{sources[provider] ? '发现来自' + sources[provider] : '发现音乐'}</Text>
      <TouchableOpacity testID="sonar-search-settings" accessibilityRole="button" style={styles.action}
        onPress={() => { setDraft(settings); setError(false) }}>
        <MaterialCommunityIcons name="tune-variant" size={16} color={theme['c-font']} /><Text size={13}>栏目设置</Text>
      </TouchableOpacity>
      {draft ? (
        <Modal visible transparent animationType="slide" onRequestClose={cancel}>
          <View style={styles.overlay}>
            <TouchableOpacity style={styles.dismiss} accessible={false} onPress={cancel} />
            <View style={[styles.sheet, { backgroundColor: theme['c-content-background'] }]}>
              <View style={styles.bar}>
                <TouchableOpacity style={styles.action} onPress={cancel} disabled={busy} accessibilityRole="button"><Text size={density.fontSize}>取消</Text></TouchableOpacity>
                <Text accessibilityRole="header" style={styles.title} size={density.titleSize}>搜索页栏目</Text>
                <TouchableOpacity style={styles.action} onPress={apply} disabled={busy} accessibilityRole="button"><Text size={density.fontSize} style={styles.title}>{busy ? '保存中' : '完成'}</Text></TouchableOpacity>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                {(Object.keys(allLabels) as Array<keyof Options>).map(key => (
                  <TouchableOpacity key={key} accessibilityRole="checkbox" accessibilityLabel={allLabels[key]}
                    accessibilityState={{ checked: draft[key], disabled: busy }}
                    style={[styles.row, { borderBottomColor: theme['c-border-background'] }]}
                    disabled={busy} onPress={() => { setDraft(value => value && { ...value, [key]: !value[key] }) }}>
                    <Text size={density.fontSize}>{allLabels[key]}</Text>
                    <MaterialCommunityIcons name={draft[key] ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21}
                      color={draft[key] ? theme['c-font'] : theme['c-font-label']} />
                  </TouchableOpacity>
                ))}
                <Text size={12} style={styles.hint} color={theme['c-font-label']}>榜单种类在「排行榜 → 榜单设置」勾选。猜你喜欢只在本机参考收听历史，不上传记录。</Text>
                {error ? <Text accessibilityLiveRegion="polite" size={13}>未能保存，请重试</Text> : null}
                <TouchableOpacity accessibilityRole="button" style={styles.action} disabled={busy}
                  onPress={() => { setDraft({ ...visibleSections(null), history: true, terms: true }) }}>
                  <Text size={13}>全部显示</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: discoveryMetrics.inset, marginVertical: -3, gap: discoveryMetrics.gap },
  provider: { flex: 1 },
  action: { minWidth: 44, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.38)', justifyContent: 'flex-end' },
  dismiss: { flex: 1 },
  sheet: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 16, borderTopLeftRadius: discoveryMetrics.sheetRadius, borderTopRightRadius: discoveryMetrics.sheetRadius, maxHeight: '86%' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: discoveryMetrics.touchHeight },
  title: { fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: discoveryMetrics.touchHeight, borderBottomWidth: StyleSheet.hairlineWidth },
  hint: { paddingTop: 12, paddingBottom: 4, lineHeight: 18 },
})
