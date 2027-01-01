const test = require('node:test')
const assert = require('node:assert/strict')
const { pending, tick, load } = require('./load-source.cjs')
const { id, song, grant, ok, board, detail, app, retryFixture } = require('./wy-fixtures.cjs')

test('all 小芸 chart entries retain their own ID through the list screen, including the four visible tabs', async() => {
  const a = app(({ form }) => form.id ? board([Number(form.id)], {}, form.id) : detail(JSON.parse(form.ids)))
  const charts = await a.core.getBoardsList('wy')
  assert.ok(charts.length >= 40)
  for (const label of ['飙升榜', '新歌榜', '热歌榜', '黑胶VIP爱听榜']) assert.ok(charts.some(row => row.name === label))
  for (const item of charts) {
    await a.select(item.bangid)
    assert.equal(a.state.listDetailInfo.id, item.id)
    assert.deepEqual(a.rendered.at(-1).ids, [Number(item.bangid)])
    assert.equal(a.statuses.at(-1).state, 'end')
  }
})

test('complete chart metadata requires no second lookup, follows trackIds, ignores foreign or duplicate songs', async() => {
  const a = app(() => ok({ playlist: { id, trackIds: [{ id: 2 }, { id: 1 }], tracks: [song(1), song(2), song(3), song(2)] },
    privileges: [grant(3), grant(1), grant(2)] }))
  await a.select()
  assert.deepEqual(a.rendered.at(-1).ids, [2, 1])
  assert.equal(a.calls.length, 1)
  assert.equal(a.state.listDetailInfo.list[0].types.at(-1).type, '320k')
})

test('partial explicit details skip bad rows, absent privileges and unrequested items, preserving the original order', async() => {
  const a = app(({ form }) => form.id ? board([3, 2, 1, 4]) : ok({
    songs: [null, song(1), song(2), song(3), { ...song(4), name: {} }, song(8)],
    privileges: [grant(1), null, grant(3), grant(8), grant(4)],
  }))
  await a.select()
  assert.deepEqual(a.rendered.at(-1).ids, [3, 1])
  assert.equal(a.calls.length, 2)
})

test('track-only playlist with matching permissions works, genuinely empty chart can refresh with a tap', async() => {
  const a = app((_, n) => n === 1 ? board([]) : ok({ playlist: { id, tracks: [song(6)], trackCount: 1 }, privileges: [grant(6)] }))
  await a.select()
  assert.equal(a.calls.length, 1)
  assert.equal(a.statuses.at(-1).state, 'empty')
  a.props.onLoadMore()
  await tick()
  a.flush()
  assert.deepEqual(a.rendered.at(-1).ids, [6])
  assert.equal(a.calls.length, 2)
})

for (const [name, resp, reason] of [
  ['HTTP 503', { statusCode: 503 }, 'chart_busy'],
  ['HTTP 429', { statusCode: 429 }, 'chart_busy'],
  ['application 503', ok({ code: 503 }), 'chart_busy'],
  ['HTTP 403', { statusCode: 403 }, 'chart_access'],
  ['login', ok({ code: 301 }), 'chart_access'],
  ['missing chart', { statusCode: 404 }, 'chart_missing'],
  ['network', new Error('无法连接到服务器'), 'chart_network'],
  ['timeout', new Error('请求超时'), 'chart_timeout'],
  ['invalid HTML', { statusCode: 200, body: '<html>' }, 'chart_format'],
  ['wrong chart', board([3], {}, '3779629'), 'chart_format'],
  ['malformed rows', ok({ playlist: { trackIds: [null, {}, { id: -1 }] } }), 'chart_format'],
  ['empty but count nonzero', board([], { trackCount: 9 }), 'chart_format'],
  ['missing ids', ok({ playlist: {} }), 'chart_format'],
]) {
  test('chart screen classifies ' + name + ' once, no automatic retry or chart substitution', async() => {
    const a = app(() => { if (resp instanceof Error) throw resp; return resp })
    await a.select()
    assert.equal(a.calls.length, ['network', 'invalid HTML'].includes(name) ? 2 : 1)
    assert.equal(a.calls[0].form.id, id)
    assert.equal(a.statuses.at(-1).state, 'error')
    assert.equal(a.statuses.at(-1).feedback?.key, reason)
    assert.deepEqual(a.rendered.at(-1).ids, [])
  })
}

