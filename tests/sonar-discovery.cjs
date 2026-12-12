// node --test tests/sonar-discovery.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule, tick, pending } = require('./load-source.cjs')
const music = load('src/core/discoveryMusic.ts', {})
const song = (id, singer = '歌手' + id) => ({ id: 'kw__' + id, source: 'kw', singer, name: '歌曲' + id, meta: { picUrl: '' } })
const board = (id, name) => ({ id: 'kw__' + id, name })
const catalog = [board(93, '飙升榜'), board(17, '新歌榜'), board(16, '热歌榜'), board(158, '抖音热歌榜'), board(284, '热评榜')]
const songs = Array.from({ length: 60 }, (_, i) => song(i))
const date = new Date(2026, 11, 12, 13, 55)

test('playlist count never fabricates values and preserves upstream Chinese abbreviations', () => {
  assert.deepEqual([null, undefined, '', 'NaN', -4, '音乐', '0人听', 0, '3200', '15,000', '120000000', '38.2万', '7.1亿次播放'].map(music.listenLabel),
    ['', '', '', '', '', '', '0', '0', '3200', '1.5万', '1.2亿', '38.2万', '7.1亿'])
})

test('daily pick uses local date, no duplicate tracks or overlap; reshuffle affects only personal shelf', () => {
  const candidates = [...songs, ...songs, { ...songs[1], id: 'another-id' }, { id: '', name: 'ignored' }]
  const a = music.rankDiscovery(candidates, [], date)
  const b = music.rankDiscovery(candidates, [], new Date(2026, 11, 12, 23, 59))
  const c = music.rankDiscovery(candidates, [], new Date(2026, 11, 13))
  const d = music.rankDiscovery(candidates, [], date, 1)
  assert.deepEqual(a, b)
  assert.notDeepEqual(a.daily, c.daily)
  assert.deepEqual(a.daily, d.daily)
  assert.notDeepEqual(a.personal, d.personal)
  assert.equal(new Set([...a.daily, ...a.personal].map(s => s.name)).size, 24)
  assert.equal(a.matched, false)
  assert.equal(music.uniqueTracks(candidates).length, 60)
  assert.equal(music.dayStamp(date), '2026-12-12')
})

test('recent artist affinity lifts unheard tracks, penalizes repeats, forgets stale history and survives partial entries', () => {
  const candidate = song(99, '歌手3、嘉宾')
  const history = [{ ...song(3), at: +date - 1000 }, { at: 4 }, { id: 'invalid', at: NaN }]
  const result = music.rankDiscovery([...songs, candidate], history, date)
  assert.equal(result.matched, true)
  assert.equal(result.personal[0].id, candidate.id)
  assert.ok(!result.daily.concat(result.personal).some(s => s.id === 'kw__3'))
  assert.equal(music.rankDiscovery([...songs, candidate], [{ ...song(3), at: +date - 91 * 86400000 }], date).matched, false)
  const small = music.rankDiscovery([song(1, '艺术家'), song(2, '艺术家'), song(1, '艺术家')], [], date)
  assert.equal(small.daily.length + small.personal.length, 2)
})

test('the artist sample and category names reflect the selected provider rather than fixed IDs', () => {
  assert.deepEqual(music.chartArtists([song(1, '甲'), song(2, '乙、甲'), song(3, '乙'), song(4, '未知歌手')]).map(x => [x.name, x.appearances]), [['甲', 2], ['乙', 2]])
  assert.equal(music.findDiscoveryBoards(catalog).hot.name, '热歌榜')
  assert.equal(music.findDiscoveryBoards(catalog).fresh.name, '新歌榜')
  assert.equal(music.findDiscoveryBoards(catalog).douyin.id, 'kw__158')
  assert.equal(music.findDiscoveryBoards(catalog).folk, undefined)
  assert.equal(music.findDiscoveryBoards([board(9, 'TOP500'), board(4, '民谣榜')]).folk.id, 'kw__4')
})

