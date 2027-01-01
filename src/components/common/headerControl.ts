import type { TextStyle, ViewStyle } from 'react-native'

const makeDensity = (mode: LX.AppSetting['common.interfaceDensity'], fontSize: number, visualHeight: number, gap: number) => {
  const touchHeight = 44
  const inset = (touchHeight - visualHeight) / 2
  const frame = { position: 'absolute', left: 0, right: 0, top: inset, bottom: inset, borderRadius: 6 } as const satisfies ViewStyle
  return {
    mode,
    touchHeight,
    visualHeight,
    radius: frame.borderRadius,
    sheetRadius: 10,
    fontSize,
    titleSize: fontSize + 2,
    gap,
    railGap: gap + 2,
    pageInset: gap + 6,
    sectionGap: gap * 2,
    tabGap: (gap - 4) / 2,
    tabPadding: 2 + gap / 2,
    frame,
  } as const
}
const compact = makeDensity('compact', 13, 32, 6)
const standard = makeDensity('standard', 14, 36, 8)
const relaxed = makeDensity('relaxed', 15, 40, 10)
export const densityFor = (mode: unknown) => mode === 'relaxed' ? relaxed : mode === 'standard' ? standard : compact
export const headerControlMetrics = compact
export const headerControlFrame = compact.frame
export const shortSourceLabel = (name: string) => name.replace(/(?:音乐|音樂|\s+music)$/i, '').trimEnd() || name

export const headerControlSurface = (theme: Record<'c-primary-input-background' | 'c-border-background' | 'c-font', string>, selected = false): ViewStyle => ({
  backgroundColor: theme['c-primary-input-background'],
  borderColor: selected ? theme['c-font'] : theme['c-border-background'],
  borderWidth: selected ? 1.5 : 1,
})

export const tabularNumerals: TextStyle = { fontVariant: ['tabular-nums'] }

// Measure the available card rail, not the whole screen: landscape shares its width with the player.
export const layoutMetricColumns = (width: number, fontScale: number, gap: number): 1 | 2 | 4 => {
  const minCard = 92 * Math.max(fontScale, 1)
  if (width >= minCard * 4 + gap * 3) return 4
  return !width || width >= minCard * 2 + gap ? 2 : 1
}