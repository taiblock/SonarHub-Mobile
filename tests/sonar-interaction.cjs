// Run from the project root with node tests/sonar-interaction.cjs.
const test = require('node:test')
const assert = require('assert/strict')
const { load, defaultModule, tick, pending } = require('./load-source.cjs')

function progressFixture() {
  const track = { musicInfo: { id: 'a' }, isTempPlay: true }
  const state = { playMusicInfo: track, musicInfo: { id: 'a' }, isPlay: true, progress: { maxPlayTime: 0, nowPlayTime: 0 } }
  const reads = []; const durations = []; const seeks = []; const positions = []; const listeners = {}; const intervals = new Map()
  const bus = { on: (name, fn) => { listeners[name] = fn } }
  const props = { global: { app_event: bus, state_event: { ...bus, playProgressChanged() {} } } }
  const actions = load('src/store/player/action.ts', {
    './state': defaultModule(state), '@/utils': { formatPlayTime2: String },
  }, props)
  const progress = load('src/core/player/progress.ts', { '@/store/player/action': actions })
  let timer = 0
  const background = {
    setInterval: fn => { intervals.set(++timer, fn); return timer },
    clearInterval: id => intervals.delete(id),
  }
  const modules = {
    '@/core/player/progress': progress,
    '@/core/list': {},
    '@/core/lyric': { seekLyric: p => positions.push(p) },
    '@/plugins/player': {
      getPosition: () => { const r = pending(); reads.push(r); return r.promise },
      getDuration: () => { const r = pending(); durations.push(r); return r.promise },
      setCurrentTime: time => { const r = pending(); seeks.push({ time, ...r }); return r.promise },
    },
    '@/utils/common': {},
    '@/utils/tools': { throttleBackgroundTimer: f => f },
    '@/utils/data': {},
    'react-native-background-timer': defaultModule(background),
    '@/store/player/state': defaultModule(state),
    '@/store/setting/state': defaultModule({ setting: { 'player.playbackRate': 1 } }),
    '@/utils/nativeModules/utils': { onScreenStateChange: fn => { listeners.screen = fn } },
    'react-native': { AppState: { addEventListener: (name, fn) => { listeners.app = fn } } },
  }
  load('src/core/init/player/playProgress.ts', modules, props).default()
  return { state, reads, durations, seeks, positions, events: listeners, intervals, poll: () => [...intervals.values()].forEach(fn => fn()) }
}

test('a late poll cannot undo a seek; duration and position cannot leak into the next track', async() => {
  const { state, reads, durations, seeks, positions, events, poll } = progressFixture()
  events.play()
  events.setProgress(45)
  poll()
  assert.equal(reads.length, 1)
  reads[0].resolve(6)
  seeks[0].resolve()
  await tick()
  assert.equal(state.progress.nowPlayTime, 45)
  assert.deepEqual(positions, [45])
  poll()
  state.playMusicInfo = { musicInfo: { id: 'b' }, isTempPlay: true }
  state.musicInfo.id = 'b'
  events.musicToggled()
  state.progress.nowPlayTime = 0
  durations[0].resolve(190)
  reads[1].resolve(47)
  await tick()
  assert.equal(state.progress.nowPlayTime, 0)
  assert.equal(state.progress.maxPlayTime, 0)
})

test('paused seeks, atomic restoration, failed and superseded seeks, zero and invalid times', async() => {
  const { state, reads, seeks, positions, events, intervals } = progressFixture()
  state.isPlay = false
  events.pause()
  events.setProgress(30, 120)
  assert.equal(state.progress.progress, 0.25)
  seeks[0].reject(Error('placeholder'))
  await tick()
  assert.equal(state.progress.nowPlayTime, 30)
  events.setProgress(NaN)
  events.setProgress(Infinity)
  assert.equal(seeks.length, 1)
  events.setProgress(-4)
  events.setProgress(150)
  assert.deepEqual(seeks.map(x => x.time), [30, 0, 120])
  seeks[1].reject(Error('first'))
  seeks[2].resolve()
  await tick()
  assert.equal(reads.length, 0)
  assert.equal(state.progress.nowPlayTime, 120)
  events.setProgress(60)
  seeks[3].reject(Error('unseekable'))
  await tick()
  reads[0].resolve(42)
  await tick()
  assert.equal(state.progress.nowPlayTime, 42)
  assert.equal(positions.at(-1), 42)
  events.configUpdated(['player.playbackRate'])
  assert.equal(intervals.size, 0)
  assert.equal(state.isPlay, false)
})

test('pause, background, foreground and out-of-order polls preserve the latest time including zero', async() => {
  const { state, reads, durations, positions, intervals, events, poll } = progressFixture()
  events.play()
  durations[0].resolve(90)
  poll()
  reads[1].resolve(12)
  reads[0].resolve(2)
  await tick()
  assert.equal(state.progress.nowPlayTime, 12)
  assert.equal(state.progress.maxPlayTime, 90)
  poll()
  state.isPlay = false
  events.pause()
  reads[2].resolve(3)
  await tick()
  assert.equal(state.progress.nowPlayTime, 12)
  assert.equal(intervals.size, 0)
  state.isPlay = true
  events.screen('OFF')
  events.app('active')
  reads[3].resolve(0)
  await tick()
  assert.equal(state.progress.nowPlayTime, 0)
  assert.deepEqual(positions, [0])
  events.stop()
  assert.equal(intervals.size, 0)
  assert.equal(state.progress.maxPlayTime, 0)
})

