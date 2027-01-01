// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import SubTitle from '../../components/SubTitle'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { TRY_QUALITYS_LIST } from '@/core/music/utils'

const qualities: LX.Quality[] = [...TRY_QUALITYS_LIST, '128k'].reverse() as LX.Quality[]

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const selected = useSettingValue('player.playQuality')
  const [expanded, setExpanded] = useState(false)
  const lang = useSettingValue('common.langId')
  const names = lang === 'en_us' ? ['Standard', 'High', 'Lossless', 'Hi-Res'] : lang === 'zh_tw' ? ['標準', '高品質', '無損', '高解析'] : ['标准', '高品质', '无损', '高解析']
  const formats = ['128 kbps', '320 kbps', 'FLAC', 'FLAC 24-bit']
  const describe = (quality: LX.Quality) => {
    const index = qualities.indexOf(quality)
    return index < 0 ? quality : names[index] + ' · ' + formats[index]
  }
  const title = t('setting_play_play_quality')
  const borderColor = theme['c-border-background']
  const backgroundColor = theme['c-content-background']
  const accent = theme['c-primary-font']

  return (
    <SubTitle title={title}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} · ${selected}`}
        accessibilityState={{ expanded }}
        onPress={() => { setExpanded(value => !value) }}
        style={[styles.row, styles.trigger, { backgroundColor, borderColor: expanded ? accent : borderColor }]}>
        <Text size={14} style={{ flex: 1 }}>{describe(selected)}</Text>
        <View style={[styles.arrowWell, { borderColor }]}>
          <View style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}><Icon name="chevron-right" size={13} color={accent} /></View>
        </View>
      </Pressable>
      {expanded ? <View accessibilityRole="radiogroup" accessibilityLabel={title} style={[styles.options, { backgroundColor, borderColor }]}>
        {qualities.map((quality, index) => {
          const active = quality === selected
          return <Pressable
            key={quality}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => {
              if (!active) updateSetting({ 'player.playQuality': quality })
              setExpanded(false)
            }}
            style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor }]}>
            <Text size={14} style={{ flex: 1, fontWeight: active ? '600' : '400' }}>{describe(quality)}</Text>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
              style={[styles.radio, { borderColor: active ? accent : borderColor }]}>
              {active && <View style={[styles.dot, { backgroundColor: accent }]} />}
            </View>
          </Pressable>
        })}
      </View> : null}
    </SubTitle>
  )
})

const styles = StyleSheet.create({
  row: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  trigger: { borderWidth: 1, borderRadius: 6 },
  arrowWell: { paddingLeft: 12, minHeight: 20, justifyContent: 'center', borderLeftWidth: StyleSheet.hairlineWidth },
  radio: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  options: { marginTop: 4, borderWidth: 1, borderRadius: 6, overflow: 'hidden' },
  dot: { width: 8, height: 8, borderRadius: 4 },
})
