// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import Text from '@/components/common/Text'
import SettingsSearchField, { matchesSetting } from '../components/SettingsSearchField'
import { useI18n } from '@/lang'
import About from '../settings/About'
import Section from '../components/Section'
import Theme from '../settings/Theme'
import Source from '../settings/Basic/Source'
import ApplicationIconPicker from '../settings/Basic/ApplicationIconPicker'
import InterfaceDensity from '../settings/Basic/InterfaceDensity'
import AudioEffects from '../settings/Player/AudioEffects'
import PlayHighQuality from '../settings/Player/PlayHighQuality'
import PlaybackOptions from '../settings/Player/PlaybackOptions'
import Backup from '../settings/Backup'

// Keep hidden controls mounted: filtering must not reset expanded panels, slider drafts, or icon selections.
const Scope = ({ id, visible, children }: { id: string, visible: boolean, children: React.ReactNode }) => (
  <View testID={'setting-scope-' + id} style={{ display: visible ? 'flex' : 'none' }}
    accessibilityElementsHidden={!visible} importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}>{children}</View>
)

export default () => {
  const t = useI18n()
  const [query, setQuery] = useState('')
  const basic = t('setting_basic')
  const player = t('setting_player')
  const found = {
    icon: matchesSetting(query, [basic, t('sonar_icon_title'), t('sonar_shortcut_heading'), 'shortcut 桌面捷徑 快捷方式']),
    density: matchesSetting(query, [basic, t('setting_basic_font_size'), 'density spacing 密度 字号 字號 間距 间距']),
    theme: matchesSetting(query, [basic, t('setting_theme'), 'dark light 颜色 顏色 明暗 深色 浅色 淺色']),
    source: matchesSetting(query, [basic, t('user_api_title'), 'source import url 音源 导入 匯入']),
    quality: matchesSetting(query, [player, t('setting_play_play_quality'), 'quality FLAC Hi-Res 128k 320k 無損 无损 高品质']),
    effects: matchesSetting(query, [player, 'EQ equalizer audio effects bass 均衡器 音效 低音']),
    options: matchesSetting(query, [player, t('setting_player_save_play_time'), t('setting_play_show_translation'),
      '缓存 快取 歌词 歌詞 翻译 翻譯 cache lyrics notification 音频焦点 通知']),
    backup: matchesSetting(query, [t('setting_backup'), 'backup restore import export 备份 匯出 导出 恢复']),
    about: matchesSetting(query, [t('setting_about'), 'version 版本 about']),
  }
  return <ScrollView testID="sonar-portrait-settings" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, paddingBottom: 24 }}>
    <SettingsSearchField value={query} onChange={setQuery} />
    {!Object.values(found).some(Boolean) && <Text testID="sonar-settings-no-match" accessibilityLiveRegion="polite" size={14}>{t('sonar_settings_no_match')}</Text>}
    <Scope id="basic" visible={found.icon || found.density || found.theme || found.source}>
      <Section title={basic}>
        <Scope id="icon" visible={found.icon}><ApplicationIconPicker /></Scope>
        <Scope id="density" visible={found.density}><InterfaceDensity /></Scope>
        <Scope id="theme" visible={found.theme}><Theme /></Scope>
        <Scope id="source" visible={found.source}><Source /></Scope>
      </Section>
    </Scope>
    <Scope id="player" visible={found.quality || found.effects || found.options}>
      <Section title={player}>
        <Scope id="quality" visible={found.quality}><PlayHighQuality /></Scope>
        <Scope id="effects" visible={found.effects}><AudioEffects /></Scope>
        <Scope id="options" visible={found.options}><PlaybackOptions /></Scope>
      </Section>
    </Scope>
    <Scope id="backup" visible={found.backup}><Backup /></Scope>
    <Scope id="about" visible={found.about}><About /></Scope>
  </ScrollView>
}
