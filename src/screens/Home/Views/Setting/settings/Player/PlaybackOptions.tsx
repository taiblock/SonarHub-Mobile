import { memo, useState } from 'react'
import { Pressable, StyleSheet, Switch, View } from 'react-native'
import { updateSetting } from '@/core/common'
import { toggleTranslation, toggleRoma } from '@/core/lyric'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { toast } from '@/utils/tools'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'

const sizes = ['0', '256', '512', '1024', '2048']
const labels = {
  zh_cn: { more: '更多播放设置', next: '切歌后生效', offload: '更省电，但会停用音效。重启后生效。', lyric: '已保存，歌词未能即时刷新。', cache: '播放缓存上限', off: '关闭' },
  zh_tw: { more: '更多播放設定', next: '切歌後生效', offload: '更省電，但會停用音效。重新啟動後生效。', lyric: '已儲存，歌詞未能即時重新整理。', cache: '播放快取上限', off: '關閉' },
  en_us: { more: 'More playback settings', next: 'Applies to the next track', offload: 'May save power. Disables EQ after restart.', lyric: 'Saved. Could not refresh lyrics immediately.', cache: 'Playback cache limit', off: 'Off' },
} as const

type Key = 'player.isSavePlayTime' | 'player.startupAutoPlay' | 'player.isShowLyricTranslation'
| 'player.isShowLyricRoma' | 'player.isShowNotificationImage' | 'player.isHandleAudioFocus' | 'player.isEnableAudioOffload'

const Toggle = memo(({ setting, label, hint, notify }: {
  setting: Key
  label: string
  hint?: string
  notify?: (value: boolean) => void
}) => {
  const value = useSettingValue(setting)
  const theme = useTheme()
  const press = () => {
    updateSetting({ [setting]: !value })
    notify?.(!value)
  }
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityHint={hint}
    accessibilityState={{ checked: value }} style={styles.row} onPress={press}>
    <View style={styles.label}>
      <Text size={14}>{label}</Text>
      {hint ? <Text style={styles.hint} color={theme['c-font']} size={12}>{hint}</Text> : null}
    </View>
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <Switch value={value} trackColor={{ false: theme['c-500'], true: theme['c-primary'] }} thumbColor={theme['c-content-background']} />
    </View>
  </Pressable>
})

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const [more, setMore] = useState(false)
  const lang = useSettingValue('common.langId')
  const local = lang === 'en_us' ? labels.en_us : lang === 'zh_tw' ? labels.zh_tw : labels.zh_cn
  const cacheSize = useSettingValue('player.cacheSize') || '0'
  const options = sizes.includes(cacheSize) ? sizes : [...sizes, cacheSize]
  const cacheLabel = (value: string) => value === '0' ? local.off : value === '1024' ? '1 GiB' : value === '2048' ? '2 GiB' : value + ' MiB'
  const borderColor = theme['c-border-background']
  const accent = theme['c-primary-font']
  const restart = t('setting_play_handle_audio_focus_tip')
  const lyricError = () => { toast(local.lyric) }
  return <View>
    <Toggle setting="player.isSavePlayTime" label={t('setting_player_save_play_time')} />
    <Toggle setting="player.isShowLyricTranslation" label={t('setting_play_show_translation')}
      notify={value => { void toggleTranslation(value).catch(lyricError) }} />
    <Toggle setting="player.isShowLyricRoma" label={t('setting_play_show_roma')}
      notify={value => { void toggleRoma(value).catch(lyricError) }} />
    <Pressable accessibilityRole="button" accessibilityLabel={local.more} accessibilityState={{ expanded: more }}
      style={[styles.row, styles.more, { borderColor }]} onPress={() => { setMore(value => !value) }}>
      <Text style={styles.label} size={14} color={theme['c-font']}>{local.more}</Text>
      <View style={{ transform: [{ rotate: more ? '-90deg' : '90deg' }] }}>
        <Icon name="chevron-right" size={13} color={accent} />
      </View>
    </Pressable>
    {more ? <View>
      <Toggle setting="player.startupAutoPlay" label={t('setting_basic_startup_auto_play')} />
      <Toggle setting="player.isShowNotificationImage" label={t('setting_play_show_notification_image')} hint={local.next} />
      <Toggle setting="player.isHandleAudioFocus" label={t('setting_play_handle_audio_focus')} hint={restart} />
      <Toggle setting="player.isEnableAudioOffload" label={t('setting_play_audio_offload')} hint={local.offload} />
      <View style={[styles.cache, { borderColor }]}>
        <Text size={14}>{local.cache}</Text>
        <Text size={12} style={styles.hint}>{restart}</Text>
        <View style={styles.choices}>
          {options.map(value => {
            const selected = value === cacheSize
            return <Pressable key={value} accessibilityRole="radio" accessibilityLabel={cacheLabel(value)} accessibilityState={{ checked: selected }}
              style={styles.choice} onPress={() => {
                if (selected) return
                updateSetting({ 'player.cacheSize': value })
                toast(t('setting_play_cache_size_save_tip'))
              }}>
              <View style={[styles.cell, { borderColor: selected ? accent : borderColor, backgroundColor: selected ? theme['c-primary-input-background'] : theme['c-content-background'] }]}>
                <Text size={13} color={theme['c-font']} style={{ fontWeight: selected ? '600' : '400' }}>{cacheLabel(value)}</Text>
              </View>
            </Pressable>
          })}
        </View>
      </View>
    </View> : null}
  </View>
})

const styles = StyleSheet.create({
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  label: { flex: 1, minWidth: 0 },
  hint: { opacity: 0.75, marginTop: 3 },
  more: { marginTop: 5, paddingRight: 11, borderTopWidth: StyleSheet.hairlineWidth },
  cache: { marginTop: 8, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  choices: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3, marginTop: 5 },
  choice: { minHeight: 44, width: '33.333%', padding: 3 },
  cell: { flex: 1, minHeight: 38, padding: 3, justifyContent: 'center', alignItems: 'center', borderRadius: 8, borderWidth: 1 },
})
