const fs = require('fs')
const assert = require('assert/strict')
const ts = require('typescript')

function load(path, modules, extras = {}) {
  const js = ts.transpileModule(fs.readFileSync(path, 'utf8'), { fileName: path, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  const mod = { exports: {} }
  const names = Object.keys(extras)
  new Function('require', 'module', 'exports', ...names, js)(name => {
    if (!(name in modules)) throw new Error(`Unexpected import: ${name}`)
    return modules[name]
  }, mod, mod.exports, ...Object.values(extras))
  return mod.exports
}
const defaultModule = value => ({ __esModule: true, default: value })

async function storageChecks() {
  const values = new Map()
  let failWrite = false
  const storage = {
    multiGet: async keys => keys.map(key => [key, values.get(key) ?? null]),
    getItem: async key => values.get(key) ?? null,
    multiSet: async entries => { if (failWrite) throw Error('disk full'); for (const [key, value] of entries) values.set(key, value) },
    multiRemove: async keys => { for (const key of keys) values.delete(key) },
    removeItem: async key => values.delete(key),
  }
  const store = load('src/plugins/storage.ts', { '@react-native-async-storage/async-storage': defaultModule(storage), '@/utils/log': { log: { error() {} } } })
  const large = 'a'.repeat(1_100_000)
  await store.saveData('song', large)
  assert.equal(await store.getData('song'), large)
  failWrite = true
  await assert.rejects(store.saveDataMultiple([['song', 'changed'], ['source', 'new']]), /disk full/)
  assert.equal(await store.getData('song'), large, 'a failed update must preserve previous chunks')
  assert.equal(await store.getData('source'), null)
  failWrite = false
  await store.saveData('song', 'small')
  assert.equal(await store.getData('song'), 'small')
  assert.equal([...values.keys()].filter(key => key.startsWith('@___PART_A___song')).length, 0)
  const snapshot = ['first']
  const first = store.saveData('queue', snapshot)
  snapshot.push('second')
  await first
  assert.deepEqual(await store.getData('queue'), ['first'])
  const second = store.saveData('queue', ['last'])
  await Promise.all([first, second])
  assert.deepEqual(await store.getData('queue'), ['last'])
  console.log('storage: failed writes, chunk cleanup and queued writes passed')
}

async function catalogChecks() {
  const catalog = load('src/screens/Home/Views/Setting/settings/Basic/UserApiEditModal/sourceCatalog.ts', { 'react-native': { NativeModules: {} } })
  assert.equal(catalog.normalizeAddress('fixture/collection'), null)
  assert.equal(catalog.normalizeAddress('http://files.invalid/script.js'), null)
  const address = 'https://files.invalid/script.js?t=EXAMPLE%2B123'
  assert.equal(catalog.normalizeAddress(address), address)
  assert.equal(catalog.scriptPreview('/**\n * @name Example\n */\n'), 'Example')
  assert.equal(catalog.scriptPreview('<html></html>'), null)
  assert.equal(catalog.discoverSources, undefined)
  console.log('source import: direct opt-in only, no catalog or fallback')
}

async function historyChecks() {
  const handlers = {}
  const saved = new Map()
  let now = 0
  class FakeDate extends Date { static now() { return now } }
  const player = { isPlay: true, playRate: 1, playMusicInfo: { musicInfo: { id: 's', name: 'Song', singer: 'Artist' } } }
  const history = load('src/core/history.ts', {
    '@react-native-async-storage/async-storage': defaultModule({ getItem: async k => saved.get(k) ?? null, setItem: async (k, v) => saved.set(k, v) }),
    '@/store/player/state': defaultModule(player),
  }, { global: { state_event: { on: (event, handler) => { handlers[event] = handler } } }, Date: FakeDate })
  await history.initHistory()
  const progress = (time, position) => { now = time * 1000; handlers.playProgressChanged({ nowPlayTime: position }) }
  handlers.playMusicInfoChanged()
  progress(0, 0); progress(1, 1); progress(2, 100)
  assert.equal(history.getHistory().length, 0, 'seeking must not count as listening')
  progress(3, 101); progress(4, 102)
  player.isPlay = false; handlers.playStateChanged(false)
  progress(30, 102)
  player.isPlay = true; handlers.playStateChanged(true)
  progress(31, 102); progress(32, 103); progress(33, 104)
  assert.equal(history.getHistory().length, 1)
  progress(34, 105)
  assert.equal(history.getHistory().length, 1, 'one play produces one record')
  await history.clearHistory()
  assert.deepEqual(JSON.parse(saved.get('@sonar_history_v1')), [])
  console.log('history: playback, seeking, pause and ordered clear passed')
}

async function leaderboardChecks() {
  const state = { listDetailInfo: { id: '', source: 'kw', list: [], page: 1, maxPage: 1 } }
  const requests = [], frames = [], rendered = [], starts = []
  const list = { setList: value => rendered.push([...value]), setStatus() {} }
  let refs = 0
  const react = {
    forwardRef: fn => fn,
    useRef: initial => ({ current: refs++ === 0 ? list : initial }),
    useImperativeHandle: (ref, make) => { ref.current = make() },
    useEffect: fn => { fn() },
  }
  const core = {
    getListDetail: (id, page) => new Promise((resolve, reject) => requests.push({ id, page, resolve, reject })),
    setListDetailInfo: id => { state.listDetailInfo = { id, source: 'kw', list: [], page: 1, maxPage: 2 } },
    setListDetail: (detail, id, page) => { state.listDetailInfo = { id, source: 'kw', list: detail, page, maxPage: 2 }; return state.listDetailInfo },
    clearListDetail() { throw Error('unexpected clear') },
  }
  const component = load('src/screens/Home/Views/Leaderboard/MusicList.tsx', {
    react, 'react/jsx-runtime': { jsx: (type, props) => props }, '@/components/OnlineList': defaultModule(() => null),
    '@/core/leaderboard': core, '@/store/leaderboard/state': defaultModule(state),
    '@/components/common/CollectionPlayControl': defaultModule('CollectionPlayControl'),
    './listAction': { handlePlay: (...args) => starts.push(args) },
  }, { requestAnimationFrame: fn => frames.push(fn), global: { i18n: { t: key => key } } }).default
  const ref = {}
  const props = component({}, ref)
  const a = ref.current.loadList('kw', 'A')
  const b = ref.current.loadList('kw', 'B')
  requests[1].resolve(['B']); await b
  requests[0].resolve(['A']); await a
  frames.splice(0).forEach(fn => fn())
  assert.deepEqual(rendered.at(-1), ['B'])
  const renderCount = rendered.length
  ref.current.loadList('kw', 'B')
  assert.deepEqual(rendered.slice(renderCount), [['B']], 'reopening the current chart must not flash an empty list')
  const c = ref.current.loadList('kw', 'C')
  frames.splice(0).forEach(fn => fn())
  assert.deepEqual(rendered.at(-1), [], 'a stale cached frame must not replace the new chart')
  requests[2].resolve(['C']); await c
  frames.splice(0).forEach(fn => fn())
  props.onRefresh()
  const d = ref.current.loadList('kw', 'D')
  requests[3].resolve(['stale refresh'])
  await Promise.resolve(); await Promise.resolve()
  requests[4].resolve(['D']); await d
  frames.splice(0).forEach(fn => fn())
  assert.deepEqual(rendered.at(-1), ['D'])
  props.onLoadMore()
  const e = ref.current.loadList('kw', 'E')
  requests[5].resolve(['stale page'])
  await Promise.resolve(); await Promise.resolve()
  requests[6].resolve(['E']); await e
  frames.splice(0).forEach(fn => fn())
  assert.deepEqual(rendered.at(-1), ['E'])
  assert.equal(props.ListHeaderComponent, undefined, 'chart songs start without a play/mode row')
  ref.current.playAll('kw', 'obsolete')
  ref.current.playAll('kg', 'E')
  assert.deepEqual(starts, [])
  ref.current.playAll('kw', 'E')
  assert.deepEqual(starts, [['E', ['E'], 0, 'current']])
  console.log('leaderboard: stale requests, cached frames, refresh, pagination and ordered entry passed')
}

function startupChecks() {
  let nativeLaunch
  const scheduled = []
  const launch = load('src/navigation/regLaunchedEvent.ts', {
    'react-native-navigation': { Navigation: { events: () => ({ registerAppLaunchedListener: fn => { nativeLaunch = fn } }) } },
  }, { setImmediate: fn => scheduled.push(fn) })
  launch.listenLaunchEvent()
  let early = 0
  let late = 0
  launch.onAppLaunched(() => early++)
  nativeLaunch()
  launch.onAppLaunched(() => late++)
  scheduled.splice(0).forEach(fn => fn())
  assert.deepEqual([early, late], [1, 1])
  nativeLaunch()
  scheduled.splice(0).forEach(fn => fn())
  assert.deepEqual([early, late], [2, 2])

  const listeners = []
  class NativeEventEmitter {
    addListener(name, listener) {
      listeners.push(listener)
      return { remove() {} }
    }
  }
  const bridge = load('src/utils/nativeModules/userApi.ts', {
    'react-native': { NativeModules: { UserApiModule: {} }, NativeEventEmitter },
  })
  const received = []
  bridge.onScriptAction(event => received.push(event))
  bridge.onScriptAction(event => received.push(event))
  const message = Object.freeze({ action: 'init', data: JSON.stringify({ status: true, info: { name: 'test source' } }) })
  listeners.forEach(fn => fn(message))
  assert.equal(typeof message.data, 'string')
  assert.equal(received[0].data.info.name, 'test source')
  assert.deepEqual(received[0], received[1])
  listeners[0]({ action: 'init', data: 'incomplete' })
  assert.equal(received[2].data.status, false)
  console.log('startup: launch registration timing and independent source listeners passed')
}

;(async () => { startupChecks(); await storageChecks(); await catalogChecks(); await historyChecks(); await leaderboardChecks() })().catch(error => { console.error(error); process.exitCode = 1 })