function feed(songlist, leaderboard = {}, keywordSearch) {
  return load('src/core/discoveryFeed.ts', {
    './songlist': songlist,
    './leaderboard': { getBoardsList: async() => catalog, ...leaderboard },
    './discoveryMusic': music,
    '@/store/songlist/state': defaultModule({ sortList: { kw: [{ id: 'new' }], wy: [{ id: 'hot' }] } }),
    '@/utils/musicSdk': defaultModule({ kw: { songList: { search: keywordSearch } } }),
  })
}

test('home and search coalesce same request, serialize different tags on one source, allow another in parallel and recover from failure', async() => {
  const requests = []
  const service = feed({ getList: (...args) => {
    const p = pending()
    requests.push({ p, args })
    return p.promise
  } })
  const first = service.loadPlaylists('kw')
  const same = service.loadPlaylists('kw')
  const later = service.loadPlaylists('kw', 'folk')
  const separate = service.loadPlaylists('wy')
  assert.deepEqual(requests.map(r => r.args.slice(0, 3)), [['kw', '', 'new'], ['wy', '', 'hot']])
  requests[0].p.reject(Error('offline'))
  requests[1].p.resolve({ list: [2] })
  assert.deepEqual((await Promise.allSettled([first, same, separate])).map(r => r.status), ['rejected', 'rejected', 'fulfilled'])
  await tick()
  assert.equal(requests[2].args[1], 'folk')
  requests[2].p.resolve({ list: [1] })
  assert.deepEqual(await later, { list: [1] })
})

test('charts are shared across home and search, refresh on local day rollover, tolerate mixed failure', async() => {
  const calls = []
  const service = feed({}, { getListDetail: async(id, page, refresh) => {
    calls.push({ id, page, refresh })
    if (id === 'kw__17') throw Error('offline')
    return { list: songs }
  } })
  const [a, b] = await Promise.all([service.loadCandidates('kw', 'day1'), service.loadCandidates('kw', 'day1')])
  assert.deepEqual(a, b)
  assert.equal(a.tracks.length, 60)
  assert.equal(a.chartName, '热歌榜')
  assert.equal(calls.length, 2)
  await service.loadCandidates('kw', 'day2')
  assert.equal(calls[2].refresh, true)
})

test('when charts are offline, real playlist tracks are used without claiming an artist ranking', async() => {
  const service = feed({ getList: async() => ({ list: [{ id: 'p' }] }), getListDetail: async() => ({ list: songs }) },
    { getListDetail: async() => { throw Error('offline') } })
  const result = await service.loadCandidates('kw', 'day1')
  assert.equal(result.tracks.length, 60)
  assert.equal(result.popular.length, 0)
  assert.equal(result.chartName, '')
})

test('a topic uses its real chart, then matching provider tag, then an isolated fixed public keyword only', async() => {
  const calls = []
  const service = feed({ getTags: async() => ({ hotTag: [{ id: 'folk', name: '民谣' }] }), getList: async(source, tag) => ({ list: [{ name: tag }] }) },
    { getListDetail: async() => ({ list: songs }) })
  assert.equal((await service.loadTopic('kw', 'douyin', 'a')).label, '抖音热歌榜')
  assert.equal((await service.loadTopic('kw', 'folk', 'a')).playlists[0].name, 'folk')
  const fallback = feed({ getTags: async() => { throw Error('offline') } }, {}, async keyword => {
    calls.push(keyword)
    return { list: [{ source: 'kw', id: '1', name: '旧时民谣' }, { source: 'wy', id: '2', name: '民谣' }, { source: 'kw', id: '3', name: '摇滚' }] }
  })
  const result = await fallback.loadTopic('kw', 'folk', 'a')
  assert.deepEqual(result.playlists.map(p => p.id), ['1'])
  await fallback.loadTopic('kw', 'folk', 'a')
  assert.deepEqual(calls, ['民谣'])
})