test('actual LRC parser: signed offsets, paused targets, translation reload and late playback callbacks', async() => {
  const frames = new Set()
  const parser = load('node_modules/lrc-file-parser/dist/lrc-file-parser.esm.js', {}, {
    window: { requestAnimationFrame: f => { frames.add(f); return f }, cancelAnimationFrame: f => frames.delete(f) },
  })
  const react = { useState: initial => [initial, () => {}], useEffect() {} }
  const plugin = load('src/plugins/lyric.ts', { react, 'lrc-file-parser': parser })
  const requested = []; const started = []
  const state = {
    playMusicInfo: { musicInfo: { id: 'a' } },
    isPlay: false,
    progress: { nowPlayTime: 4.5 },
    musicInfo: { id: 'a', lrc: '[offset:500]\n[00:00.00]a\n[00:05.00]b\n[00:10.00]c', tlrc: '[00:05.00]B' },
  }
  const lyric = load('src/core/lyric.ts', {
    '@/plugins/lyric': plugin,
    '@/core/desktopLyric': {
      setDesktopLyric: async() => {},
      playDesktopLyric: async p => started.push(p),
      pauseDesktopLyric: async() => {},
      toggleDesktopLyricTranslation: async() => {},
      setDesktopLyricPlaybackRate: async() => {},
    },
    '@/plugins/player': { getPosition: () => { const r = pending(); requested.push(r); return r.promise } },
    '@/store/player/state': defaultModule(state),
    '@/store/setting/state': defaultModule({ setting: {} }),
    '@/plugins/player/utils': {},
  })
  await lyric.init()
  await lyric.setLyric()
  assert.deepEqual(plugin.useLrcSet().map(l => l.time), [0, 4500, 9500])
  assert.deepEqual(plugin.useLrcPlay(), { line: 1, text: 'b' })
  await lyric.toggleTranslation(true)
  assert.equal(plugin.useLrcSet()[1].extendedLyrics[0], 'B')
  assert.equal(plugin.useLrcPlay().line, 1)
  lyric.seekLyric(9.5)
  assert.equal(plugin.useLrcPlay().line, 2)
  assert.equal(frames.size, 0)
  assert.deepEqual(started, [])
  state.isPlay = true
  lyric.play()
  lyric.seekLyric(4.8)
  requested[0].resolve(1)
  await tick()
  assert.deepEqual(started, [4800])
  assert.equal(plugin.useLrcPlay().line, 1)
  lyric.play()
  state.isPlay = false
  lyric.pause()
  requested[1].resolve(13)
  await tick()
  assert.deepEqual(started, [4800])
  assert.equal(frames.size, 0)
  state.musicInfo.lrc = '[offset:-250]\n[00:00.00]d\n[00:02.00]e'
  state.progress.nowPlayTime = 2.24
  await lyric.setLyric()
  assert.equal(plugin.useLrcPlay().line, 0)
  lyric.seekLyric(2.25)
  assert.deepEqual(plugin.useLrcPlay(), { line: 1, text: 'e' })
  lyric.stop()
  assert.equal(plugin.useLrcSet().length, 0)
})

test('wrapped and translated lyric rows stay centered, including both edges of the scroll range', () => {
  const { centerOffset, lyricAtCenter } = load('src/screens/PlayDetail/components/lyricGeometry.ts', {})
  const frames = new Map([[0, { y: 100, height: 40 }], [1, { y: 140, height: 94 }], [2, { y: 234, height: 52 }]])
  for (const [index, frame] of frames) {
    const offset = centerOffset(frame, 200)
    assert.equal(lyricAtCenter(frames, offset, 200, 2), index)
  }
  assert.equal(lyricAtCenter(frames, 0, 200, 2), 0)
  assert.equal(lyricAtCenter(frames, 40, 200, 2), 1)
  assert.equal(lyricAtCenter(frames, 186, 200, 2), 2, 'bottom spacer must not hide the last target')
  frames.delete(1)
  assert.equal(lyricAtCenter(frames, 70, 200, 2), -1, 'do not guess an unmounted verse')
})

test('an unavailable duration recovers once without parallel reads and stops retrying after metadata arrives', async() => {
  const { events, state, durations, reads, poll } = progressFixture()
  events.play()
  poll()
  assert.equal(durations.length, 1, 'a pending native read should be shared')
  durations[0].resolve(0)
  await tick()
  poll()
  assert.equal(durations.length, 2, 'zero duration is not final while the source is loading')
  durations[1].reject(Error('not ready'))
  await tick()
  poll()
  assert.equal(durations.length, 3)
  durations[2].resolve(100)
  reads.at(-1).resolve(12)
  await tick()
  assert.equal(state.progress.progress, 0.12)
  poll()
  assert.equal(durations.length, 3)
  events.stop()
})

