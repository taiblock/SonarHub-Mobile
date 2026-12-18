// Run with: node --test tests/sonar-source-queue.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule, pending, tick } = require('./load-source.cjs')
const song = (id, source = 'kw') => ({ id: String(id), name: String(id), singer: 'a', source, meta: {} })
const rows = (n, start = 0, source = 'kw') => Array.from({ length: n }, (_, i) => song(i + start, source))
const ids = list => list.map(item => item.id)
const page = (list, total = list.length, limit = list.length, number = 1, source = 'kw') =>
  ({ list, source, limit, total, page: number, info: { name: 'a' } })

const pages = load('src/core/sourcePages.ts', { '@/utils': { toNewMusicInfo: item => item } })

function app(loadPage = async() => page(rows(3))) {
  const state = {
    tempPlayList: [], playedList: [], musicInfo: {}, playMusicInfo: {},
    playInfo: { playerPlayIndex: -1, playerListId: null }, progress: {},
  }
  const setting = { 'player.togglePlayMethod': 'listLoop' }
  const lists = { love: [song(7), song(2), song(5)], mine: [song(8), song(9)] }
  const meta = { tempListMeta: {} }
  const current = () => state.playMusicInfo.musicInfo?.id
  const global = { lx: {}, app_event: { pause() {}, musicToggled() {}, stop() {} }, state_event: new Proxy({}, { get: () => () => {} }) }
  const actions = load('src/store/player/action.ts', { '@/utils': { formatPlayTime2: String }, './state': defaultModule(state) }, { global }).default
  const constants = { MUSIC_TOGGLE_MODE: { list: 'list' }, LIST_IDS: { TEMP: 'temp' }, SPLIT_CHAR: { DISLIKE_NAME: '|', DISLIKE_NAME_ALIAS: ',' } }
  const shared = {
    '@/store/player/state': defaultModule(state),
    '@/store/player/action': defaultModule(actions),
    '@/utils/listManage': { getListMusicSync: id => lists[id] ?? [] },
    '@/core/player/progress': { setProgress() {} },
    '@/config/constant': constants,
  }
  const info = load('src/core/player/playInfo.ts', shared, { global })
  const filter = load('src/core/player/utils.ts', {
    ...shared, './playedList': actions,
    '@/store/dislikeList': { state: { dislikeInfo: { names: new Set(), singerNames: new Set(), musicNames: new Set() } } },
  })
  const player = load('src/core/player/player.ts', {
    ...shared,
    '@/plugins/player': { isInitialized: () => true, setStop: async() => {} },
    '@/core/player/playInfo': info,
    '@/core/player/playStatus': {}, '@/store/setting/state': defaultModule({ setting }),
    '@/core/player/playedList': actions, '@/core/player/tempPlayList': actions,
    '@/core/music': {}, '@/utils/message': {}, '@/utils/common': { getRandom: () => 0 }, './utils': filter,
    'react-native-background-timer': defaultModule({}), '@/utils/tools': { debounceBackgroundTimer: () => () => {} },
    '@/core/list': {}, '@/core/dislikeList': {},
  }, { global })
  const providers = {}
  for (const source of ['kw', 'kg', 'mg']) {
    providers[source] = {
      songList: { getListDetail: async(id, num) => loadPage('playlist', source, id, num) },
      leaderboard: { getList: async(id, num) => loadPage('board', source, id, num) },
    }
  }
  const sdk = {
    '@/utils/musicSdk': defaultModule(providers), './sourcePages': pages,
    '@/store/songlist/state': defaultModule({}), '@/store/songlist/action': defaultModule({}),
    '@/store/leaderboard/state': defaultModule({}), '@/store/leaderboard/action': defaultModule({}),
  }
  const playlist = load('src/core/songlist.ts', sdk)
  const board = load('src/core/leaderboard.ts', sdk)
  const writes = []; const warnings = []
  const endpoints = {
    ...shared,
    '@/store/list/state': defaultModule(meta),
    '@/utils/tools': { toast: text => warnings.push(text) },
    './list': { setTempList: async(id, list) => {
      writes.push([id, ids(list)])
      lists.temp = list
      meta.tempListMeta = { id }
    } },
    './player/player': player, './songlist': playlist,
  }
  endpoints['@/utils/tools'].assertApiSupport = source => ['kw','kg','mg','local'].includes(source)
  endpoints['./collectionOrder'] = load('src/core/collectionOrder.ts', {
    '@/config/constant': constants,
    '@/core/common': { updateSetting: patch => Object.assign(setting, patch) },
    '@/store/setting/state': defaultModule({ setting }),
    '@/utils/tools': endpoints['@/utils/tools'],
  }, { global })
  const queue = load('src/core/discoveryPlayback.ts', endpoints)
  const actionsModules = {
    ...endpoints, '@/core/list': {}, '@/core/discoveryPlayback': queue, '@/core/syncSourceList': {}, '@/core/leaderboard': board, '@/core/songlist': playlist,
  }
  return {
    player, meta, lists, state, current, warnings, writes, playlist, board, queue,
    cycleMode: endpoints['./collectionOrder'].cycleCollectionPlaybackMode,
    mode: () => setting['player.togglePlayMethod'],
    setMode: mode => { setting['player.togglePlayMethod'] = mode; actions.clearPlayedList(); player.resetRandomNextMusicInfo() },
    album: load('src/core/albumQueue.ts', { './discoveryPlayback': queue }),
    startList: load('src/screens/SonglistDetail/listAction.ts', actionsModules).handlePlay,
    startBoard: load('src/screens/Home/Views/Leaderboard/listAction.ts', actionsModules).handlePlay,
    link: load('src/core/init/deeplink/playSonglist.ts', actionsModules).playSonglist,
  }
}

