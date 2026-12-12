import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { AppState, NativeModules, Pressable, StyleSheet, View } from 'react-native'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import SubTitle from '../../components/SubTitle'

const EFFECTS_TIMEOUT_MS = 2500

async function withEffectsTimeout<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      request,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => { reject(new Error('eq_timeout')) }, EFFECTS_TIMEOUT_MS)
      }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

const presets = ['off', 'bass', 'voice', 'pop', 'rock', 'electronic', 'jazz', 'classical', 'acoustic', 'headphones', 'commute', 'night', 'speaker', 'soft', 'dance'] as const
const frequencies = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k']
type Preset = typeof presets[number]
type Command = Preset | 'status' | `custom:${string}`
interface Result {
  mode: Preset | 'custom'
  status: 'off' | 'active' | 'pending' | 'offload' | 'unavailable'
  curve?: string
  savedCurve?: string
  bands?: number
}

// The Settings tab and the player sheet can both remain mounted.
const panels = new Map<object, () => void>()

const copy = {
  zh_cn: {
    title: '播放音效',
    off: '原声',
    bass: '低音突出',
    voice: '人声清晰',
    pop: '流行',
    rock: '摇滚',
    electronic: '电子',
    jazz: '爵士',
    classical: '古典',
    acoustic: '民谣',
    headphones: '耳机久听',
    commute: '通勤',
    night: '夜间小音量',
    speaker: '手机外放',
    soft: '轻柔',
    dance: '舞曲',
    custom: '我的曲线',
    active: '已应用',
    bands: '段设备均衡器',
    pending: '已保存，开始播放后应用。',
    offload: '硬件卸载时不应用。可在播放设置中关闭音频卸载，再重启应用。',
    unavailable: '设备或当前输出不支持音效，正在使用原声。',
    missing: '此版本未内置均衡器',
    reading: '正在读取音效…',
    waiting: '暂时无法读取，点此重试',
    edit: '自定义均衡器',
    editHint: '选择频段，再用 − / + 调整。设备会匹配实际频段，提升时自动预留余量，音量可能变小。',
    cancel: '取消',
    reset: '归零',
    apply: '保存并应用',
    decrease: '降低',
    increase: '提高',
    flat: '单段归零',
  },
  zh_tw: {
    title: '播放音效',
    off: '原聲',
    bass: '低音突出',
    voice: '人聲清晰',
    pop: '流行',
    rock: '搖滾',
    electronic: '電子',
    jazz: '爵士',
    classical: '古典',
    acoustic: '民謠',
    headphones: '耳機久聽',
    commute: '通勤',
    night: '夜間小音量',
    speaker: '手機外放',
    soft: '輕柔',
    dance: '舞曲',
    custom: '我的曲線',
    active: '已套用',
    bands: '段裝置等化器',
    pending: '已儲存，開始播放後套用。',
    offload: '硬體卸載時不套用。可在播放設定中關閉音訊卸載，再重新啟動。',
    unavailable: '裝置或目前輸出不支援音效，正在使用原聲。',
    missing: '此版本未內建等化器',
    reading: '正在讀取音效…',
    waiting: '暫時無法讀取，點此重試',
    edit: '自訂等化器',
    editHint: '選擇頻段，再用 − / + 調整。裝置會配對實際頻段，提升時自動預留餘量，音量可能變小。',
    cancel: '取消',
    reset: '歸零',
    apply: '儲存並套用',
    decrease: '降低',
    increase: '提高',
    flat: '單段歸零',
  },
  en_us: {
    title: 'Playback effects',
    off: 'Original',
    bass: 'Bass focus',
    voice: 'Clear vocals',
    pop: 'Pop',
    rock: 'Rock',
    electronic: 'Electronic',
    jazz: 'Jazz',
    classical: 'Classical',
    acoustic: 'Acoustic',
    headphones: 'Headphones',
    commute: 'Commute',
    night: 'Night',
    speaker: 'Phone speaker',
    soft: 'Soft',
    dance: 'Dance',
    custom: 'My curve',
    active: 'Applied',
    bands: 'device bands',
    pending: 'Saved. Applies when playback starts.',
    offload: 'Turn off audio offload in playback settings and restart the app to use effects.',
    unavailable: 'Effects are unavailable for this output. Playing the original audio.',
    missing: 'Equalizer not included',
    reading: 'Reading effects…',
    waiting: 'Tap to retry',
    edit: 'Custom equalizer',
    editHint: 'Choose a band, then tap − / +. Gains adapt to the hardware. Boosting reserves headroom and can lower volume.',
    cancel: 'Cancel',
    reset: 'Flat',
    apply: 'Save & apply',
    decrease: 'Decrease',
    increase: 'Increase',
    flat: 'Reset band',
  },
} as const

