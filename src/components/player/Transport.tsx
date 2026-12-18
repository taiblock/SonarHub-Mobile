import { memo, type ReactNode } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Icon } from '@/components/common/Icon'
import PlaybackModeButton from '@/components/common/PlaybackModeButton'
import CompactTransportButton from '@/components/common/CompactTransportButton'
import { useIsPlay, usePlayMusicInfo } from '@/store/player/hook'
import { useTheme } from '@/store/theme/hook'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import QueueButton from './QueueButton'

export default memo(({ compact = false, mode }: { compact?: boolean, mode?: ReactNode }) => {
  const theme = useTheme()
  const playing = useIsPlay()
  const canToggle = !!usePlayMusicInfo().musicInfo
  const t = useI18n()
  const toggle = { id: 'toggle', icon: playing ? 'pause' : 'play', label: playing ? t('pause') : t('play'), action: togglePlay }
  if (compact) {
    return (
      <View style={[styles.row, styles.mini]}>
        <PlaybackModeButton variant="compact" />
        <CompactTransportButton testID="sonar-mini-toggle" label={toggle.label} icon={toggle.icon}
          disabled={!canToggle} onPress={() => { if (canToggle) void toggle.action() }} />
        <QueueButton compact />
      </View>
    )
  }
  const controls = [
    { id: 'prev', icon: 'prevMusic', label: t('play_prev'), action: playPrev },
    toggle,
    { id: 'next', icon: 'nextMusic', label: t('play_next'), action: playNext },
  ]
  return (
    <View style={[styles.row, styles.full]}>
      {mode}
      {controls.map(({ id, icon, label, action }) => {
        const main = id === 'toggle'
        return (
          <TouchableOpacity key={id} accessibilityRole="button" accessibilityLabel={label}
            testID={'sonar-full-' + id}
            disabled={main && !canToggle} accessibilityState={{ disabled: main && !canToggle }}
            activeOpacity={0.64} style={styles.target} onPress={() => { if (!main || canToggle) void action() }}>
            <View style={main ? [styles.face, styles.primaryFace, { backgroundColor: theme['c-font'], opacity: canToggle ? 1 : 0.35 }] : styles.face}>
              <Icon name={icon} rawSize={main ? 28 : 19} color={main ? theme['c-content-background'] : theme['c-font']}
                style={main ? icon === 'play' ? styles.play : undefined : styles.skip} />
            </View>
          </TouchableOpacity>
        )
      })}
      <QueueButton />
    </View>
  )
})

const styles = createStyle({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  full: { width: '100%', justifyContent: 'space-between', flexWrap: 'wrap', paddingVertical: 8 },
  target: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  face: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  primaryFace: { width: 40, height: 40, borderRadius: 20 },
  mini: { flexShrink: 0 },
  skip: { transform: [{ scaleY: 1.32 }] },
  play: { transform: [{ translateX: 1 }] },
})