test('playlist and chart taps start the selected row, then fill the matching suffix only', async() => {
  const requests = []
  const a = app(async(kind, source, id, n) => {
    requests.push([kind, source, id, n])
    return page(rows(44, 0, source), 44, 100, n, source)
  })
  await a.startList('42', 'kw', rows(30), 29)
  await tick()
  assert.equal(a.current(), '29')
  assert.equal(a.meta.tempListMeta.id, 'kw__42')
  assert.equal(a.lists.temp.length, 44)
  await a.player.playNext(true)
  assert.equal(a.current(), '30')
  await a.startBoard('kg__42', rows(30, 0, 'kg'), 22)
  await tick()
  assert.equal(a.current(), '22')
  assert.equal(a.meta.tempListMeta.id, 'board__kg__42')
  assert.equal(a.lists.temp[22].source, 'kg')
  assert.deepEqual(requests, [['playlist', 'kw', '42', 1], ['board', 'kg', '42', 1]])
})

test('A → B → A and later favorites beat slow completions; source changes in shuffle never leak old history', async() => {
  const a = app()
  const fetches = []
  const tap = async(id, songs) => {
    const task = pending()
    fetches.push(task)
    return a.queue.playSourceQueue({ id, rows: songs, all: () => task.promise })
  }
  a.setMode('random')
  await tap('A', [song('old')])
  await tap('B', [song('B')])
  await tap('A', [song('new')])
  fetches[0].resolve([song('old'), song('bad')])
  fetches[1].resolve([song('B'), song('bad')])
  await tick()
  assert.deepEqual(ids(a.lists.temp), ['new'])
  assert.deepEqual(a.state.playedList.map(row => row.musicInfo.id), ['new'])
  await a.player.playListById('love', '2')
  fetches[2].resolve([song('new'), song('late')])
  await tick()
  assert.equal(a.current(), '2')
  assert.equal(a.writes.length, 3)
  assert.equal(a.state.playInfo.playerListId, 'love')
})

