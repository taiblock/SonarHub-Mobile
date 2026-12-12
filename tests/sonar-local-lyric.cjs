const test = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load-source.cjs')
function fixture({ embedded = null, sidecar = '[00:01.00]Line', size = 24, unreadable = false } = {}) {
  const calls = []
  const local = load('src/core/music/local.ts', {
    '@/utils/data': { saveLyric() {} }, '@/core/list': {}, '@/utils/music': {},
    '@/utils/localMediaMetadata': { readLyric: async path => { calls.push(['embedded', path]); return embedded } },
    '@/utils/fs': {
      stat: async path => { calls.push(['stat', path]); if (unreadable) throw Error('Denied'); return { size } },
      readFile: async path => { calls.push(['read', path]); return sidecar },
    },
    './utils': {
      buildLyricInfo: lyric => lyric,
      getCachedLyricInfo: async () => null,
      getOnlineOtherSourceLyricByLocal: async () => { calls.push(['online']); return { lyricInfo: { lyric: 'online' }, isFromCache: true } },
    },
  })
  return { calls, get: (path, options) => local.getLyricInfo({ musicInfo: { meta: { filePath: path } }, isRefresh: false, ...options }) }
}
test('local companion with an exact basename wins over online', async () => {
  const f = fixture()
  assert.equal((await f.get('file:///music/a.b.wav')).lyric, '[00:01.00]Line')
  assert.deepEqual(f.calls, [['embedded', 'file:///music/a.b.wav'], ['stat', '/music/a.b.lrc'], ['read', '/music/a.b.lrc']])
})
test('embedded lyrics keep precedence; refresh still uses configured fallback', async () => {
  const f = fixture({ embedded: '[00:01]Inside' })
  assert.equal((await f.get('/music/a.wav')).lyric, '[00:01]Inside')
  assert.deepEqual(f.calls, [['embedded', '/music/a.wav']])
  const g = fixture()
  assert.equal((await g.get('/music/a.wav', { isRefresh: true })).lyric, 'online')
  assert.deepEqual(g.calls, [['online']])
})
test('do not probe siblings of content URI, remote, extensionless or relative paths', async () => {
  for (const path of ['content://media/external/19', 'https://example.test/a.wav', '/music/plain', '/music/.hidden', 'a.wav', '//server/a.wav']) {
    const f = fixture()
    assert.equal((await f.get(path)).lyric, 'online')
    assert.deepEqual(f.calls, [['embedded', path], ['online']])
  }
})
test('unreadable, oversize and non-timed text retain fallback without changing permissions', async () => {
  const denied = fixture({ unreadable: true })
  assert.equal((await denied.get('/music/a.wav')).lyric, 'online')
  const large = fixture({ size: 524289 })
  assert.equal((await large.get('/music/a.wav')).lyric, 'online')
  assert.equal(large.calls.some(([kind]) => kind === 'read'), false)
  const notLrc = fixture({ sidecar: '[ti:Only metadata]' })
  assert.equal((await notLrc.get('/music/a.wav')).lyric, 'online')
})
