const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule, pending, tick } = require('./load-source.cjs')

const file = id => ({ id, source: 'kw', name: id })
const page = (...ids) => ({ list: ids.map(file), total: ids.length })
function playback() {
  const requests = []
  const writes = []
  const warnings = []
  const playing = []
  const player = { playMusicInfo: {}, playInfo: { playerListId: 'temp' } }
  const lists = { tempListMeta: {} }
  const fetch = (...args) => {
    const p = pending()
    requests.push({ args, ...p })
    return p.promise
  }
  const handlers = load('src/core/discoveryPlayback.ts', {
    '@/config/constant': { LIST_IDS: { TEMP: 'temp' } },
    '@/utils/tools': { toast: text => warnings.push(text), assertApiSupport: () => true },
    './collectionOrder': { setOrderedPlayback() {} },
    '@/store/player/state': defaultModule(player),
    '@/store/list/state': defaultModule(lists),
    './list': { setTempList: async(id, list) => { lists.tempListMeta.id = id; writes.push([id, list.map(s => s.id)]) } },
    './player/player': { playList: async(id, index) => { player.playMusicInfo = { id, index }; playing.push([id, index]) } },
    './songlist': { getListDetail: fetch, getListDetailAll: fetch },
  })
  return { ...handlers, requests, writes, warnings, playing, player, lists }
}

test('play next to a cover starts page one before fetching the rest; later pages do not restart the song', async() => {
  const app = playback()
  const op = app.playDiscoveryPlaylist(file('p1'))
  assert.deepEqual(app.requests[0].args, ['p1', 'kw', 1])
  app.requests[0].resolve({ ...page('a'), total: 3 })
  await op
  assert.deepEqual(app.playing, [['temp', 0]])
  assert.deepEqual(app.requests[1].args, ['kw', 'p1'])
  app.requests[1].resolve(page('a', 'b', 'c').list)
  await tick()
  assert.deepEqual(app.writes, [['kw__p1', ['a']], ['kw__p1', ['a', 'b', 'c']]])
  assert.deepEqual(app.playing, [['temp', 0]])
})

test('a late card response cannot replace a newer playlist or a later external song change', async() => {
  const app = playback()
  const slow = app.playDiscoveryPlaylist(file('slow'))
  const fast = app.playDiscoveryPlaylist(file('fast'))
  app.requests[1].resolve(page('fast'))
  await fast
  app.requests[0].resolve(page('slow'))
  await slow
  assert.deepEqual(app.writes, [['kw__fast', ['fast']]])
  const third = app.playDiscoveryPlaylist(file('third'))
  app.player.playMusicInfo = { id: 'another screen' }
  app.requests[2].resolve(page('third'))
  await third
  assert.deepEqual(app.writes, [['kw__fast', ['fast']]])
})

test('an older full-list fetch is ignored after picking a specific daily suggestion by index', async() => {
  const app = playback()
  const first = app.playDiscoveryPlaylist(file('slow'))
  app.requests[0].resolve({ ...page('a'), total: 2 })
  await first
  await app.playDiscoveryTracks(page('track1', 'track2').list, 1)
  app.requests[1].resolve(page('a', 'b').list)
  await tick()
  assert.deepEqual(app.writes.map(([id, list]) => list), [['a'], ['track1', 'track2']])
  assert.deepEqual(app.playing, [['temp', 0], ['temp', 1]])
})

test('empty, unreachable or invalid selections keep previous playback and display a failure', async() => {
  const app = playback()
  const first = app.playDiscoveryPlaylist(file('empty'))
  app.requests[0].resolve(page())
  await first
  const second = app.playDiscoveryPlaylist(file('fail'))
  app.requests[1].reject(Error('offline'))
  await second
  await app.playDiscoveryTracks(page('track1').list, 99)
  assert.equal(app.warnings.length, 3)
  assert.equal(app.playing.length, 0)
  assert.equal(app.writes.length, 0)
})