test('same queue selection preserves play-later tracks; selecting one pending row only consumes it', async() => {
  const a = app()
  const items = [song(31), song(32)].map(musicInfo => ({ listId: 'extra', isTempPlay: true, musicInfo }))
  await a.player.playListById('love', '7')
  a.state.tempPlayList.push(...items)
  await a.player.playQueueTrack('love', '2')
  await a.player.playQueueTrack('mine', '8')
  await a.player.playUpcomingTrack(1, '31')
  assert.equal(a.current(), '2')
  assert.equal(a.state.tempPlayList.length, 2)
  await a.player.playUpcomingTrack(1, '32')
  assert.equal(a.current(), '32')
  assert.equal(a.state.playInfo.playerListId, 'love')
  await a.player.playNext(true)
  assert.equal(a.current(), '31')
  await a.player.playNext(true)
  assert.equal(a.current(), '5')
  assert.deepEqual(ids(a.lists.love), ['7', '2', '5'])
})

test('ordered stops at the end; list loop, single loop, disabled and manual stepping keep their meanings', async() => {
  const a = app()
  for (const [mode, expected] of [['list', '5'], ['listLoop', '7'], ['singleLoop', '5'], ['none', '5']]) {
    a.setMode(mode)
    await a.player.playListById('love', '5')
    const ref = a.state.playMusicInfo
    await a.player.playNext(true)
    assert.equal(a.current(), expected, mode)
    assert.equal(ref === a.state.playMusicInfo, ['list', 'none'].includes(mode))
    await a.player.playListById('love', '5')
    await a.player.playNext()
    assert.equal(a.current(), '7')
    await a.player.playPrev()
    assert.equal(a.current(), '5')
  }
  await a.player.playListById('mine', '8')
  await a.player.playListById('love', 'not-found')
  assert.equal(a.state.playInfo.playerListId, 'mine')
  assert.equal(a.current(), '8')
})

test('shuffle does not immediately repeat at cycle boundaries, and old Next cannot steal newer playback', async() => {
  const a = app()
  a.setMode('random')
  await a.player.playListById('love', '5')
  const seen = [a.current()]
  for (let i = 0; i < 3; i++) {
    const preload = await a.player.getNextPlayMusicInfo()
    await a.player.playNext(true)
    assert.equal(preload.musicInfo.id, a.current())
    seen.push(a.current())
  }
  assert.equal(new Set(seen.slice(0, 3)).size, 3)
  assert.notEqual(seen[2], seen[3])
  a.setMode('listLoop')
  await Promise.all([a.player.playNext(), a.player.playListById('mine', '9')])
  assert.equal(a.current(), '9')
})

test('one-based links select from the full queue past the first 30 songs, clamping oversized positions', async() => {
  const a = app(async() => page(rows(41), 41, 100))
  await a.link('kw', 'new%20list', 31)
  assert.equal(a.current(), '30')
  assert.equal(a.meta.tempListMeta.id, 'kw__new list')
  await a.link('kw', 'new%20list', 5000)
  assert.equal(a.current(), '40')
  await a.link('kw', 'new%20list', 30)
  await tick()
  assert.equal(a.current(), '29')
  assert.equal(a.lists.temp.length, 41)
})

test('native page sizes need not be multiples of 30; scrolling and playback share a single native cursor', async() => {
  for (const size of [8, 30, 31, 60, 100, 1000]) {
    const calls = []
    const songs = rows(221)
    const p = pages.createSourcePages(async(source, id, num) => {
      calls.push(num)
      await tick()
      return page(songs.slice((num - 1) * size, num * size), songs.length, size, num)
    })
    const [first, second, all] = await Promise.all([p.page('kw', '1', 1), p.page('kw', '1', 2), p.all('kw', '1')])
    assert.deepEqual(ids(first.list), ids(songs.slice(0, 30)))
    assert.deepEqual(ids(second.list), ids(songs.slice(30, 60)))
    assert.deepEqual(ids(all), ids(songs))
    assert.deepEqual(calls, Array.from({ length: Math.ceil(221 / size) }, (_, i) => i + 1))
  }
})

