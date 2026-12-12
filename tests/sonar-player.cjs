// Run from the project root with node tests/sonar-player.cjs.
const test = require('node:test')
const assert = require('assert/strict')
const { load, defaultModule, tick, pending } = require('./load-source.cjs')

function timeouts() {
  let id = 0
  const tasks = new Map()
  return {
    setTimeout(fn, ms = 0) { tasks.set(++id, { fn, ms }); return id },
    clearTimeout(key) { tasks.delete(key) },
    fire(ms) {
      for (const [key, task] of [...tasks]) {
        if (task.ms !== ms || !tasks.has(key)) continue
        tasks.delete(key)
        task.fn()
      }
    },
    count: ms => [...tasks.values()].filter(task => task.ms === ms).length,
  }
}

function eventFixture() {
  const events = {}; const timer = timeouts(); const reports = []; const reads = []; const refreshes = []; const skips = []
  const state = { playMusicInfo: { musicInfo: { id: 'A' } }, musicInfo: { id: 'A' } }
  const global = { app_event: { on: (k, fn) => { events[k] = fn } }, lx: {}, i18n: { t: key => key } }
  const modules = {
    '@/core/player/player': { playNext: auto => skips.push(auto), setMusicUrl: track => refreshes.push(track.id) },
    '@/core/player/playStatus': { setStatusText() {} },
    '@/plugins/player': {
      isEmpty: () => true,
      getPosition: () => { const task = pending(); reads.push(task); return task.promise },
    },
    '@/utils/tools': { isActive: () => true },
    'react-native-background-timer': defaultModule(timer),
    '@/store/player/state': defaultModule(state),
    '@/core/player/progress': { setNowPlayTime: value => reports.push(value) },
  }
  load('src/core/init/player/playerEvent.ts', modules, { global, setTimeout: timer.setTimeout, clearTimeout: timer.clearTimeout }).default()
  const exhaust = async() => {
    for (let i = 0; i < 2; i++) {
      events.playerError()
      reads[i].resolve(8)
      await tick()
    }
    assert.equal(refreshes.length, 2)
    events.playerError()
  }
  return { state, events, timer, reports, reads, refreshes, skips, exhaust }
}

test('a resumed song invalidates delayed playback errors and ignores duplicate callbacks', async() => {
  const { events, reads, reports, refreshes } = eventFixture()
  events.playerError()
  events.playerError()
  events.playerPlaying()
  for (const read of reads) read.resolve(14)
  await tick()
  assert.deepEqual(reports, [])
  assert.deepEqual(refreshes, [])
  assert.equal(reads.length, 1)
})

test('old auto-skip cannot skip the newly selected song while the error timer is being scheduled', async() => {
  const { state, events, timer, skips, exhaust } = eventFixture()
  await exhaust()
  state.playMusicInfo = { musicInfo: { id: 'B' } }
  state.musicInfo.id = 'B'
  events.musicToggled()
  timer.fire(0)
  timer.fire(5000)
  assert.deepEqual(skips, [])
})

test('starting playback clears an error skip, persistent failure still advances exactly once', async() => {
  for (const recovered of [false, true]) {
    const { events, timer, skips, exhaust } = eventFixture()
    await exhaust()
    timer.fire(0)
    if (recovered) events.playerPlaying()
    timer.fire(5000)
    assert.deepEqual(skips, recovered ? [] : [true])
  }
})

