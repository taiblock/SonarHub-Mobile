const test = require('node:test')
const assert = require('node:assert/strict')
const { load, pending } = require('./load-source.cjs')

const path = 'src/core/leaderboardVisibility.ts'
const list = ['one', 'two', 'three'].map(id => ({ id }))
const ids = rows => rows.map(row => row.id)
const fixture = storage => load(path, {
  '@/plugins/storage': storage,
  react: { useEffect() {}, useSyncExternalStore(subscribe, get) { return { subscribe, get } } },
})

test('legacy / empty selection is safe and order follows the actual provider catalog', () => {
  const { visibleLeaderboardBoards: visible } = fixture({})
  assert.deepEqual(ids(visible(list)), ['one', 'two', 'three'])
  assert.deepEqual(ids(visible(list, ['obsolete', 'two'])), ['one', 'three'])
  assert.deepEqual(ids(visible(list, ['three', 'one', 'two'])), ['one'])
  assert.deepEqual(ids(visible([], ['two'])), [])
})

test('provider filters persist independently, notify only after success and reload from disk', async () => {
  let disk
  let failure = false
  let reads = 0
  const storage = {
    async getData() { reads++; return disk },
    async saveData(k, next) { if (failure) throw Error('disk'); disk = next },
  }
  const a = fixture(storage)
  await Promise.all([a.loadLeaderboardVisibility(), a.loadLeaderboardVisibility()])
  assert.equal(reads, 1)
  let changes = 0
  a.useLeaderboardVisibility().subscribe(() => changes++)
  await Promise.all([a.saveLeaderboardVisibility('kw', ['one', 'one']), a.saveLeaderboardVisibility('wy', ['three'])])
  assert.equal(changes, 2)
  failure = true
  await assert.rejects(a.saveLeaderboardVisibility('kw', ['two']), /disk/)
  assert.equal(changes, 2)
  const fresh = fixture(storage)
  await fresh.loadLeaderboardVisibility()
  assert.deepEqual(ids(fresh.visibleLeaderboardBoards(list, fresh.readLeaderboardVisibility('kw'))), ['two', 'three'])
  assert.deepEqual(ids(fresh.visibleLeaderboardBoards(list, fresh.readLeaderboardVisibility('wy'))), ['one', 'two'])
})

test('sheet checks only change the draft, retain one board, and commit hidden IDs on Save', async () => {
  let states = []
  let index = 0
  const h = (type, props) => ({ type, props })
  const defaultModule = value => ({ __esModule: true, default: value })
  const rn = Object.fromEntries(['FlatList','Modal','Pressable','View'].map(name => [name, name]))
  let viewport = { width: 360, height: 720, fontScale: 1 }
  rn.useWindowDimensions = () => viewport
  rn.StyleSheet = { create: s => s, absoluteFill: {}, hairlineWidth: 1 }
  const visibility = fixture({})
  const Screen = load('src/screens/Home/Views/Leaderboard/Vertical/BoardSettings.tsx', {
    react: {
      useState(initial) {
        const pos = index++
        if (!(pos in states)) states[pos] = typeof initial === 'function' ? initial() : initial
        return [states[pos], next => { states[pos] = next }]
      },
    },
    'react/jsx-runtime': { jsx: h, jsxs: h },
    'react-native': rn,
    '@/components/common/Text': defaultModule('Text'),
    '@/components/common/HeaderControlButton': defaultModule('Button'),
    '@/components/common/headerControl': load('src/components/common/headerControl.ts', {}),
    '@/components/common/InterfaceDensity': { useInterfaceDensity: () => load('src/components/common/headerControl.ts', {}).densityFor('compact') },
    '@/store/theme/hook': { useTheme: () => ({}) }, '@/lang': { useI18n: () => key => key },
    '@/core/leaderboardVisibility': visibility,
  }).default
  const all = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]
  let writes = []
  let closed = 0
  let started = 0
  let failure = false
  const render = () => {
    index = 0
    return Screen({ boards: all, hidden: ['c'], active: 'a', onPlayCurrent: () => { started++ }, onClose: () => { closed++ }, onSave: async ids => {
      if (failure) throw Error('disk')
      writes.push(ids)
    } })
  }
  const find = (tree, pred) => {
    if (Array.isArray(tree)) return tree.map(node => find(node, pred)).find(Boolean)
    if (tree?.type) return pred(tree) ? tree : find(tree.props.children, pred)
  }
  const btn = label => find(render(), n => n.type === 'Button' && n.props.label === label)
  const row = i => find(render(), n => n.type === 'FlatList').props.renderItem({ item: all[i] })
  const header = () => find(render(), n => n.type === 'FlatList').props.ListHeaderComponent
  assert.equal(header(), undefined)
  for (viewport of [{ width: 620, height: 280, fontScale: 1 }, { width: 320, height: 580, fontScale: 1.6 }]) {
    // The heading and quick picks must not push the list off a short screen.
    assert.ok(find(header(), n => n.type === 'Button' && n.props.label === '只留当前'))
    assert.ok(btn('保存设置'))
    assert.ok(btn('取消'))
    assert.equal(find(header(), n => n.type === 'Button' && n.props.label === '保存设置'), undefined)
    assert.equal(row(2).props.accessibilityState.checked, false)
  }
  viewport = { width: 360, height: 720, fontScale: 1 }
  assert.equal(row(2).props.accessibilityState.checked, false)
  row(1).props.onPress()
  row(0).props.onPress()
  assert.equal(row(0).props.accessibilityState.checked, true)
  assert.ok(find(render(), n => n.props.children === '至少保留一个榜单'))
  assert.deepEqual(writes, [])
  btn('play_all').props.onPress()
  assert.equal(started, 1)
  assert.equal(closed, 0)
  assert.deepEqual(writes, [])
  assert.equal(row(1).props.accessibilityState.checked, false)
  btn('全选').props.onPress()
  assert.ok(all.every((_, i) => row(i).props.accessibilityState.checked))
  btn('只留当前').props.onPress()
  assert.ok(!row(1).props.accessibilityState.checked)
  failure = true
  btn('保存设置').props.onPress()
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(find(render(), n => n.props.children === '保存失败，请重试'))
  assert.equal(closed, 0)
  failure = false
  btn('保存设置').props.onPress()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(writes, [['b', 'c']])
  assert.equal(closed, 1)
  states = []
  btn('取消').props.onPress()
  assert.equal(closed, 2)
  assert.equal(writes.length, 1)
})
