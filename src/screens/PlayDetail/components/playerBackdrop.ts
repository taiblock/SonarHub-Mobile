import { NativeModules } from 'react-native'

interface Picker {
  directory: string
  pick: () => Promise<string | null>
  release: (name: string) => void
}

const picker = NativeModules.SonarPlayerBackdrop as Picker | undefined
const custom = /^art-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.jpg$/

export const isArtwork = (name: string) => typeof name === 'string' && custom.test(name)
export const discardArtwork = (name: string) => {
  if (isArtwork(name)) picker?.release(name)
}

export const chooseArtwork = async() => {
  if (!picker?.directory) throw new Error('Image picker unavailable')
  const name = await picker.pick()
  if (name != null && !isArtwork(name)) throw new Error('Invalid image reference')
  return name
}

// Backups and imported settings may contain arbitrary strings. Never use them
// as paths or URLs; only this app's picker can supply a valid artwork token.
export const resolveBackdrop = (setting: string, cover: string | number | null | undefined) => {
  if (setting === 'solid') return null
  if (isArtwork(setting) && picker?.directory) return 'file://' + picker.directory + '/' + setting
  if (!cover) return null
  if (typeof cover === 'number') return cover
  return cover.startsWith('/') ? 'file://' + cover : cover
}