test('missing native pages do not masquerade as completion, manual retry resumes the missing page', async() => {
  const calls = []
  const a = app(async(kind, source, id, num) => {
    calls.push(num)
    if (num === 2 && calls.length === 2) return page([], 71, 40, 2)
    return page(num === 1 ? rows(40) : rows(31, 40), 71, 40, num)
  })
  await a.startList('1', 'kw')
  await tick()
  assert.equal(a.lists.temp.length, 30)
  assert.equal(a.warnings.length, 1)
  await a.startList('1', 'kw')
  await tick()
  assert.deepEqual(calls, [1, 2, 2])
  assert.deepEqual(ids(a.lists.temp), ids(rows(71)))
})

test('truncated full response refuses replacement and refetches on the next tap', async() => {
  let attempts = 0
  const a = app(async() => page(rows(++attempts === 1 ? 32 : 34), 34, 100))
  await a.startList('1', 'kw')
  await tick()
  assert.equal(a.warnings.length, 1)
  assert.equal(a.lists.temp.length, 30)
  await a.startList('1', 'kw')
  await tick()
  assert.equal(a.lists.temp.length, 34)
  assert.equal(attempts, 2)
})

test('refresh invalidates old native reads and a reordered background response cannot replace visible rows', async() => {
  const slow = pending()
  let i = 0
  const a = app(async() => ++i === 1 ? slow.promise : page(rows(5, 10)))
  const old = a.board.getListDetail('kw__17', 1)
  await a.board.getListDetail('kw__17', 1, true)
  slow.resolve(page(rows(2)))
  await assert.rejects(old, /Replaced/)
  await a.startBoard('kw__17', [song('selected')], 0)
  await tick()
  assert.deepEqual(ids(a.lists.temp), ['selected'])
  assert.equal(a.warnings.length, 1)
})

test('KG shared lists use existing ID or original chain adapter without an opaque third-party script', async() => {
  const kg = load('src/utils/musicSdk/kg/songList.js', {
    '../../request': {}, '../../index': {}, './util': {}, './album': defaultModule({}),
  }).default
  const calls = []
  kg.createHttp = async () => ({ id: 1357 })
  kg.getListDetailBySpecialId = async (id,page) => { calls.push([id,page]); return 'detail' }
  kg.getUserListDetail5 = async chain => { calls.push(chain); return 'share' }
  assert.equal(await kg.getUserListDetail3('fixture', 2), 'detail')
  kg.getListDetailBySpecialId = async () => { throw Error('offline') }
  assert.equal(await kg.getUserListDetail3('fallback', 2), 'share')
  kg.createHttp = async () => ({ id: 'bad?id=123' })
  assert.equal(await kg.getUserListDetail3('invalid', 2), 'share')
  assert.deepEqual(calls, [[1357, 2], 'fallback', 'invalid'])
})

test('album playback requires an exact supported album ID and sends it to the provider album adapter', async() => {
  for (const source of ['kw', 'kg', 'mg']) {
    const calls = []
    const albumPage = async(id, n) => {
      calls.push([id, n])
      return page(rows(2, 4, source), 2, 30, n, source)
    }
    const native = load('src/utils/musicSdk/' + source + '/songList.js', {
      '../../request': {}, '../../index': {}, './util': {}, './musicInfo': {},
      './musicSearch': {}, './utils/index': {}, './album': defaultModule({ getAlbumListDetail: albumPage, getAlbumDetail: albumPage }),
    }).default
    const a = app(async(kind, provider, id, num) => native.getListDetail(id, num))
    const item = { ...song('selected', source), meta: { albumId: '12345' } }
    assert.equal(a.album.canPlayAlbum(item), true)
    await a.album.playAlbum(item)
    assert.deepEqual(calls, [['12345', 1]])
    assert.equal(a.meta.tempListMeta.id, source + (source === 'kw' ? '__digest-13__' : '__album__') + '12345')
    assert.deepEqual(ids(a.lists.temp), ['4', '5'])
  }
  const a = app()
  for (const [source, albumId] of [['local', '123'], ['wy', '123'], ['tx', '123'], ['kw', ''], ['kw', '12&13'], ['mg', 0], ['kg', 1.2], ['kg', Number.MAX_SAFE_INTEGER + 1]]) {
    const item = { ...song('x', source), meta: { albumId, albumName: 'same title' } }
    assert.equal(a.album.canPlayAlbum(item), false)
    await a.album.playAlbum(item)
  }
  assert.equal(a.writes.length, 0)
})

