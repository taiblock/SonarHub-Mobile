import { useMemo, useState, type ReactNode } from 'react'
import { Image, View, StyleSheet } from 'react-native'
import { defaultHeaders } from '@/components/common/Image'
import SizeView from '@/components/SizeView'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { ThemeContext } from '@/store/theme/state'
import { isArtwork, resolveBackdrop } from './playerBackdrop'
import { stagePalette } from './stagePalette'

export default ({ children, reading = false }: { children: ReactNode, reading?: boolean }) => {
  const theme = useTheme()
  const setting = useSettingValue('playDetail.background')
  const { pic } = usePlayerMusicInfo()
  const [failedCover, setFailedCover] = useState<string | number | null>(null)
  const [failedCustom, setFailedCustom] = useState<string | null>(null)
  // A missing private copy and a broken cover may fail together. Keep their
  // failure states independent so they cannot retry one another indefinitely.
  const custom = isArtwork(setting) && setting !== failedCustom
  const url = resolveBackdrop(setting === failedCustom ? 'cover' : setting, pic)
  const ambient = !custom && setting !== 'solid'
  const palette = useMemo(() => stagePalette(theme, ambient, reading), [theme, ambient, reading])
  const paper = palette['c-content-background']
  const base = ambient && !reading && palette.isDark ? '#302522' : paper
  const overlay = palette.isDark
    ? ambient ? 'rgba(34,23,22,0.78)' : 'rgba(10,14,23,0.76)'
    : 'rgba(250,251,254,0.82)'
  return (
    <ThemeContext.Provider value={palette}>
      <SizeView />
      <View testID="sonar-stage-background" style={[styles.frame, { backgroundColor: base }]}>
        {url && url !== failedCover
          ? <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
              <Image accessible={false} key={String(url)} style={StyleSheet.absoluteFill} resizeMode="cover" resizeMethod="resize"
                source={typeof url === 'number' ? url : /^https?:/i.test(url) ? { uri: url, headers: defaultHeaders } : { uri: url }}
                blurRadius={custom ? 0 : 14} fadeDuration={0} onError={() => {
                  if (custom) setFailedCustom(setting)
                  else setFailedCover(url)
                }} />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: reading ? paper : overlay }]} />
            </View>
          : null}
        {children}
      </View>
    </ThemeContext.Provider>
  )
}

const styles = StyleSheet.create({ frame: { flex: 1, overflow: 'hidden' } })
