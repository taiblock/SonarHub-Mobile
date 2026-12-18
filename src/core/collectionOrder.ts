import { MUSIC_TOGGLE_MODE } from '@/config/constant'
import { updateSetting } from '@/core/common'
import settingState from '@/store/setting/state'

export const COLLECTION_PLAY_CHOICES = [
  { action: 'list', label: 'play_list_order', icon: 'list-order' },
  { action: 'random', label: 'play_list_random', icon: 'list-random' },
  { action: 'listLoop', label: 'play_list_loop', icon: 'list-loop' },
  { action: 'singleLoop', label: 'play_single_loop', icon: 'single-loop' },
] as const

type PlaybackMode = LX.AppSetting['player.togglePlayMethod']
export type CollectionPlayMode = typeof COLLECTION_PLAY_CHOICES[number]['action']
export type CollectionPlaybackSelection = CollectionPlayMode | 'current'

export const describePlaybackMode = (mode: PlaybackMode) =>
  COLLECTION_PLAY_CHOICES.find(choice => choice.action === mode) ?? { icon: 'single', label: 'play_single' } as const

export const nextCollectionPlaybackMode = (mode: PlaybackMode) => {
  const index = COLLECTION_PLAY_CHOICES.findIndex(choice => choice.action === mode)
  // An existing "do not advance" preference remains intact until the user actually taps.
  return COLLECTION_PLAY_CHOICES[(index + 1) % COLLECTION_PLAY_CHOICES.length]
}

export const currentCollectionPlaybackMode = (): CollectionPlayMode => {
  const mode = settingState.setting['player.togglePlayMethod']
  return mode === 'none' ? 'list' : mode
}

export const setCollectionPlaybackMode = (mode: CollectionPlayMode) => {
  if (settingState.setting['player.togglePlayMethod'] !== mode) updateSetting({ 'player.togglePlayMethod': mode })
}

let userModeRevision = 0
export const getUserPlaybackModeRevision = () => userModeRevision

export const cycleCollectionPlaybackMode = () => {
  // Read the store at press time; two taps before React renders must still advance twice.
  const { action } = nextCollectionPlaybackMode(settingState.setting['player.togglePlayMethod'])
  userModeRevision++
  setCollectionPlaybackMode(action)
}

export const setOrderedPlayback = () => {
  setCollectionPlaybackMode(MUSIC_TOGGLE_MODE.list)
}
