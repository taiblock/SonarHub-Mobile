// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useEffect, useState, useRef } from 'react'
import TrackPlayer, { State, Event } from 'react-native-track-player'

/** Get current playback state and subsequent updatates  */
export const usePlaybackState = () => {
  const [state, setState] = useState(State.None)

  useEffect(() => {
    async function setPlayerState() {
      const playerState = await TrackPlayer.getState()
      setState(playerState)
    }

    void setPlayerState()

    const sub = TrackPlayer.addEventListener(Event.PlaybackState, data => {
      setState(data.state as State)
    })

    return () => { sub.remove() }
  }, [])

  return state
}

/**
 * Attaches a handler to the given TrackPlayer events and performs cleanup on unmount
 * @param events - TrackPlayer events to subscribe to
 * @param handler - callback invoked when the event fires
 */
// export const useTrackPlayerEvents = (events, handler) => {
//   const savedHandler = useRef()

//   useEffect(() => {
//     savedHandler.current = handler
//   }, [handler])

//   useEffect(() => {
//     // eslint-disable-next-line no-undef
//     if (__DEV__) {
//       const allowedTypes = Object.values(Event)
//       const invalidTypes = events.filter(type => !allowedTypes.includes(type))
//       if (invalidTypes.length) {
//         console.warn(
//           'One or more of the events provided to useTrackPlayerEvents is ' +
//             `not a valid TrackPlayer event: ${invalidTypes.join("', '")}. ` +
//             'A list of available events can be found at ' +
//             'https://react-native-kit.github.io/react-native-track-player/documentation/#events',
//         )
//       }
//     }

//     const subs = events.map(event =>
//       TrackPlayer.addEventListener(event, payload => savedHandler.current({ ...payload, type: event })),
//     )

//     return () => subs.forEach(sub => sub.remove())
//   }, [events])
// }

const pollTrackPlayerStates = [
  State.Playing,
  State.Buffering,
] as const
/**
 * Poll for track progress for the given interval (in miliseconds)
 * @param updateInterval - ms interval
 */
export function useProgress(updateInterval: number) {
  const [state, setState] = useState({ position: 0, duration: 0, buffered: 0 })
  const playerState = usePlaybackState()
  const stateRef = useRef(state)
  const isUnmountedRef = useRef(true)
  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

  const getProgress = async() => {
    const [position, duration, buffered] = await Promise.all([
      TrackPlayer.getPosition(),
      TrackPlayer.getDuration(),
      TrackPlayer.getBufferedPosition(),
    ])
    // After the asynchronous code is executed, if the component has been uninstalled, do not update the status
    if (isUnmountedRef.current) return

    if (
      position === stateRef.current.position &&
      duration === stateRef.current.duration &&
      buffered === stateRef.current.buffered
    ) return

    const state = { position, duration, buffered }
    stateRef.current = state
    setState(state)
  }

  useEffect(() => {
    // @ts-expect-error
    if (!pollTrackPlayerStates.includes(playerState)) return

    void getProgress()

    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    const poll = setInterval(getProgress, updateInterval || 1000)
    return () => { clearInterval(poll) }
  }, [playerState, updateInterval])

  return state
}

export function useBufferProgress(enabled = true) {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let revision = 0
    let interval: ReturnType<typeof setInterval> | null = null

    const stopPolling = () => {
      if (interval != null) clearInterval(interval)
      interval = null
    }

    // A new track or state invalidates both native reads and the prior timer.
    const follow = (state: State) => {
      const request = ++revision
      stopPolling()
      if (state === State.None || state === State.Stopped) {
        setProgress(0)
        return
      }
      const poll = { busy: false, duration: 0 }
      const update = async() => {
        if (poll.busy || request !== revision) return
        poll.busy = true
        try {
          const [buffered, duration] = await Promise.all([
            TrackPlayer.getBufferedPosition(), poll.duration || TrackPlayer.getDuration(),
          ])
          if (request !== revision || !Number.isFinite(buffered) || !Number.isFinite(duration) || duration <= 0) return
          poll.duration = duration
          setProgress(Math.max(0, Math.min(1, buffered / duration)))
          if (buffered >= duration) stopPolling()
        } catch {
          // TrackPlayer may not be ready during an item transition.
        } finally {
          poll.busy = false
        }
      }
      if (state === State.Playing || state === State.Buffering) {
        interval = setInterval(() => { void update() }, 1000)
      }
      void update()
    }

    const readState = () => {
      const request = ++revision
      stopPolling()
      setProgress(0)
      void TrackPlayer.getState().then(state => {
        if (request === revision) follow(state)
      }).catch(() => {
        // A later playback event restarts updates once the service is available.
      })
    }
    const playback = TrackPlayer.addEventListener(Event.PlaybackState, data => { follow(data.state as State) })
    const track = TrackPlayer.addEventListener(Event.PlaybackTrackChanged, readState)
    readState()
    return () => {
      revision++
      playback.remove()
      track.remove()
      stopPolling()
    }
  }, [enabled])

  return progress
}
