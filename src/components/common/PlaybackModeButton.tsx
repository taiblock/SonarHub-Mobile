import Button from './Button'
import CompactTransportButton from './CompactTransportButton'
import { Icon } from './Icon'
import Text from './Text'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { createStyle } from '@/utils/tools'
import { cycleCollectionPlaybackMode, describePlaybackMode, nextCollectionPlaybackMode } from '@/core/collectionOrder'

export default function PlaybackModeButton({ disabled, variant = 'inline' }: {
  disabled?: boolean
  variant?: 'inline' | 'transport' | 'compact'
}) {
  const t = useI18n()
  const theme = useTheme()
  const mode = useSettingValue('player.togglePlayMethod')
  const active = describePlaybackMode(mode)
  const next = nextCollectionPlaybackMode(mode)
  const stacked = variant === 'transport'
  const nextHint = t('play_cycle_next_hint', { mode: t(next.label) })
  const toggle = () => { if (!disabled) cycleCollectionPlaybackMode() }
  if (variant === 'compact') {
    return <CompactTransportButton testID="sonar-mini-mode" label={t('play_detail_mode')}
      value={t(active.label)} hint={nextHint} icon={active.icon} disabled={disabled} onPress={toggle} />
  }

  return (
    <Button accessibilityRole="button" accessibilityLabel={t('play_detail_mode')}
      accessibilityState={{ disabled: !!disabled }}
      accessibilityValue={{ text: t(active.label) }}
      accessibilityHint={nextHint}
      testID={stacked ? 'sonar-full-mode' : 'sonar-collection-mode'}
      disabled={disabled} style={[styles.button, stacked ? styles.stacked : styles.inline, touchTarget]}
      onPress={toggle}>
      <Icon name={active.icon} rawSize={stacked ? 21 : 15} color={theme['c-font']} />
      <Text size={stacked ? 10 : 11} numberOfLines={stacked ? 2 : 1} style={styles.label}>{t(active.label)}</Text>
    </Button>
  )
}

const touchTarget = { minWidth: 48, minHeight: 48, flexShrink: 0 } as const

const styles = createStyle({
  button: { alignItems: 'center', justifyContent: 'center' },
  inline: { flexDirection: 'row', paddingHorizontal: 5, gap: 3, maxWidth: 118 },
  stacked: { flexDirection: 'column', width: 64, gap: 1, paddingHorizontal: 2 },
  label: { flexShrink: 1, textAlign: 'center' },
})
