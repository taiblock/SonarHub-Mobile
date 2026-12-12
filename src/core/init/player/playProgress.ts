// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { updateListMusics } from '@/core/list'
import { seekLyric } from '@/core/lyric'
import { setMaxplayTime, setNowPlayTime, setProgress as setTimes } from '@/core/player/progress'
import { setCurrentTime, getDuration, getPosition } from '@/plugins/player'
import { formatPlayTime2 } from '@/utils/common'
import { savePlayInfo } from '@/utils/data'
import { throttleBackgroundTimer } from '@/utils/tools'
import BackgroundTimer from 'react-native-background-timer'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { onScreenStateChange } from '@/utils/nativeModules/utils'
import { AppState } from 'react-native'

const delaySavePlayInfo = throttleBackgroundTimer(() => {
  void savePlayInfo({
    time: playerState.progress.nowPlayTime,
    maxTime: playerState.progress.maxPlayTime,
    listId: playerState.playMusicInfo.listId!,
    index: playerState.playInfo.playIndex,
  })
}, 2000)

export default () => {
  let updateTimeout: number | null = null
  let isScreenOn = true
  let positionRequest = 0
  let durationRequest: ReturnType<typeof getDuration> | null = null
  let seekRequest = 0
  let seeking = false

  const getCurrentTime = (syncLyrics = false) => {
    if (seeking || !playerState.isPlay) return
    const track = playerState.playMusicInfo
    const request = ++positionRequest
    void getPosition().then(position => {
      if (request !== positionRequest || track !== playerState.playMusicInfo || !playerState.isPlay) return
      if (!Number.isFinite(position) || position < 0) return
      setNowPlayTime(position)
      if (syncLyrics) seekLyric(position)
      if (settingState.setting['player.isSavePlayTime'] && !track.isTempPlay && isScreenOn) delaySavePlayInfo()
    }).catch(() => {
      // The player may be resetting. The next tick reads the current track.
    })
  }

  const getMaxTime = async() => {
    if (durationRequest) return
    const track = playerState.playMusicInfo
    const request = getDuration()
    durationRequest = request
    const duration = await request.catch(() => 0)
    if (request !== durationRequest) return
    durationRequest = null
    if (track !== playerState.playMusicInfo || !Number.isFinite(duration) || duration <= 0) return
    setMaxplayTime(duration)
    if (track.listId && track.musicInfo && 'source' in track.musicInfo && !track.musicInfo.interval) {
      void updateListMusics([{
        id: track.listId,
        musicInfo: { ...track.musicInfo, interval: formatPlayTime2(duration) },
      }])
    }
  }

  const clearUpdateTimeout = () => {
    positionRequest++
    if (updateTimeout == null) return
    BackgroundTimer.clearInterval(updateTimeout)
    updateTimeout = null
  }
  const startUpdateTimeout = (syncLyrics = false) => {
    clearUpdateTimeout()
    if (!isScreenOn || !playerState.isPlay) return
    updateTimeout = BackgroundTimer.setInterval(() => {
      // Some streams report zero until the first audio frames have loaded.
      if (!playerState.progress.maxPlayTime) void getMaxTime()
      getCurrentTime()
    }, 1000 / settingState.setting['player.playbackRate'])
    getCurrentTime(syncLyrics)
  }

  const setProgress = (time: number, maxTime?: number) => {
    if (!playerState.musicInfo.id || !Number.isFinite(time)) return
    const track = playerState.playMusicInfo
    const previous = playerState.progress.nowPlayTime
    const duration = maxTime ?? playerState.progress.maxPlayTime
    const position = Math.max(0, duration > 0 ? Math.min(time, duration) : time)
    const request = ++seekRequest
    positionRequest++
    seeking = true
    if (maxTime != null && Number.isFinite(maxTime)) setTimes(position, Math.max(0, maxTime))
    else setNowPlayTime(position)
    seekLyric(position)
    void setCurrentTime(position).catch(async() => {
      // Restored sessions can still have a placeholder track. Preserve their
      // saved position until a playable resource is attached.
      if (maxTime != null || request !== seekRequest || track !== playerState.playMusicInfo) return
      const actual = await getPosition().catch(() => previous)
      if (request !== seekRequest || track !== playerState.playMusicInfo) return
      const fallback = Number.isFinite(actual) && actual >= 0 ? actual : previous
      setNowPlayTime(fallback)
      seekLyric(fallback)
    }).finally(() => {
      if (request === seekRequest) seeking = false
    })
  }

  const handlePlay = () => {
    void getMaxTime()
    startUpdateTimeout()
  }
  const handlePause = () => {
    clearUpdateTimeout()
  }

  const cancelTrackUpdates = () => {
    clearUpdateTimeout()
    durationRequest = null
    seekRequest++
    seeking = false
  }

  const handleStop = () => {
    cancelTrackUpdates()
    setTimes(0, 0)
  }

  const handleSetPlayInfo = () => {
    cancelTrackUpdates()
    if (!playerState.playMusicInfo.isTempPlay) {
      void savePlayInfo({
        time: playerState.progress.nowPlayTime,
        maxTime: playerState.progress.maxPlayTime,
        listId: playerState.playMusicInfo.listId!,
        index: playerState.playInfo.playIndex,
      })
    }
  }

  const handleConfigUpdated: typeof global.state_event.configUpdated = (keys) => {
    if (keys.includes('player.playbackRate')) startUpdateTimeout()
  }

  const handleScreenStateChanged: Parameters<typeof onScreenStateChange>[0] = (state) => {
    isScreenOn = state == 'ON'
    if (isScreenOn) {
      if (playerState.isPlay) startUpdateTimeout(true)
    } else clearUpdateTimeout()
  }

  // 修复在某些设备上屏幕状态改变事件未触发导致的进度条未更新的问题
  AppState.addEventListener('change', (state) => {
    if (state === 'active') handleScreenStateChanged('ON')
  })

  global.app_event.on('play', handlePlay)
  global.app_event.on('pause', handlePause)
  global.app_event.on('stop', handleStop)
  global.app_event.on('error', cancelTrackUpdates)
  global.app_event.on('setProgress', setProgress)
  // global.app_event.on(eventPlayerNames.restorePlay, handleRestorePlay)
  global.app_event.on('musicToggled', handleSetPlayInfo)
  global.state_event.on('configUpdated', handleConfigUpdated)

  onScreenStateChange(handleScreenStateChanged)
}
