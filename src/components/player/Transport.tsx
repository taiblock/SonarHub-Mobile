import { memo, type ReactNode } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { Icon } from '@/components/common/Icon'
import { useIsPlay } from '@/store/player/hook'
import { useTheme } from '@/store/theme/hook'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import QueueButton from './QueueButton'

export default memo(({ compact = false, mode }: { compact?: boolean, mode?: ReactNode }) => {
  const theme = useTheme()
  const playing = useIsPlay()
  const t = useI18n()
  const toggle = { id: 'toggle', icon: playing ? 'pause' : 'play', label: playing ? t('pause') : t('play'), action: togglePlay }
  const controls = compact ? [toggle] : [
    { id: 'prev', icon: 'prevMusic', label: t('play_prev'), action: playPrev },
    toggle,
    { id: 'next', icon: 'nextMusic', label: t('play_next'), action: playNext },
  ]
  return (
    <View style={[styles.row, !compact && styles.full]}>
      {compact ? null : mode}
      {controls.map(({ id, icon, label, action }) => {
        const main = id === 'toggle'
        return (
          <TouchableOpacity key={id} accessibilityRole="button" accessibilityLabel={label}
            testID={(compact ? 'sonar-mini-' : 'sonar-full-') + id}
            activeOpacity={0.64} style={styles.target} onPress={() => { void action() }}>
            <View style={[styles.face, compact && styles.small, compact && { borderColor: theme['c-font-label'] }]}>
              <Icon name={icon} rawSize={compact ? 14 : main ? 28 : 19} color={theme['c-font']}
                style={main ? icon === 'play' ? styles.play : undefined : styles.skip} />
            </View>
          </TouchableOpacity>
        )
      })}
      <QueueButton compact={compact} />
    </View>
  )
})

const styles = createStyle({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  full: { width: '100%', justifyContent: 'space-between', paddingVertical: 8 },
  target: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  face: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  small: { width: 27, height: 27, borderRadius: 14, borderWidth: 1.2 },
  skip: { transform: [{ scaleY: 1.32 }] },
  play: { transform: [{ translateX: 1 }] },
})