function urlFixture() {
  const timer = timeouts(); const requests = []; const resources = []; const positions = []; const errors = []
  const tracks = ['A', 'B'].map(id => ({ id, name: id, meta: {} }))
  const state = { playMusicInfo: {}, musicInfo: {}, isPlay: false, progress: { nowPlayTime: 0 }, playInfo: { playerListId: 'list' } }
  const events = {
    pause: () => { state.isPlay = false },
    error: () => errors.push('error'),
    picUpdated() {},
    lyricUpdated() {},
    setProgress: (...args) => positions.push(args),
  }
  const global = { app_event: events, lx: { gettingUrlId: '', isPlayedStop: false }, i18n: { t: key => key } }
  const modules = {
    '@/core/player/playStatus': { setStatusText() {} },
    '@/plugins/player': {
      isInitialized: () => true,
      isEmpty: () => true,
      setStop: async() => {},
      initTrackInfo: async() => {},
      setResource: (track, url) => resources.push([track.id, url]),
    },
    '@/core/player/playInfo': {
      getList: () => tracks,
      setPlayListId() {},
      setPlayMusicInfo: (listId, musicInfo) => {
        state.playMusicInfo = { listId, musicInfo }
        state.musicInfo = { id: musicInfo.id }
      },
      setMusicInfo: info => Object.assign(state.musicInfo, info),
    },
    '@/store/player/state': defaultModule(state),
    '@/store/setting/state': defaultModule({ setting: { 'player.isSavePlayTime': true } }),
    '@/core/player/playedList': { clearPlayedList() {} },
    '@/core/player/tempPlayList': { clearTempPlayeList() {} },
    '@/core/music': {
      getMusicUrl: ({ musicInfo }) => {
        const task = { ...pending(), id: musicInfo.id }
        requests.push(task)
        return task.promise
      },
      getPicPath: async() => 'cover',
      getLyricInfo: async() => ({ lyric: 'line', rawlrcInfo: {} }),
    },
    '@/utils/message': { requestMsg: { cancelRequest: 'cancel', tooManyRequests: 'busy' } },
    '@/utils/common': { getRandom: () => 2 },
    './utils': {},
    'react-native-background-timer': defaultModule(timer),
    '@/utils/tools': { debounceBackgroundTimer: fn => fn },
    '@/config/constant': {},
    '@/core/list': {},
    '@/core/dislikeList': {},
  }
  const player = load('src/core/player/player.ts', modules, { global, setTimeout: timer.setTimeout, clearTimeout: timer.clearTimeout, console: { log() {} } })
  const select = async id => {
    await player.playListById('list', id)
    await tick()
  }
  return { select, requests, resources, positions, errors, timer, state, global, player }
}

test('A → B → A ignores the first URL response even when the same list object is reused', async() => {
  const { select, requests, resources, global } = urlFixture()
  await select('A')
  await select('B')
  await select('A')
  assert.deepEqual(requests.map(item => item.id), ['A', 'B', 'A'])
  requests[0].resolve('stale')
  await tick()
  assert.deepEqual(resources, [])
  assert.ok(global.lx.gettingUrlId)
  requests[2].resolve('fresh')
  requests[1].reject(Error('late'))
  await tick()
  assert.deepEqual(resources, [['A', 'fresh']])
  assert.equal(global.lx.gettingUrlId, '')
})

test('restoring one session cannot move the next track, including a repeated title', async() => {
  const { global, select, timer, positions } = urlFixture()
  global.lx.restorePlayInfo = { time: 67, maxTime: 240 }
  await select('A')
  await select('B')
  await select('A')
  timer.fire(0)
  assert.deepEqual(positions, [])
})

test('manually retrying and succeeding cancels the old URL error skip', async() => {
  const { select, requests, resources, player, timer } = urlFixture()
  await select('A')
  requests[0].reject(Error('first'))
  await tick()
  requests[1].reject(Error('again'))
  await tick()
  assert.equal(timer.count(5000), 1)
  player.play()
  await tick()
  requests[2].resolve('ok')
  await tick()
  assert.deepEqual(resources, [['A', 'ok']])
  assert.equal(timer.count(5000), 0)
})

test('retry backoff belongs to the original selection, repeated play is single-flight', async() => {
  const { select, player, requests, resources, timer, global } = urlFixture()
  await select('A')
  player.play()
  await tick()
  assert.equal(requests.length, 1)
  requests[0].reject(Error('busy'))
  await tick()
  assert.equal(timer.count(2000), 1)
  await select('B')
  timer.fire(2000)
  await tick()
  assert.deepEqual(requests.map(item => item.id), ['A', 'B'])
  assert.equal(global.lx.gettingUrlId, 'B_')
  requests[1].resolve('last')
  await tick()
  assert.deepEqual(resources, [['B', 'last']])
})

test('a stopped song cannot start from a delayed URL or keep a watchdog timer', async() => {
  const { select, player, requests, resources, timer } = urlFixture()
  await select('A')
  await player.stop()
  requests[0].resolve('stopped')
  await tick()
  assert.equal(timer.count(100000), 0)
  assert.deepEqual(resources, [])
})

