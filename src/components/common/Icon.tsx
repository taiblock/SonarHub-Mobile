// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo, type ComponentProps } from 'react'
import type { StyleProp, TextStyle } from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { scaleSizeW } from '@/utils/pixelRatio'
import { useTextShadow, useTheme } from '@/store/theme/hook'

// Preserve existing call-site names; render through the same packaged font as the bottom bar.
export const iconNames: Readonly<Record<string, string>> = {
  share: 'share-variant',
  full_stop: 'circle-small',
  'sd-card': 'sd',
  help: 'help-circle-outline',
  'checkbox-blank-outline': 'checkbox-blank-outline',
  'checkbox-marked': 'checkbox-marked',
  'minus-box': 'minus-box',
  home: 'home',
  menu: 'menu',
  'chevron-left': 'chevron-left',
  'chevron-right': 'chevron-right',
  'back-2': 'arrow-left',
  remove: 'delete-outline',
  'chevron-left-2': 'chevron-left',
  'chevron-right-2': 'chevron-right',
  slider: 'tune',
  'lyric-off': 'subtitles-outline',
  'lyric-on': 'subtitles',
  comment: 'comment-text-outline',
  'playback-rate': 'speedometer',
  'volume-mute': 'volume-mute',
  'volume-off': 'volume-off',
  'volume-low': 'volume-low',
  'volume-medium': 'volume-medium',
  'volume-higt': 'volume-high',
  eraser: 'eraser',
  available_updates: 'update',
  music_time: 'music-note-eighth',
  'list-loop': 'repeat',
  'list-random': 'shuffle',
  'list-order': 'playlist-play',
  'single-loop': 'repeat-once',
  single: 'music-note',
  'play-outline': 'play-outline',
  exit2: 'exit-to-app',
  exit: 'logout',
  logo: 'waveform',
  add_folder: 'folder-plus-outline',
  'thumbs-up': 'thumb-up-outline',
  'add-music': 'playlist-plus',
  'dots-vertical': 'dots-vertical',
  close: 'close',
  pause: 'pause',
  play: 'play',
  prevMusic: 'skip-previous',
  nextMusic: 'skip-next',
  setting: 'cog-outline',
  'download-2': 'download-outline',
  love: 'heart',
  leaderboard: 'chart-bar',
  album: 'album',
  'search-2': 'magnify',
}

// The vector-icons type package pins an older RN TextStyle; keep that boundary local.
type GlyphProps = ComponentProps<typeof MaterialCommunityIcons>
interface IconProps extends Omit<GlyphProps, 'style'> {
  style?: StyleProp<TextStyle>
  rawSize?: number
}

export const Icon = memo(({ name, size = 15, rawSize, color, style, ...props }: IconProps) => {
  const theme = useTheme()
  const textShadow = useTextShadow()
  const newStyle: StyleProp<TextStyle> = textShadow ? [{
    textShadowColor: theme['c-primary-dark-300-alpha-800'],
    textShadowOffset: { width: 0.2, height: 0.2 },
    textShadowRadius: 2,
  }, style] : style
  return (
    <MaterialCommunityIcons
      name={iconNames[name] ?? name}
      size={rawSize ?? scaleSizeW(size)}
      color={color ?? theme['c-font']}
      style={newStyle as GlyphProps['style']}
      {...props}
    />
  )
})