test('detail failures retain their causes, never accept a song with no matching privilege', async() => {
  for (const [detailResponse, reason] of [
    [{ statusCode: 503 }, 'chart_busy'], [ok({ code: 403 }), 'chart_access'],
    [ok({ songs: [song(1)] }), 'chart_format'], [ok({ songs: [song(1)], privileges: [grant(3)] }), 'chart_format'],
    [detail([5]), 'chart_format'],
  ]) {
    const a = app(({ form }) => form.id ? board([1]) : detailResponse)
    await a.select()
    assert.equal(a.calls.length, 2)
    assert.equal(a.statuses.at(-1).feedback?.key, reason)
    assert.deepEqual(a.rendered.at(-1).ids, [])
  }
})

test('failed first page allows one manual retry, duplicate taps do not enqueue extra requests', async() => {
  const a = app(({ form }, n) => n === 1 ? { statusCode: 503 } : form.id ? board([4]) : detail([4]))
  await a.select()
  assert.equal(a.statuses.at(-1).state, 'error')
  a.props.onLoadMore(); a.props.onLoadMore()
  await tick(); a.flush()
  assert.deepEqual(a.rendered.at(-1).ids, [4])
  assert.equal(a.statuses.at(-1).state, 'end')
  assert.equal(a.calls.length, 3)
})

test('a failed refresh of visible songs retries page one and replaces rather than appends', async() => {
  const a = retryFixture()
  a.props.onRefresh()
  a.requests[0].reject(new Error('请求超时')); await tick()
  assert.deepEqual(a.state.listDetailInfo.list, [{ id: 'row1' }])
  a.props.onLoadMore(); a.props.onLoadMore()
  assert.equal(a.requests.length, 2)
  assert.equal(a.requests[1].page, 1)
  assert.equal(a.requests[1].refresh, true)
  a.requests[1].resolve({ list: [{ id: 'fresh' }] }); await tick()
  assert.equal(!!a.items.at(-1)[1], false)
  assert.equal(a.status.at(-1)[0], 'idle')
})

test('a failed subsequent page retries the same page and appends', async() => {
  const a = retryFixture()
  a.props.onLoadMore()
  a.requests[0].reject(new Error('请求超时')); await tick()
  a.props.onLoadMore()
  assert.equal(a.requests[1].page, 2)
  assert.equal(!!a.requests[1].refresh, false)
  a.requests[1].resolve({ list: [{ id: 'row2' }] }); await tick()
  assert.equal(a.items.at(-1)[1], true)
})

test('a late error, page or cancelled screen never overwrites a different chart', async() => {
  for (const failed of [false, true]) {
    const p = pending()
    const a = app(({ form }) => form.id === id ? p.promise : form.id ? board([7], {}, form.id) : detail(JSON.parse(form.ids)))
    const first = a.select()
    await a.select('3779629')
    if (failed) p.reject(new Error('请求超时'))
    else p.resolve(board([1]))
    await first
    assert.equal(a.state.listDetailInfo.id, 'wy__3779629')
    assert.deepEqual(a.rendered.at(-1).ids, [7])
    assert.equal(a.statuses.at(-1).state, 'end')
  }
  const p = pending()
  const a = app(({ form }) => form.id ? p.promise : detail([1]))
  const first = a.select()
  a.unmount()
  const length = a.statuses.length
  p.resolve(board([1]))
  await first
  assert.equal(a.statuses.length, length)
  assert.deepEqual(a.rendered.at(-1).ids, [])
})

test('short decimal random values cannot yield invalid AES key lengths on Android', () => {
  const widths = []
  const crypto = load('src/utils/musicSdk/wy/utils/crypto.js', {
    'react-native-quick-base64': { btoa: s => Buffer.from(s).toString('base64') },
    '@/utils/nativeModules/crypto': {
      AES_MODE: {}, RSA_PADDING: {}, newRequestKey: () => '0123456789abcdef',
      aesEncryptSync: (_, key) => { widths.push(Buffer.from(key, 'base64').length); return 'stub' },
      rsaEncryptSync: () => '',
    },
    '../../utils': {},
  }, { Math: { random: () => 0.125 }, Buffer })
  crypto.weapi({ id })
  assert.deepEqual(widths, [16, 16])
})