function queueFixture() {
  const tracks = ['A', 'B', 'C'].map(id => ({ id, name: id, meta: {} }))
  const state = { playMusicInfo: { musicInfo: tracks[0] }, musicInfo: { id: 'A' } }
  const timer = timeouts(); const nativeQueue = []; const started = []; const gates = {}; const skips = []; const seeks = []; const additions = []
  let current
  const native = {
    getCurrentTrack: async() => { await gates.current?.promise; return current },
    getQueue: async() => nativeQueue.slice(),
    add: async tracks => { await gates.add?.promise; additions.push(tracks[0].musicId); nativeQueue.push(...tracks) },
    skip: async i => { current = i; skips.push(nativeQueue[i]?.musicId) },
    pause: async() => {},
    play: async() => { started.push(nativeQueue[current]?.musicId) },
    remove: async indices => { nativeQueue.splice(0, indices.length); current -= indices.length },
    seekTo: async t => { seeks.push(t); await gates.seek?.promise },
    stop: async() => {},
    skipToNext: async() => { current++ },
  }
  const errors = []
  const global = { lx: { isPlayedStop: false, playerTrackId: '' }, app_event: { error: () => errors.push('error'), playerError: () => errors.push('recover') } }
  const modules = {
    'react-native-track-player': defaultModule(native),
    'react-native-background-timer': defaultModule(timer),
    '@/config': { defaultUrl: 'silence' },
    '@/store/setting/state': defaultModule({ setting: {} }),
    '@/store/player/state': defaultModule(state),
  }
  const playlist = load('src/plugins/player/playList.ts', modules, { global })
  const utils = load('src/plugins/player/utils.ts', { ...modules, './playList': playlist, './hook': {}, '@/utils/fs': {}, '@/utils/tools': {} }, { global })
  const choose = index => {
    const musicInfo = tracks[index]
    state.playMusicInfo = { musicInfo }
    state.musicInfo = { id: musicInfo.id }
    return musicInfo
  }
  return { playlist, utils, global, choose, gates, timer, started, skips, seeks, additions, nativeQueue, errors }
}

test('changing selection during a native queue read must not start or seek the old track', async() => {
  const { playlist, choose, gates, started, skips, seeks } = queueFixture()
  gates.current = pending()
  playlist.playMusic(choose(0), 'one', 22)
  await tick()
  const b = choose(1)
  gates.current.resolve()
  await tick()
  playlist.playMusic(b, 'next', 3)
  await tick()
  assert.deepEqual(started, ['B'])
  assert.deepEqual(skips, ['B'])
  assert.deepEqual(seeks, [3])
})

test('a pending native seek cannot resume audio after changing the selection', async() => {
  const { playlist, choose, gates, started } = queueFixture()
  gates.seek = pending()
  playlist.playMusic(choose(0), 'one', 22)
  await tick()
  choose(1)
  gates.seek.resolve()
  await tick()
  assert.deepEqual(started, [])
})

test('delayed resource dispatch is cancelled by stop even with the same list item still selected', async() => {
  const { utils, choose, timer, started } = queueFixture()
  utils.setResource(choose(0), 'one', 0)
  await tick()
  utils.setResource(choose(1), 'second', 0)
  await utils.setStop()
  timer.fire(800)
  await tick()
  assert.deepEqual(started, ['A'])
})

test('superseded native add is never selected and the following song cleans up the queue', async() => {
  const { playlist, choose, gates, started, skips, nativeQueue, errors } = queueFixture()
  gates.add = pending()
  playlist.playMusic(choose(0), 'first', 0)
  await tick()
  playlist.playMusic(choose(1), 'last', 0)
  gates.add.resolve()
  await tick()
  assert.deepEqual(errors, [])
  assert.deepEqual(skips, ['B'])
  assert.deepEqual(started, ['B'])
  assert.deepEqual(nativeQueue.map(track => track.musicId), ['B', 'B'])
  assert.equal(await playlist.getCurrentTrackId(), nativeQueue[0].id)
})

test('a native failure reports one recovery and the queue can play the next song', async() => {
  const { playlist, choose, gates, started, errors } = queueFixture()
  gates.current = pending()
  playlist.playMusic(choose(0), 'first', 0)
  await tick()
  gates.current.reject(Error('service unavailable'))
  await tick()
  assert.deepEqual(errors, ['error', 'recover'])
  gates.current = null
  playlist.playMusic(choose(1), 'second', 4)
  await tick()
  assert.deepEqual(started, ['B'])
})

