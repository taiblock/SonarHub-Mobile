import { buildActiveThemeColors } from '@/theme/themes'
import themes from '@/theme/themes/themes'

// A complete local dark palette keeps the settings sheet, status bar and
// nested controls in sync. Never change the app theme or its stored defaults.
let night: LX.ActiveTheme | undefined
const dark = (theme: LX.ActiveTheme) => {
  if (theme.isDark) return theme
  const preset = themes.find(item => item.id === 'black')
  if (!preset) return theme
  night ??= buildActiveThemeColors({ ...preset, config: { ...preset.config, extInfo: { ...preset.config.extInfo, 'bg-image': '' } } })
  return night
}

export const stagePalette = (theme: LX.ActiveTheme, ambient: boolean, reading: boolean): LX.ActiveTheme => {
  const base = ambient && !reading ? dark(theme) : theme
  return {
    ...base,
    'c-font': base.isDark ? '#FFFAF6' : '#15191E',
    'c-font-label': base.isDark ? (ambient && !reading ? '#D5C8C0' : '#D7DFE7') : '#4F5864',
    'c-primary-font-active': base.isDark ? '#FAE7DA' : '#1B3944',
    'c-content-background': base.isDark ? '#1D1C20' : '#FFFFFF',
  }
}
