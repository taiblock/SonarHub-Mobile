import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Image, NativeModules, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import {
  APPLICATION_ICONS, APPLICATION_ICON_COLORS, APPLICATION_ICON_GAP, DEFAULT_APPLICATION_ICON,
  applicationIconCellWidth, composeApplicationIconId, getApplicationIcon, getApplicationIconColor, normalizeApplicationIcon,
  type ApplicationIconId,
} from '@/config/applicationIcon'
import { getApplicationIconArtwork } from '@/config/applicationIconArtwork'


type DesktopAvailability = 'checking' | 'available' | 'pinned' | 'unsupported' | 'unavailable'
type ShortcutStatus = 'requested' | 'added' | 'updated' | 'not_added' | 'unavailable'
type NativeShortcut = {
  apply(choice: ApplicationIconId): Promise<ShortcutStatus | 'unsupported'>
  getState(): Promise<DesktopAvailability>
}
const requestWindowMs = 10000

function useDesktopShortcut(selected: ApplicationIconId) {
  const native = NativeModules?.SonarDesktopShortcut as NativeShortcut | undefined
  const [availability, setAvailability] = useState<DesktopAvailability>('checking')
  const [status, setStatus] = useState<ShortcutStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [checkingPin, setCheckingPin] = useState(false)
  const active = useRef(false)
  const operation = useRef(false)
  const waiting = useRef(false)
  const expired = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const querySerial = useRef(0)

  const stop = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
    waiting.current = false
    expired.current = false
    operation.current = false
    if (active.current) { setBusy(false); setCheckingPin(false) }
  }, [])

  const inspect = useCallback(async (complete = false) => {
    if (complete) expired.current = true
    const id = ++querySerial.current
    let found: DesktopAvailability = 'unsupported'
    try { if (native) found = await native.getState() } catch { found = 'unavailable' }
    if (!active.current || id !== querySerial.current) return found
    setAvailability(found)
    if (waiting.current && (found === 'pinned' || found === 'unsupported' || expired.current)) {
      stop()
      setStatus(found === 'pinned' ? 'added' : found === 'unsupported' ? null : 'not_added')
    }
    return found
  }, [native, stop])

  useEffect(() => {
    active.current = true
    void inspect()
    const state = AppState?.addEventListener('change', next => { if (next === 'active') void inspect() })
    const focus = AppState?.addEventListener('focus', () => { void inspect() })
    return () => {
      active.current = false
      querySerial.current++
      state?.remove()
      focus?.remove()
      stop()
    }
  }, [inspect, stop])

  const applyShortcut = async () => {
    if (operation.current || availability === 'checking' || availability === 'unsupported' || !native) return
    operation.current = true
    setBusy(true)
    setStatus(null)
    try {
      const result = await native.apply(selected)
      if (!active.current) return
      if (result === 'requested') {
        waiting.current = true
        setCheckingPin(true)
        setStatus('requested')
        timer.current = setTimeout(() => { void inspect(true) }, requestWindowMs)
        void inspect()
        return
      }
      let verified: DesktopAvailability
      if (result === 'updated') {
        verified = await inspect()
        if (active.current) setStatus(verified === 'pinned' ? 'updated' : 'not_added')
      } else if (result === 'unsupported') {
        setAvailability('unsupported')
      } else {
        setStatus(result === 'not_added' ? 'not_added' : 'unavailable')
      }
    } catch {
      if (active.current) setStatus('unavailable')
    } finally {
      if (!waiting.current) stop()
    }
  }
  return { availability, status, busy, checkingPin, applyShortcut, clearStatus: () => { if (!operation.current) setStatus(null) } }
}

