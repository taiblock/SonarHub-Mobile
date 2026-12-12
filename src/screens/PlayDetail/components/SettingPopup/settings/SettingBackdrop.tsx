import { useRef, useState } from 'react'
import { View, TouchableOpacity, Switch, StyleSheet } from 'react-native'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useUnmounted } from '@/utils/hooks'
import { updateSetting } from '@/core/common'
import { toast } from '@/utils/tools'
import { chooseArtwork, discardArtwork, isArtwork } from '../../playerBackdrop'

export default () => {
  const t = useI18n()
  const theme = useTheme()
  const background = useSettingValue('playDetail.background')
  const motion = useSettingValue('playDetail.motion')
  const active = isArtwork(background) ? 'custom' : background === 'solid' ? 'solid' : 'cover'
  const [busy, setBusy] = useState(false)
  const picking = useRef(false)
  const gone = useUnmounted()

  const choose = async(mode: 'cover' | 'solid' | 'custom') => {
    if (picking.current || (mode !== 'custom' && active === mode)) return
    picking.current = true
    setBusy(true)
    try {
      const name = mode === 'custom' ? await chooseArtwork() : mode
      if (!name) return
      if (gone.current) {
        discardArtwork(name)
        return
      }
      updateSetting({ 'playDetail.background': name })
      if (background !== name) discardArtwork(background)
    } catch {
      if (!gone.current) toast(t('play_detail_bg_error'), 'long')
    } finally {
      picking.current = false
      if (!gone.current) setBusy(false)
    }
  }
  return (
    <View style={styles.container}>
      <Text size={14}>{t('play_detail_bg_title')}</Text>
      <View style={styles.options}>
        {(['cover', 'solid', 'custom'] as const).map(mode => {
          const selected = mode === active
          const label = t(mode === 'custom' && selected ? 'play_detail_bg_replace' : `play_detail_bg_${mode}`)
          return (
            <TouchableOpacity key={mode} style={styles.target} disabled={busy}
              testID={'sonar-bg-' + mode} accessibilityRole="button" accessibilityLabel={label}
              accessibilityState={{ selected, disabled: busy }} onPress={() => { void choose(mode) }}>
              <View style={[styles.option, { backgroundColor: selected ? theme['c-font'] : theme['c-primary-alpha-900'] }]}>
                <Text size={13} numberOfLines={1} color={selected ? theme['c-content-background'] : theme['c-font']}>{label}</Text>
              </View>
            </TouchableOpacity>
          )
        })}
      </View>
      <View style={styles.motion}>
        <Text size={14}>{t('play_detail_motion')}</Text>
        <Switch testID="sonar-player-motion" accessibilityLabel={t('play_detail_motion')} value={motion}
          onValueChange={value => { updateSetting({ 'playDetail.motion': value }) }} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { paddingTop: 7, paddingHorizontal: 15, paddingBottom: 3 },
  options: { flexDirection: 'row', gap: 7, marginTop: 3 },
  target: { flex: 1, minHeight: 44, justifyContent: 'center' },
  option: { minHeight: 32, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  motion: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
})
