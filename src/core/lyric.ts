// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import {
  play as lrcPlay,
  setLyric as lrcSetLyric,
  pause as lrcPause,
  seekPaused,
  setPlaybackRate as lrcSetPlaybackRate,
  toggleTranslation as lrcToggleTranslation,
  toggleRoma as lrcToggleRoma,
  init as lrcInit,
} from '@/plugins/lyric'
import {
  playDesktopLyric,
  setDesktopLyric,
  pauseDesktopLyric,
  setDesktopLyricPlaybackRate,
  toggleDesktopLyricTranslation,
  toggleDesktopLyricRoma,
} from '@/core/desktopLyric'
import { getPosition } from '@/plugins/player'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { updateNowPlayingTitles } from '@/plugins/player/utils'

// A native position read may resolve after a seek, pause or track change.
let positionRequest = 0

/**
 * init lyric
 */
export const init = async() => {
  return lrcInit()
}

/**
 * set lyric
 * @param lyric lyric str
 * @param translation lyric translation
 */
const handleSetLyric = async(lyric: string, translation = '', romalrc = '') => {
  positionRequest++
  const track = playerState.playMusicInfo
  lrcSetLyric(lyric, translation, romalrc)
  await setDesktopLyric(lyric, translation, romalrc)
  if (track === playerState.playMusicInfo && settingState.setting['player.isShowBluetoothFullLyric']) {
    void updateNowPlayingTitles({
      lyric,
    })
  }
}

/**
 * play lyric
 * @param time play time
 */
export const handlePlay = (time: number) => {
  lrcPlay(time)
  void playDesktopLyric(time)
}

/**
 * pause lyric
 */
export const pause = () => {
  positionRequest++
  lrcPause()
  void pauseDesktopLyric()
}

/**
 * stop lyric
 */
export const stop = () => {
  void handleSetLyric('')
}

/**
 * set playback rate
 * @param playbackRate playback rate
 */
export const setPlaybackRate = async(playbackRate: number) => {
  lrcSetPlaybackRate(playbackRate)
  await setDesktopLyricPlaybackRate(playbackRate)
  if (playerState.isPlay) play()
}

/**
 * toggle show translation
 * @param isShowTranslation is show translation
 */
export const toggleTranslation = async(isShowTranslation: boolean) => {
  lrcToggleTranslation(isShowTranslation)
  await toggleDesktopLyricTranslation(isShowTranslation)
  syncLyric()
}

/**
 * toggle show roma lyric
 * @param isShowLyricRoma is show roma lyric
 */
export const toggleRoma = async(isShowLyricRoma: boolean) => {
  lrcToggleRoma(isShowLyricRoma)
  await toggleDesktopLyricRoma(isShowLyricRoma)
  syncLyric()
}

export const play = () => {
  const track = playerState.playMusicInfo
  const request = ++positionRequest
  void getPosition().then(position => {
    if (request !== positionRequest || track !== playerState.playMusicInfo || !playerState.isPlay) return
    if (Number.isFinite(position) && position >= 0) handlePlay(position * 1000)
  }).catch(() => {
    if (request === positionRequest && track === playerState.playMusicInfo && playerState.isPlay) {
      handlePlay(playerState.progress.nowPlayTime * 1000)
    }
  })
}

export const seekLyric = (position: number) => {
  positionRequest++
  if (playerState.isPlay) handlePlay(position * 1000)
  else seekPaused(position * 1000)
}

const syncLyric = () => {
  if (playerState.isPlay) play()
  else if (playerState.musicInfo.id) seekLyric(playerState.progress.nowPlayTime)
}

export const setLyric = async() => {
  if (!playerState.musicInfo.id) return
  const track = playerState.playMusicInfo
  if (playerState.musicInfo.lrc) {
    let tlrc = ''
    let rlrc = ''
    if (playerState.musicInfo.tlrc) tlrc = playerState.musicInfo.tlrc
    if (playerState.musicInfo.rlrc) rlrc = playerState.musicInfo.rlrc
    await handleSetLyric(playerState.musicInfo.lrc, tlrc, rlrc)
  } else {
    await handleSetLyric('')
  }

  if (track === playerState.playMusicInfo) syncLyric()
}