type IconOptionProps = { testID: string, choice: ApplicationIconId, label: string, width: number, active: boolean, onPress: () => void }
const IconOption = memo(({ testID, choice, label, width, active, onPress }: IconOptionProps) => {
  const theme = useTheme()
  return (
    <TouchableOpacity activeOpacity={0.65} testID={testID} accessibilityRole="radio"
      accessibilityLabel={label} accessibilityState={{ checked: active }}
      onPress={onPress}
      style={[styles.option, width ? { width } : styles.full, {
        borderColor: active ? theme['c-primary-font'] : theme['c-border-background'],
        backgroundColor: theme['c-content-background'],
      }]}>
      <Image source={getApplicationIconArtwork(choice)} accessible={false} style={styles.optionImage} />
      <Text size={13} style={[styles.optionText, active && styles.strong]}>{label}</Text>
      {active && <Icon name="check" size={13} color={theme['c-primary-font']} />}
    </TouchableOpacity>
  )
})

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const isEnglish = t('sonar_icon_original') === 'Original'
  const format = (item: { label: string, en: string }) => isEnglish ? item.en : item.label
  const paletteLabel = (item: ReturnType<typeof getApplicationIconColor>) =>
    item.id === 'original' ? t('sonar_icon_original') : item.id + ' · ' + format(item)
  const selected = normalizeApplicationIcon(useSettingValue('common.applicationIcon'))
  const shape = getApplicationIcon(selected)
  const color = getApplicationIconColor(selected)
  const [open, setOpen] = useState(false)
  const [width, setWidth] = useState(0)
  const cell = applicationIconCellWidth(width, useWindowDimensions().fontScale)
  const desktop = useDesktopShortcut(selected)
  const shortcutDisabled = desktop.busy || desktop.availability === 'checking' || desktop.availability === 'unsupported'
  const shortcutStatus = desktop.availability === 'unsupported' ? t('sonar_shortcut_unsupported') : desktop.status === 'requested'
    ? t('sonar_shortcut_requested') : desktop.status === 'added' ? t('sonar_shortcut_added') : desktop.status === 'updated'
      ? t('sonar_shortcut_updated') : desktop.status === 'not_added' ? t('sonar_shortcut_not_added') : desktop.status === 'unavailable'
        ? t('sonar_shortcut_unavailable') : null
  const apply = (id: ApplicationIconId) => {
    if (id !== selected) {
      desktop.clearStatus()
      updateSetting({ 'common.applicationIcon': id })
    }
  }
  const summary = shape.id + ' · ' + format(shape) + ' · ' + paletteLabel(color)

  return (
    <View testID="sonar-application-icon" style={[styles.panel, { borderColor: theme['c-border-background'] }]}>
      <TouchableOpacity testID="sonar-icon-expander" accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel={t('sonar_icon_title') + '，' + summary} onPress={() => { setOpen(!open) }}
        style={[styles.summary, { backgroundColor: theme['c-content-background'] }]}>
        <Image source={getApplicationIconArtwork(selected)} accessible={false} style={styles.preview} />
        <View style={styles.summaryText}>
          <Text size={15} style={styles.strong}>{t('sonar_icon_title')}</Text>
          <Text testID="sonar-icon-current" size={12}>{summary}</Text>
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={15} color={theme['c-font']} />
      </TouchableOpacity>

      <View style={[styles.shortcut, { borderColor: theme['c-border-background'], backgroundColor: theme['c-content-background'] }]}>
        <View style={styles.shortcutPreview}>
          <Image testID="sonar-icon-desktop-preview" source={getApplicationIconArtwork(selected)} accessible={false} style={styles.desktopArt} />
          <View style={styles.shortcutText}>
            <Text size={14} style={styles.strong}>{t('sonar_shortcut_heading')}</Text>
            <Text size={12}>{t('sonar_icon_launcher_note')}</Text>
          </View>
        </View>
        <TouchableOpacity testID="sonar-icon-desktop-shortcut" accessibilityRole="button"
          accessibilityState={{ disabled: shortcutDisabled, busy: desktop.busy }}
          disabled={shortcutDisabled} onPress={() => { void desktop.applyShortcut() }}
          style={[styles.shortcutAction, { backgroundColor: shortcutDisabled ? theme['c-content-background'] : theme['c-primary-dark-100'], borderColor: theme['c-primary-dark-100'] }]}>
          <Text testID="sonar-icon-desktop-action-label" size={14} style={styles.strong}
            color={shortcutDisabled ? theme['c-font'] : theme['c-content-background']}>
            {t(desktop.checkingPin ? 'sonar_shortcut_waiting' : desktop.availability === 'pinned' ? 'sonar_shortcut_update' : 'sonar_shortcut_add')}
          </Text>
        </TouchableOpacity>
        {shortcutStatus && <Text testID="sonar-icon-desktop-status" size={12} accessibilityLiveRegion="polite" style={styles.status}>{shortcutStatus}</Text>}
        {(desktop.availability === 'unsupported' || desktop.status === 'not_added') &&
          <Text testID="sonar-icon-desktop-fallback" size={12} style={styles.note}>{t('sonar_shortcut_fallback')}</Text>}
      </View>
      {open && <View style={styles.body}>
        <View testID="sonar-icon-choices-layout" onLayout={evt => { setWidth(evt.nativeEvent.layout.width) }}>
          <Text size={13} accessibilityRole="header" style={styles.groupTitle}>{t('sonar_icon_shape')}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('sonar_icon_shape')} style={styles.row}>
            {APPLICATION_ICONS.map(item => {
              const id = composeApplicationIconId(item.id, color.id)
              return <IconOption key={item.id} testID={'sonar-icon-shape-' + item.id}
                choice={id} label={item.id + ' ' + format(item)} active={shape.id === item.id} width={cell}
                onPress={() => { apply(id) }} />
            })}
          </View>
          <Text size={13} accessibilityRole="header" style={styles.groupTitle}>{t('sonar_icon_palette')}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('sonar_icon_palette')} style={styles.row}>
            {APPLICATION_ICON_COLORS.map(item => {
              const id = composeApplicationIconId(shape.id, item.id)
              return <IconOption key={item.id} testID={'sonar-icon-color-' + item.id}
                choice={id} label={paletteLabel(item)} active={color.id === item.id} width={cell}
                onPress={() => { apply(id) }} />
            })}
          </View>
          <TouchableOpacity testID="sonar-icon-restore" accessibilityRole="button"
            accessibilityState={{ disabled: selected === DEFAULT_APPLICATION_ICON }} disabled={selected === DEFAULT_APPLICATION_ICON}
            onPress={() => { apply(DEFAULT_APPLICATION_ICON) }}
            style={[styles.restore, { borderColor: theme['c-border-background'] }, selected === DEFAULT_APPLICATION_ICON && styles.disabled]}>
            <Text size={13}>{t('sonar_icon_restore')}</Text>
          </TouchableOpacity>
        </View>
      </View>}
    </View>
  )
})