function bufferFixture() {
  const events = {}; const timers = new Map(); const buffers = []; const durations = []; const reported = []
  const initial = pending()
  const player = {
    getState: () => initial.promise,
    getBufferedPosition: () => { const task = pending(); buffers.push(task); return task.promise },
    getDuration: () => { const task = pending(); durations.push(task); return task.promise },
    addEventListener: (name, cb) => { events[name] = cb; return { remove: () => { delete events[name] } } },
  }
  const State = { None: 0, Playing: 1, Paused: 2, Buffering: 3, Stopped: 4, Ready: 5 }
  const Event = { PlaybackState: 'state', PlaybackTrackChanged: 'track' }
  let cleanup; let serial = 0
  const react = { useState: value => [value, v => reported.push(v)], useEffect: run => { cleanup = run() } }
  const hook = load('src/plugins/player/hook.ts', { react, 'react-native-track-player': { ...defaultModule(player), State, Event } }, {
    setInterval: fn => { timers.set(++serial, fn); return serial },
    clearInterval: id => { timers.delete(id) },
  })
  hook.useBufferProgress()
  return { events, timers, buffers, durations, reported, initial, State, cleanup }
}

test('buffer polling is not revived by an initial state read after unmount', async() => {
  const { initial, cleanup, State, timers, events } = bufferFixture()
  cleanup()
  initial.resolve(State.Buffering)
  await tick()
  assert.equal(timers.size, 0)
  assert.deepEqual(Object.keys(events), [])
})

test('the newest buffering event owns one timer and a stopped track cannot paint its old buffer', async() => {
  const { initial, cleanup, State, events, timers, buffers, durations, reported } = bufferFixture()
  events.state({ state: State.Buffering })
  initial.resolve(State.Buffering)
  await tick()
  assert.equal(timers.size, 1)
  events.state({ state: State.None })
  for (const b of buffers) b.resolve(50)
  for (const d of durations) d.resolve(100)
  await tick()
  assert.equal(timers.size, 0)
  assert.equal(reported.at(-1), 0)
  cleanup()
})

test('shared bar previews without seeking, commits once, and cancels on interrupt, resize or track change', () => {
  const cells = []; const seeks = []; const listeners = {}
  let index = 0
  const react = {
    useCallback: f => f,
    useMemo: f => f(),
    useEffect: f => { f() },
    useRef(current) { const i = index++; return (cells[i] ??= { current }) },
    useState(value) {
      const i = index++
      cells[i] ??= { value }
      return [cells[i].value, update => { cells[i].value = update }]
    },
  }
  const player = { progress: { maxPlayTime: 120, nowPlayTimeStr: 'initial', progress: 0.1 } }
  const hooks = load('src/utils/hooks/useDrag.ts', { react })
  const { useSeekBar } = load('src/components/player/useSeekBar.ts', {
    react,
    'react-native': { PanResponder: { create: panHandlers => ({ panHandlers }) } },
    '@/utils/hooks/useDrag': hooks,
    '@/store/player/state': defaultModule(player),
    '@/store/player/hook': { useProgress: () => player.progress },
    '@/plugins/player': { useBufferProgress: () => 1.5 },
    '@/utils/common': { formatPlayTime2: String },
  }, { global: { state_event: { on: (e, fn) => { listeners[e] = fn } }, app_event: { setProgress: p => seeks.push(p) } } })
  const RenderBar = (enabled = true) => { index = 0; return useSeekBar(true, enabled) }
  const touch = RenderBar().bar.touchProps
  const start = x => touch.onPanResponderGrant({ nativeEvent: { locationX: x } }, { dx: 0 })
  const resize = width => touch.onLayout({ nativeEvent: { layout: { width } } })
  start(10)
  touch.onPanResponderRelease()
  assert.deepEqual(seeks, [], 'ignore touches before layout')
  resize(200)
  start(50)
  assert.equal(RenderBar().nowPlayTimeStr, '30')
  touch.onPanResponderMove({}, { dx: 100 })
  assert.equal(RenderBar().nowPlayTimeStr, '90')
  assert.equal(RenderBar().bar.buffered, 1)
  assert.deepEqual(seeks, [])
  touch.onPanResponderRelease()
  touch.onPanResponderRelease()
  assert.deepEqual(seeks, [90])
  start(90)
  touch.onPanResponderTerminate()
  assert.equal(RenderBar().nowPlayTimeStr, 'initial')
  touch.onPanResponderRelease()
  start(150)
  resize(180)
  touch.onPanResponderRelease()
  start(40)
  listeners.playMusicInfoChanged()
  touch.onPanResponderRelease()
  assert.deepEqual(seeks, [90])
  assert.equal(RenderBar(false).bar.touchProps.onStartShouldSetPanResponderCapture(), false)
  player.progress.maxPlayTime = 0
  assert.equal(RenderBar().bar.touchProps.onStartShouldSetPanResponderCapture(), false)
  assert.equal(hooks.clampProgress(NaN), 0)
  assert.equal(hooks.clampProgress(-0.1), 0)
  assert.equal(hooks.clampProgress(1.1), 1)
})