const parseCurve = (packed?: string) => {
  if (!packed || !/^(?:0|-?[1-6])(?:,(?:0|-?[1-6])){9}$/.test(packed)) return null
  return packed.split(',').map(Number)
}
const db = (value: number) => `${value > 0 ? '+' : ''}${value} dB`
type Labels = typeof copy[keyof typeof copy]

const ToneEditor = memo(({ initial, labels, disabled, save, cancel }: {
  initial: number[]
  labels: Labels
  disabled: boolean
  save: (curve: number[]) => void
  cancel: () => void
}) => {
  const theme = useTheme()
  const [curve, setCurve] = useState(initial)
  const [band, setBand] = useState(5)
  const setLevel = (index: number, delta: number) => {
    setBand(index)
    setCurve(prev => prev.map((v, i) => i === index ? Math.max(-6, Math.min(6, v + delta)) : v))
  }
  const accent = theme['c-primary-font']
  const shade = theme['c-primary-input-background']
  const borderColor = theme['c-border-background']
  const selected = frequencies[band] + ' Hz'
  return <View style={[styles.editor, { borderColor }]}>
    <Text size={12} style={styles.hint}>{labels.editHint}</Text>
    <View style={styles.grid}>
      {curve.map((value, index) => {
        const active = index === band
        return <Pressable key={frequencies[index]} style={styles.band} disabled={disabled}
          accessibilityRole="adjustable" accessibilityLabel={frequencies[index] + ' Hz'}
          accessibilityState={{ selected: active, disabled }}
          accessibilityValue={{ min: -6, max: 6, now: value, text: db(value) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
          onAccessibilityAction={({ nativeEvent: { actionName } }) => {
            if (actionName === 'activate') setBand(index)
            else if (actionName === 'increment' || actionName === 'decrement') setLevel(index, actionName === 'increment' ? 1 : -1)
          }}
          onPress={() => { setBand(index) }}>
          <View style={[styles.bandCell, { backgroundColor: active ? shade : 'transparent', borderColor: active ? accent : 'transparent' }]}>
            <Text size={12} style={styles.figure}>{frequencies[index]}</Text>
            <View style={styles.track}>
              <View style={[styles.midline, { backgroundColor: borderColor }]} />
              <View style={[styles.valueMark, { backgroundColor: active ? accent : theme['c-font'], bottom: 14 + value * 2 }]} />
            </View>
            <Text size={12} style={styles.figure}>{value > 0 ? '+' : ''}{value}</Text>
          </View>
        </Pressable>
      })}
    </View>
    <View style={[styles.adjust, { backgroundColor: shade }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${labels.decrease} ${selected}`}
        disabled={disabled || curve[band] <= -6} style={styles.step} onPress={() => { setLevel(band, -1) }}>
        <Text size={22} color={curve[band] <= -6 ? theme['c-500'] : accent}>−</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`${labels.flat} · ${selected} · ${db(curve[band])}`}
        disabled={disabled} style={styles.readout} onPress={() => { setLevel(band, -curve[band]) }}>
        <Text size={14} style={styles.figure}>{selected} · {db(curve[band])}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`${labels.increase} ${selected}`}
        disabled={disabled || curve[band] >= 6} style={styles.step} onPress={() => { setLevel(band, 1) }}>
        <Text size={22} color={curve[band] >= 6 ? theme['c-500'] : accent}>+</Text>
      </Pressable>
    </View>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" style={styles.action} onPress={cancel}><Text size={13}>{labels.cancel}</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={disabled} style={styles.action} onPress={() => { setCurve(curve.map(() => 0)) }}><Text size={13}>{labels.reset}</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
        style={[styles.action, { flexGrow: 1, backgroundColor: shade }]} onPress={() => { save(curve) }}>
        <Text size={13} style={styles.strong} color={theme['c-font']}>{labels.apply}</Text>
      </Pressable>
    </View>
  </View>
})

export default memo(() => {
  const theme = useTheme()
  const language = useSettingValue('common.langId')
  const labels = language === 'en_us' ? copy.en_us : language === 'zh_tw' ? copy.zh_tw : copy.zh_cn
  const bridge = NativeModules.TrackPlayerModule as { sonarPlaybackEq?: (mode: Command) => Promise<Result> } | undefined
  const capable = typeof bridge?.sonarPlaybackEq === 'function'
  const [result, setResult] = useState<Result | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<number[] | null>(null)
  const pending = useRef<{ refresh: boolean } | null>(null)
  const submit = useCallback(async(mode: Command) => {
    if (!bridge?.sonarPlaybackEq) return
    if (pending.current) {
      if (mode === 'status') pending.current.refresh = true
      return
    }
    const request = { refresh: false }
    pending.current = request
    setBusy(true)
    do {
      request.refresh = false
      try {
        const next = await withEffectsTimeout(bridge.sonarPlaybackEq(mode))
        if (pending.current !== request) return
        if (!next || (next.mode !== 'custom' && !presets.includes(next.mode))) throw Error('eq_unknown')
        setResult(next)
        if (mode !== 'status') {
          if (mode.startsWith('custom:') && next.mode === 'custom') setDraft(null)
          panels.forEach((refresh, key) => { if (key !== pending) refresh() })
        }
      } catch {
        if (pending.current !== request) return
        setResult(null)
      }
      mode = 'status'
    } while (request.refresh)
    pending.current = null
    setBusy(false)
  }, [bridge])

  useEffect(() => {
    if (!capable) return
    const refresh = () => { void submit('status') }
    panels.set(pending, refresh)
    refresh()
    const focus = AppState.addEventListener('change', state => {
      if (state === 'active') refresh()
    })
    if (expanded) {
      global.app_event.on('play', refresh)
      global.app_event.on('stop', refresh)
    }
    return () => {
      focus.remove()
      panels.delete(pending)
      if (expanded) {
        global.app_event.off('play', refresh)
        global.app_event.off('stop', refresh)
      }
      pending.current = null
    }
  }, [expanded, capable, submit])

  const surfaces = { backgroundColor: theme['c-content-background'], borderColor: theme['c-border-background'] }
  const accent = theme['c-primary-font']
  const muted = theme['c-primary-input-background']
  const current = parseCurve(result?.curve)
  const saved = parseCurve(result?.savedCurve)
  const summary = result ? labels[result.mode] : capable ? (busy ? labels.reading : labels.waiting) : labels.missing
  const blocked = busy || !result || result.status === 'offload'
  return (
    <SubTitle title={labels.title}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded, disabled: !capable }}
        disabled={!capable} accessibilityLabel={`${labels.title} · ${summary}`} onPress={() => { setDraft(null); setExpanded(value => !value) }}
        style={[styles.row, styles.box, surfaces]}>
        <Text size={14} style={styles.label}>{summary}</Text>
        {current ? <View importantForAccessibility="no-hide-descendants" style={styles.preview}>
          {current.map((gain, index) => <View key={index} style={[styles.pip, { backgroundColor: accent, height: 3 + (gain + 6) * 1.4 }]} />)}
        </View> : null}
        {capable ? <View style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}>
          <Icon name="chevron-right" size={13} color={accent} />
        </View> : null}
      </Pressable>
      {expanded ? <View style={[styles.box, styles.grid, styles.panel, surfaces]}>
        {draft ? null : presets.map((preset, index) => {
          const active = result?.mode === preset
          const disabled = busy || !result || (result.status === 'offload' && preset !== 'off') || (!current && index >= 3)
          return <Pressable key={preset} accessibilityRole="radio" disabled={disabled} accessibilityLabel={labels[preset]}
            accessibilityState={{ checked: active, disabled }}
            onPress={() => { void submit(preset) }} style={[styles.preset, { width: language === 'en_us' ? '50%' : '33.333%' }]}>
            <View style={[styles.pill, { borderColor: active ? accent : 'transparent', backgroundColor: active ? muted : 'transparent' }]}>
              <Text size={13} style={active ? styles.strong : styles.normal} color={disabled && !active ? theme['c-500'] : theme['c-font']}>{labels[preset]}</Text>
            </View>
          </Pressable>
        })}
        {!result && !busy ? (
          <Pressable accessibilityRole="button" onPress={() => { void submit('status') }} style={styles.retry}>
            <Text size={13} color={theme['c-font']}>{labels.waiting}</Text>
          </Pressable>
        ) : result?.status !== 'off' ? (
          <View accessibilityLiveRegion="polite" style={styles.status}>
            <Text size={12}>{result ? labels[result.status] : labels.reading}{result?.status === 'active' && result.bands ? ` · ${result.bands} ${labels.bands}` : ''}</Text>
          </View>
        ) : null}
        {draft ? <ToneEditor initial={draft} labels={labels} disabled={blocked}
          cancel={() => { setDraft(null) }} save={curve => { void submit(`custom:${curve.join(',')}`) }} /> : current ? (
          <View style={[styles.custom, { borderColor: surfaces.borderColor }]}>
            <Pressable accessibilityRole="button" disabled={blocked} accessibilityState={{ disabled: blocked }} style={styles.edit}
              onPress={() => { setDraft(current) }}>
              <Text size={13} color={blocked ? theme['c-500'] : theme['c-font']}>{labels.edit}</Text>
              <Icon name="chevron-right" color={accent} size={12} />
            </Pressable>
            {saved && result?.mode !== 'custom' ? <Pressable accessibilityRole="button" style={styles.action} disabled={blocked}
              onPress={() => { void submit(`custom:${saved.join(',')}`) }}>
              <Text size={13} color={theme['c-font']}>{labels.custom}</Text>
            </Pressable> : null}
          </View>
        ) : null}
      </View> : null}
    </SubTitle>
  )
})

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  row: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  label: { flex: 1 },
  preview: { height: 22, flexDirection: 'row', alignItems: 'center', gap: 2 },
  pip: { width: 3, borderRadius: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', width: '100%' },
  panel: { marginTop: 5, padding: 6 },
  preset: { minHeight: 44, padding: 3 },
  pill: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', padding: 3, borderRadius: 8, borderWidth: 1 },
  strong: { textAlign: 'center', fontWeight: '600' },
  normal: { textAlign: 'center' },
  status: { width: '100%', paddingHorizontal: 6, paddingVertical: 8 },
  retry: { width: '100%', minHeight: 44, justifyContent: 'center', padding: 6 },
  custom: { width: '100%', flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, marginTop: 4, flexWrap: 'wrap' },
  edit: { minHeight: 44, flexDirection: 'row', alignItems: 'center', flexGrow: 1, gap: 6, paddingHorizontal: 6 },
  editor: { width: '100%', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  hint: { paddingHorizontal: 5, marginBottom: 5 },
  band: { width: '20%', padding: 2 },
  bandCell: { paddingVertical: 5, alignItems: 'center', borderRadius: 8, borderWidth: 1 },
  track: { height: 32, width: '100%', alignItems: 'center', justifyContent: 'center' },
  midline: { width: '90%', height: 1 },
  valueMark: { position: 'absolute', width: 14, height: 4, borderRadius: 2 },
  figure: { fontVariant: ['tabular-nums'], fontWeight: '500', textAlign: 'center' },
  adjust: { marginTop: 8, flexDirection: 'row', borderRadius: 9, alignItems: 'center' },
  step: { width: 48, minHeight: 46, justifyContent: 'center', alignItems: 'center' },
  readout: { flex: 1, minHeight: 46, justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 4 },
  action: { minHeight: 44, borderRadius: 8, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
})