test('an album adapter sending tracks from another edition cannot overwrite playback', async() => {
  const a = app(async() => page([{ ...song('x'), meta: { albumId: '999' } }]))
  await a.album.playAlbum({ ...song('a'), meta: { albumId: '100' } })
  assert.deepEqual(a.writes, [])
  assert.equal(a.warnings.length, 1)
})

test('history plays the displayed order of available tracks and supersedes delayed online queues', async() => {
  const delay = pending()
  const a = app(async() => delay.promise)
  const old = a.startList('slow', 'kw')
  await a.queue.playDiscoveryTracks([song(21), song(12, 'local'), song(3)], 1, 'history')
  delay.resolve(page(rows(2)))
  await old
  assert.equal(a.meta.tempListMeta.id, 'history')
  assert.equal(a.current(), '12')
  await a.player.playNext(true)
  assert.equal(a.current(), '3')
  assert.deepEqual(ids(a.lists.temp), ['21', '12', '3'])
})

test('online row and menu use the source handler even on upgraded installs with the old setting disabled', () => {
  const component = props => props
  const jsx = (type, props) => ({ type, ...props })
  const selected = []
  const item = song('12')
  const mock = {
    react: {
      useRef: current => ({ current }), useImperativeHandle() {}, useMemo: fn => fn(),
      useState: value => [value, () => {}], forwardRef: value => value,
    },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { View: 'view', FlatList: 'flat', RefreshControl: 'refresh' },
    '@/store/theme/hook': { useTheme: () => ({}) }, '@/store/setting/hook': { useSettingValue: () => true },
    '@/store/setting/state': defaultModule({ setting: { 'list.isClickPlayList': false } }),
    '@/utils/tools': { createStyle: x => x, getRowInfo: () => ({ rowNum: 1 }) },
    '@/lang': {}, '@/components/common/Text': {},
    './ListItem': defaultModule(component), './List': defaultModule(component),
    './ListMenu': defaultModule('menu'), './MultipleModeBar': defaultModule(component),
    '@/components/MusicMultiAddModal': defaultModule(component), '@/components/MusicAddModal': defaultModule(component),
    './listAction': { handlePlay: song => selected.push(['default', song.id]) },
  }
  const props = { onPlayList: (index, row) => selected.push(['queue', row.id, index]) }
  const list = load('src/components/OnlineList/List.tsx', mock, { requestAnimationFrame: cb => cb() }).default
  const menu = load('src/components/OnlineList/index.tsx', mock).default
  list(props).renderItem({ item, index: 4 }).onPress(item, 4)
  menu(props).children.find(node => node.type === 'menu').onPlay({ musicInfo: item, index: 4 })
  list({}).renderItem({ item, index: 4 }).onPress(item, 4)
  assert.deepEqual(selected, [['queue', '12', 4], ['queue', '12', 4], ['default', '12']])
})

test('explicit songlist order skips unsupported first track only when a replacement queue can start', async() => {
  const a = app()
  a.setMode('random')
  await a.startList('seq', 'kw', [song('unsupported','other'), song('first','kw'), song('next','kw')], 0, true)
  assert.equal(a.current(), 'first')
  assert.equal(a.mode(), 'list')
  await a.player.playNext(true)
  assert.equal(a.current(), 'next')
  await a.player.playNext(true)
  assert.equal(a.current(), 'next')
})