test('the last of three rapid resources starts once with its own seek time', async() => {
  const { utils, choose, timer, started, seeks } = queueFixture()
  utils.setResource(choose(0), 'first', 0)
  await tick()
  utils.setResource(choose(1), 'middle', 5)
  utils.setResource(choose(2), 'last', 30)
  assert.equal(timer.count(800), 1)
  timer.fire(800)
  await tick()
  assert.deepEqual(started, ['A', 'C'])
  assert.deepEqual(seeks, [30])
})

function effectsFixture() {
  const events = {}; const calls = []; const result = []; const listener = {}; const timer = timeouts()
  let cleanup; let action = 0
  const react = {
    memo: fn => fn,
    useRef: current => ({ current }),
    useCallback: fn => fn,
    useState(value) {
      const index = action++
      if (index === 0) return [{ mode: 'off', status: 'off' }, response => result.push(response)]
      if (index === 1) return [true, () => {}]
      return [value, () => {}]
    },
    useEffect(fn) { cleanup = fn() },
  }
  const jsx = (type, props) => ({ type, props })
  const bridge = { sonarPlaybackEq: mode => { const r = { ...pending(), mode }; calls.push(r); return r.promise } }
  const app = { on: (k, f) => { events[k] = f }, off: k => { delete events[k] } }
  const Effects = load('src/screens/Home/Views/Setting/settings/Player/AudioEffects.tsx', {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': {
      AppState: { addEventListener: (k, f) => { listener[k] = f; return { remove: () => { delete listener[k] } } } },
      NativeModules: { TrackPlayerModule: bridge },
      StyleSheet: { create: x => x },
      Pressable: 'Pressable',
      View: 'View',
    },
    '@/store/setting/hook': { useSettingValue: () => 'zh_cn' },
    '@/store/theme/hook': { useTheme: () => ({}) },
    '@/components/common/Text': defaultModule('Text'),
    '@/components/common/Icon': { Icon: 'Icon' },
    '../../components/SubTitle': defaultModule('SubTitle'),
  }, { global: { app_event: app }, setTimeout: timer.setTimeout, clearTimeout: timer.clearTimeout }).default
  const tree = Effects()
  const presets = tree.props.children[1].props.children[0]
  return { events, calls, result, cleanup, listener, timer, presets }
}

test('expanded EQ follows playback start and stop without requiring a collapse and reopen', async() => {
  const { events, calls, result, listener, cleanup } = effectsFixture()
  calls[0].resolve({ mode: 'bass', status: 'pending' })
  await tick()
  events.play?.()
  assert.equal(calls.length, 2)
  calls[1].resolve({ mode: 'bass', status: 'active' })
  await tick()
  assert.equal(result.at(-1).status, 'active')
  events.stop?.()
  assert.equal(calls.length, 3)
  cleanup()
  calls[2].resolve({ mode: 'bass', status: 'pending' })
  await tick()
  assert.equal(result.at(-1).status, 'active')
  assert.deepEqual(Object.keys(events), [])
  assert.deepEqual(Object.keys(listener), [])
})

test('EQ status checks wait for a pending preset and collapse repeated foreground events into one read', async() => {
  const { calls, result, listener, presets, cleanup, timer } = effectsFixture()
  calls[0].resolve({ mode: 'off', status: 'off' })
  await tick()
  presets[1].props.onPress()
  listener.change('active')
  listener.change('active')
  assert.deepEqual(calls.map(c => c.mode), ['status', 'bass'])
  calls[1].resolve({ mode: 'bass', status: 'active' })
  await tick()
  assert.deepEqual(calls.map(c => c.mode), ['status', 'bass', 'status'])
  calls[2].resolve({ mode: 'bass', status: 'active' })
  await tick()
  assert.equal(result.at(-1).mode, 'bass')
  assert.equal(timer.count(2500), 0)
  cleanup()
})

test('a timed-out EQ read cannot overwrite a later recovery and cleanup releases timers', async() => {
  const { calls, events, timer, result, cleanup } = effectsFixture()
  timer.fire(2500)
  await tick()
  assert.equal(result.at(-1), null)
  events.play()
  calls[1].resolve({ mode: 'voice', status: 'active' })
  await tick()
  calls[0].resolve({ mode: 'bass', status: 'pending' })
  await tick()
  assert.deepEqual(result.at(-1), { mode: 'voice', status: 'active' })
  assert.equal(timer.count(2500), 0)
  cleanup()
})