const styles = StyleSheet.create({
  panel: { marginVertical: 8, borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  summary: { minHeight: 54, paddingHorizontal: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  preview: { width: 32, height: 32 },
  summaryText: { flex: 1, minWidth: 0, gap: 2 },
  strong: { fontWeight: '600' },
  body: { paddingHorizontal: 9, paddingBottom: 8 },
  groupTitle: { fontWeight: '600', marginTop: 8, marginBottom: 5 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: APPLICATION_ICON_GAP },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 6, paddingVertical: 4, borderWidth: 1, borderRadius: 6 },
  full: { width: '100%' },
  optionImage: { width: 24, height: 24 },
  optionText: { flex: 1, minWidth: 0 },
  restore: { alignSelf: 'flex-start', justifyContent: 'center', marginTop: 8, minHeight: 48, minWidth: 48, paddingHorizontal: 9, borderWidth: 1, borderRadius: 6 },
  disabled: { opacity: 0.58 },
  shortcut: { marginHorizontal: 9, marginTop: 3, marginBottom: 9, padding: 9, borderWidth: 1, borderRadius: 7 },
  shortcutPreview: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  desktopArt: { width: 38, height: 38 },
  shortcutText: { flex: 1, minWidth: 0, gap: 2 },
  shortcutAction: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 6, borderWidth: 1 },
  note: { marginTop: 4 },
  status: { marginTop: 6, fontWeight: '600' },
})