test('an unavailable explicit collection and a superseded first page preserve the current mode and track', async() => {
  const a = app()
  a.setMode('random')
  await a.player.playListById('love', '7')
  await a.queue.playSourceQueue({
    id: 'blocked', rows: [song('excluded', 'other')], ordered: true,
    all: async() => { throw Error('do not request later pages for an unsupported start') },
  })
  assert.equal(a.current(), '7')
  assert.equal(a.mode(), 'random')
  assert.deepEqual(a.writes, [])
  assert.ok(a.warnings.length)

  const deferred = pending()
  const stale = a.queue.playSourceQueue({ id: 'deferred', ordered: true, first: () => deferred.promise, all: async() => [] })
  await a.player.playListById('mine', '8')
  deferred.resolve(page([song('late')]))
  await stale
  assert.equal(a.current(), '8')
  assert.equal(a.mode(), 'random')
  assert.deepEqual(a.writes, [])
})

test('an empty first page and an ordinary row click never change playback mode', async() => {
  const a = app(async(_kind, source, id) => id === 'nothing' ? page([], 0, 30, 1, source) : page([song('a'), song('b')]))
  a.setMode('listLoop')
  await a.startList('nothing', 'kw', undefined, 0, true)
  assert.equal(a.mode(), 'listLoop')
  await a.startList('shown', 'kw', [song('a'), song('b')], 1)
  assert.equal(a.current(), 'b')
  assert.equal(a.mode(), 'listLoop')
})

test('filling a queue refuses a matching ID from a different source', async() => {
  const a = app()
  await a.queue.playSourceQueue({
    id: 'mixed', rows: [song('same','kw')],
    all: async() => [song('same','kg'), song('wrong-suffix','kg')],
  })
  await tick()
  assert.deepEqual(a.lists.temp.map(x => [x.source,x.id]), [['kw','same']])
  assert.equal(a.writes.length, 1)
})

test('explicit album and chart calls carry order through the actual dispatcher', async() => {
  const a = app(async(kind,source,id,n) => page([song('a',source),song('b',source)], 2, 2, n, source))
  a.setMode('random')
  await a.startBoard('kg__4', [song('chart','kg')], 0, true)
  assert.equal(a.mode(),'list')
  assert.equal(a.current(),'chart')
  a.setMode('random')
  await a.album.playAlbum({...song('loose','kw'),meta:{albumId:'4'}}, true)
  assert.equal(a.mode(),'list')
  assert.equal(a.current(),'a')
})

test('collection entry picks the explicit list-repeat or single-repeat mode, without rewriting the source queue', async() => {
  const data = [song('blocked', 'wy'), song('a'), song('b')]
  const a = app(async() => page(data))
  await a.startList('42', 'kw', data, 0, 'listLoop')
  assert.equal(a.current(), 'a')
  assert.equal(a.mode(), 'listLoop')
  assert.deepEqual(ids(a.lists.temp), ['blocked', 'a', 'b'])

  await a.startBoard('kw__42', data, 0, 'singleLoop')
  assert.equal(a.mode(), 'singleLoop')
  assert.equal(a.current(), 'a')
  await a.player.playNext(true)
  assert.equal(a.current(), 'a')
})

test('collection with first page all disabled starts from an available later page, then retains earlier rows', async() => {
  const first = [song('blocked-1', 'wy'), song('blocked-2', 'wy')]
  const full = [...first, song('a')]
  const a = app()
  let reads = 0
  await a.queue.playSourceQueue({
    id: 'blocked-first', first: async() => page(first, 3),
    all: async() => { reads++; return full }, ordered: true,
  })
  assert.equal(reads, 1)
  assert.equal(a.current(), 'a')
  assert.equal(a.mode(), 'list')
  assert.deepEqual(ids(a.lists.temp), ['blocked-1', 'blocked-2', 'a'])
})

