import type { ImageSourcePropType } from 'react-native'
import { DEFAULT_APPLICATION_ICON, normalizeApplicationIcon, type ApplicationIconId } from './applicationIcon'

// Metro requires static names. These ids only reference bundled images, never a path from settings.
/* eslint-disable @typescript-eslint/no-var-requires */
const artwork: Record<ApplicationIconId, ImageSourcePropType> = {
  '01': require('@/resources/images/applicationIcons/icon_01.png'),
  '01-A': require('@/resources/images/applicationIcons/icon_01_a.png'),
  '01-B': require('@/resources/images/applicationIcons/icon_01_b.png'),
  '01-C': require('@/resources/images/applicationIcons/icon_01_c.png'),
  '01-E': require('@/resources/images/applicationIcons/icon_01_e.png'),
  '02': require('@/resources/images/applicationIcons/icon_02.png'),
  '02-A': require('@/resources/images/applicationIcons/icon_02_a.png'),
  '02-B': require('@/resources/images/applicationIcons/icon_02_b.png'),
  '02-C': require('@/resources/images/applicationIcons/icon_02_c.png'),
  '02-E': require('@/resources/images/applicationIcons/icon_02_e.png'),
  '05': require('@/resources/images/applicationIcons/icon_05.png'),
  '05-A': require('@/resources/images/applicationIcons/icon_05_a.png'),
  '05-B': require('@/resources/images/applicationIcons/icon_05_b.png'),
  '05-C': require('@/resources/images/applicationIcons/icon_05_c.png'),
  '05-E': require('@/resources/images/applicationIcons/icon_05_e.png'),
  '11': require('@/resources/images/applicationIcons/icon_11.png'),
  '11-A': require('@/resources/images/applicationIcons/icon_11_a.png'),
  '11-B': require('@/resources/images/applicationIcons/icon_11_b.png'),
  '11-C': require('@/resources/images/applicationIcons/icon_11_c.png'),
  '11-E': require('@/resources/images/applicationIcons/icon_11_e.png'),
  '15': require('@/resources/images/applicationIcons/icon_15.png'),
  '15-A': require('@/resources/images/applicationIcons/icon_15_a.png'),
  '15-B': require('@/resources/images/applicationIcons/icon_15_b.png'),
  '15-C': require('@/resources/images/applicationIcons/icon_15_c.png'),
  '15-E': require('@/resources/images/applicationIcons/icon_15_e.png'),
}
/* eslint-enable @typescript-eslint/no-var-requires */
export const getApplicationIconArtwork = (value: unknown): ImageSourcePropType =>
  artwork[normalizeApplicationIcon(value)] ?? artwork[DEFAULT_APPLICATION_ICON]