test('newer favorites shuffle or empty input never swaps to stale online queue or forces the old mode', async() => {
  const late = pending()
  const a = app(async() => late.promise)
  const old = a.startList('delayed', 'kw', undefined, 0, 'listLoop')
  const love = [song('disabled', 'wy'), song('yes')]
  a.lists.love = love
  await a.queue.playLocalCollection('love', love, 'random')
  late.resolve(page(rows(3)))
  await old
  assert.equal(a.mode(), 'random')
  assert.equal(a.state.playInfo.playerListId, 'love')
  assert.equal(a.current(), 'yes')
  assert.equal(a.writes.length, 0)

  await a.queue.playLocalCollection('love', [song('another-disabled', 'wy')], 'singleLoop')
  assert.equal(a.mode(), 'random')
  assert.equal(a.current(), 'yes')
  assert.equal(a.warnings.length, 1)
})

test('Play on recommended card keeps configured mode, disabled provider is reported without replacing queue', async() => {
  const a = app(async() => page([song('good'), song('other')]))
  a.setMode('singleLoop')
  await a.queue.playDiscoveryPlaylist({ id: 'home', source: 'kw' })
  assert.equal(a.current(), 'good')
  assert.equal(a.mode(), 'singleLoop')
  assert.deepEqual(ids(a.lists.temp), ['good', 'other'])
  await a.queue.playDiscoveryPlaylist({ id: 'disabled-home', source: 'wy' })
  assert.equal(a.current(), 'good')
  assert.equal(a.mode(), 'singleLoop')
  assert.equal(a.writes.length, 1)
  assert.match(a.warnings.at(-1), /没有已启用/)
})

test('late second page looking for enabled tracks cannot replace new queue or commit its stale mode', async() => {
  const late = pending()
  const a = app()
  const prefix = [song('disabled', 'wy')]
  const old = a.queue.playSourceQueue({
    id: 'old', first: async() => page(prefix, 2),
    all: async() => late.promise, ordered: 'singleLoop',
  })
  await tick()
  await a.startBoard('kw__new', [song('latest')], 0, 'list')
  late.resolve([...prefix, song('late')])
  await old
  await tick()
  assert.equal(a.current(), 'latest')
  assert.equal(a.mode(), 'list')
  assert.equal(a.meta.tempListMeta.id, 'board__kw__new')
  assert.equal(a.writes.length, 1)
})

test('current-mode Play all keeps legacy no-autoplay, and late playlist never restores a stale mode', async() => {
  const late = pending()
  const a = app(async() => late.promise)
  a.setMode('none')
  await a.queue.playLocalCollection('love', a.lists.love, 'current')
  assert.equal(a.current(), '7')
  assert.equal(a.mode(), 'none')
  const pendingPlay = a.startList('slow', 'kw', undefined, 0, 'current')
  a.setMode('singleLoop')
  late.resolve(page([song('first'), song('second')]))
  await pendingPlay
  assert.equal(a.current(), 'first')
  assert.equal(a.mode(), 'singleLoop')
  await a.player.playNext(true)
  assert.equal(a.current(), 'first')
})

test('cycling the active player does not change its track, position, or queue; later mode wins over explicit pending mode', async() => {
  const late = pending()
  const a = app(async() => late.promise)
  a.setMode('list')
  await a.player.playListById('love', '2')
  a.state.progress.nowPlayTime = 133
  a.state.tempPlayList.push({ listId: 'mine', musicInfo: song('later'), isTempPlay: true })
  const activeTrack = a.state.playMusicInfo
  const queue = a.lists.love
  const upcoming = [...a.state.tempPlayList]
  const pendingPlay = a.startList('slow-explicit', 'kw', undefined, 0, 'singleLoop')
  a.cycleMode()
  assert.equal(a.mode(), 'random')
  assert.equal(a.state.playMusicInfo, activeTrack)
  assert.equal(a.state.progress.nowPlayTime, 133)
  assert.equal(a.lists.love, queue)
  assert.deepEqual(a.state.tempPlayList, upcoming)
  assert.equal(a.writes.length, 0)
  late.resolve(page([song('one')]))
  await pendingPlay
  assert.equal(a.current(), 'one')
  assert.equal(a.mode(), 'random')
})
