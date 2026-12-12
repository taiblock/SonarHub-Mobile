const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule, tick, pending } = require('./load-source.cjs')
const music = load('src/core/discoveryMusic.ts', {})
const base = 'src/screens/Home/'
const blank = base + 'Views/Search/BlankView/'
const track = id => ({ id, name: id, meta: {}, singer: '乐队 ' + id, source: 'kw' })

function renderKit() {
  const state = []
  const refs = []
  const effects = []
  let pos = 0
  const jsx = (type, props) => ({ type, props })
  const kits = {
    react: {
      memo: fn => fn, forwardRef: fn => fn, useMemo: fn => fn(), useCallback: fn => fn,
      useState: initial => {
        const i = pos++
        if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial
        return [state[i], next => { state[i] = typeof next === 'function' ? next(state[i]) : next }]
      },
      useEffect: fn => effects.push(fn),
      useRef: current => (refs[pos++] ??= { current }),
      useImperativeHandle: (ref, fn) => { ref.current = fn() },
    },
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    'react-native': { View: 'View', Text: 'Text', Modal: 'Modal', FlatList: 'FlatList', ScrollView: 'ScrollView', TouchableOpacity: 'Touch', StyleSheet: { create: x => x, hairlineWidth: 0.5 } },
    'react-native-vector-icons/MaterialCommunityIcons': defaultModule('Icon'),
    '@/components/common/Icon': { Icon: 'Icon' },
    '@/components/common/Text': defaultModule('Text'),
    '@/components/common/Image': defaultModule('Image'),
    '@/store/theme/hook': { useTheme: () => ({}) },
    '@/store/common/hook': { useSourceNames: () => ({ kw: '酷我' }) },
    '@/lang': { useI18n: () => k => k },
    '@/config/constant': { NAV_SHEAR_NATIVE_IDS: {} },
    '@/core/discoveryMusic': music,
    '@/components/common/headerControl': load('src/components/common/headerControl.ts', {}),
    '@/components/common/InterfaceDensity': { useInterfaceDensity: () => load('src/components/common/headerControl.ts', {}).densityFor('compact') },
  }
  const shelf = load(base + 'components/DiscoveryShelf.tsx', kits)
  kits['@/screens/Home/components/DiscoveryShelf'] = shelf
  return { kits, shelf, effects, render: (fn, ...args) => { pos = 0; return fn(...args) } }
}

const nodes = tree => Array.isArray(tree) ? tree.flatMap(nodes) : !tree?.props ? [] : [tree, ...nodes(tree.props.children)]
const touch = (tree, label) => nodes(tree).find(node => node.type === 'Touch' && (node.props.accessibilityLabel === label || node.props.children?.props?.children === label))

test('same 112dp card used by both discovery rails: headset count, separate play and details, 44dp busy button', async() => {
  const { kits, shelf, render } = renderKit()
  const playlist = { source: 'kw', id: 'id1', name: '静听', play_count: '9.8万', img: 'pic' }
  const playing = pending()
  const presses = []
  const Item = load(base + 'Views/SongList/components/Songlist/ListItem.tsx', {
    ...kits, '@/core/discoveryPlayback': { playDiscoveryPlaylist: item => { presses.push('play:' + item.id); return playing.promise } },
  }).default
  const Rail = load(base + 'components/PlaylistRail.tsx', {
    ...kits, './DiscoveryShelf': shelf,
    '@/navigation': { navigations: { pushSonglistDetailScreen: (home, item) => presses.push('open:' + item.id) } },
    '@/store/common/state': defaultModule({ componentIds: { home: 7 } }),
    '../Views/SongList/components/Songlist/ListItem': defaultModule(Item),
  }).default
  const card = title => render(Item, Rail({ title, items: [playlist] }).props.children.props.renderItem({ item: playlist, index: 0 }).props)
  const home = card('全部歌单')
  const search = card('推荐歌单')
  for (const one of [home, search]) {
    assert.equal(one.props.style.width, 112)
    assert.equal(nodes(one).find(n => n.type === 'Image').props.style.height, 112)
    assert.ok(nodes(one).some(n => n.props.name === 'headphones'))
    assert.ok(nodes(one).some(n => n.props.children === '9.8万'))
    assert.equal(touch(one, '播放歌单：静听').props.style[0].height, 44)
  }
  touch(home, '播放歌单：静听').props.onPress()
  touch(home, '播放歌单：静听').props.onPress()
  assert.deepEqual(presses, ['play:id1'])
  assert.equal(touch(card('全部歌单'), '播放歌单：静听').props.disabled, true)
  playing.resolve()
  await tick()
  touch(search, '静听').props.onPress()
  assert.deepEqual(presses, ['play:id1', 'open:id1'])
  assert.equal(touch(card('推荐歌单'), '播放歌单：静听').props.disabled, false)
})

test('search menu is reversible and switches only chosen source-bound sections, history and suggestions appear first', async() => {
  const { kits, render } = renderKit()
  const saved = []
  const sections = load(blank + 'SearchSections.tsx', {
    ...kits, '@/plugins/storage': {}, '@/core/common': {}, '@/store/setting/hook': {},
  })
  const settings = { ...sections.visibleSections({ daily: false, strange: false }), history: true, terms: true }
  const draw = () => render(sections.SearchSections, { provider: 'kw', settings, save: async value => saved.push(value) })
  const open = () => nodes(draw()).find(n => n.props.testID === 'sonar-search-settings').props.onPress()
  open()
  assert.equal(nodes(draw()).filter(n => n.props.accessibilityRole === 'checkbox').length, 9)
  touch(draw(), '民谣').props.onPress()
  touch(draw(), '取消').props.onPress()
  assert.equal(saved.length, 0)
  open()
  assert.equal(touch(draw(), '民谣').props.accessibilityState.checked, true)
  touch(draw(), '抖音精选').props.onPress()
  touch(draw(), '完成').props.onPress()
  await tick()
  assert.equal(saved[0].douyin, false)
  assert.equal(saved[0].daily, false)
  assert.equal(saved[0].folk, true)
  assert.ok(!('strange' in saved[0]))
  const kit2 = renderKit()
  const view = load(blank + 'index.tsx', {
    ...kit2.kits, './SearchSections': { SearchSections: 'settings', useSearchSections: () => ({ settings: saved[0] }) },
    './HistorySearch': defaultModule('history'), './HotSearch': defaultModule('terms'), './RankingShortcuts': defaultModule('charts'),
    '@/screens/Home/components/DiscoveryPicks': { DiscoveryPicks: 'songs', PlaylistPicks: 'playlists', TopicPicks: 'topic', useDiscoveryDay: () => 'day' },
  }).default
  const calls = []
  const rows = kit2.render(view, { source: 'wy', onSearch: (...args) => calls.push(args) }).props.children.props.children.filter(Boolean)
  assert.deepEqual(rows.map(r => r.type), ['history', 'terms', 'settings', 'charts', 'playlists', 'songs', 'topic'])
  assert.equal(rows[4].props.source, 'wy')
  assert.equal(rows[5].props.daily, false)
  assert.equal(rows[6].props.topic, 'folk')
  rows[5].props.onArtist('艺术家')
  assert.deepEqual(calls, [['艺术家', true]])
})

test('all 43 actual compatible chart positions are addressable, per-source hidden IDs remain hidden', async() => {
  const { kits, render } = renderKit()
  const boards = Array.from({ length: 43 }, (_, i) => ({ id: 'kw__' + i, name: '榜单' + i }))
  const hidden = { kw: ['kw__7'] }
  const { visibleLeaderboardBoards } = load('src/core/leaderboardVisibility.ts', { ...kits, '@/plugins/storage': {} })
  const view = load(blank + 'RankingShortcuts.tsx', {
    ...kits, '@/core/leaderboard': { getBoardsList: async() => boards }, '@/store/leaderboard/state': defaultModule({ sources: ['kw'] }),
    '@/core/leaderboardVisibility': { useLeaderboardVisibility: () => hidden, visibleLeaderboardBoards },
    '@/utils/tools': {}, '../../Leaderboard/listAction': {},
  }).default
  const ref = {}
  const draw = () => render(view, { onHasContent() {} }, ref)
  draw()
  ref.current.show('all')
  await tick()
  const data = nodes(draw()).find(n => n.props.testID === 'sonar-search-chart-rail').props.data
  assert.equal(data.length, 42)
  assert.equal(data.at(-1).id, 'kw__42')
  assert.equal(data.find(n => n.id === 'kw__7'), undefined)
})

test('plain search terms share compact 13sp text, full 44dp touch, removal and wrapped expansion', async() => {
  const { kits, shelf, render } = renderKit()
  let deleted = -1
  let cleared = 0
  const History = load(blank + 'HistorySearch.tsx', {
    ...kits, '@/core/search/search': {
      getSearchHistory: async() => ['乐队甲', '乐队乙'],
      removeHistoryWord: index => { deleted = index },
      clearHistoryList: () => { cleared++ },
    },
  }).default
  const visits = []
  const ref = {}
  const draw = () => render(History, { onSearch: keyword => visits.push(keyword), onHasContent() {} }, ref)
  draw(); ref.current.show(); await tick()
  const group = draw()
  assert.equal(group.props.compact, true)
  const terms = shelf.SearchWords(group.props.children.props)
  assert.equal(terms.type, shelf.DiscoveryRail)
  const [first, second] = terms.props.children
  assert.equal(first.props.style.minHeight, 44)
  assert.equal(first.props.style.backgroundColor, undefined)
  assert.equal(first.props.style.borderWidth, undefined)
  assert.equal(first.props.children.props.size, 13)
  first.props.onPress()
  second.props.onLongPress()
  assert.deepEqual(visits, ['乐队甲'])
  assert.equal(deleted, 1)
  assert.deepEqual(draw().props.children.props.words, ['乐队甲'])
  group.props.action.props.onPress()
  assert.equal(cleared, 1)
  assert.equal(draw(), null)

  const hot = renderKit()
  const firstLoad = pending()
  const Hot = load(blank + 'HotSearch.tsx', {
    ...hot.kits, '@/core/hotSearch': { getList: async source => source === 'kw' ? firstLoad.promise : [' A ', 'A', '', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] },
  }).default
  const search = () => hot.render(Hot, { onSearch: key => visits.push(key), onHasContent() {} }, ref)
  search(); ref.current.show('kw'); ref.current.show('wy'); await tick()
  firstLoad.resolve(['旧音源'])
  await tick()
  assert.deepEqual(search().props.children.props.words, ['A','B','C','D','E','F'])
  search().props.action.props.onPress()
  const wrap = hot.shelf.SearchWords(search().props.children.props)
  assert.equal(wrap.props.children.length, 8)
  assert.equal(wrap.props.style.flexWrap, 'wrap')
  assert.deepEqual(wrap.props.children[0].props.style, first.props.style)
  assert.equal(wrap.props.children[0].props.children.props.size, first.props.children.props.size)
  wrap.props.children[7].props.onPress()
  assert.equal(visits.at(-1), 'H')
})

test('aggregate adds a labelled real folk chart, a specific provider stays isolated, stale results and hidden charts stay gone', async () => {
  const { kits, render } = renderKit()
  const catalog = id => {
    const code = require('node:fs').readFileSync('src/utils/musicSdk/' + id + '/leaderboard.js', 'utf8')
    const entry = code.match(/const (?:boardList|topList) = \[([\s\S]*?)\]/)[1]
    return Array.from(entry.matchAll(/id: '([^']+)', name: '([^']+)', bangid: '([^']+)'/g),
      ([, id, name, bangid]) => ({ id, name, bangid }))
  }
  const kw = catalog('kw')
  const wy = catalog('wy')
  assert.ok(kw.length > 30 && wy.length > 30)
  const hidden = {}
  const { visibleLeaderboardBoards } = load('src/core/leaderboardVisibility.ts', { ...kits, '@/plugins/storage': {} })
  const late = pending()
  let delay = false
  const calls = []
  const view = load(blank + 'RankingShortcuts.tsx', {
    ...kits, '@/core/leaderboard': { getBoardsList: async source => {
      calls.push(source)
      return source === 'kw' ? kw : delay ? late.promise : wy
    } },
    '@/store/common/hook': { useSourceNames: () => ({ wy: '网易云' }) },
    '@/store/leaderboard/state': defaultModule({ sources: ['kw', 'wy'] }),
    '@/core/leaderboardVisibility': { useLeaderboardVisibility: () => hidden, visibleLeaderboardBoards },
    '@/utils/tools': {}, '../../Leaderboard/listAction': {},
  }).default
  let searches = 0
  const ref = {}
  const draw = () => render(view, { onHasContent() {}, onSearchFolk() { searches++ } }, ref)
  const data = () => nodes(draw()).find(n => n.props.testID === 'sonar-search-chart-rail').props.data
  draw()
  ref.current.show('all')
  await tick()
  assert.deepEqual(data().slice(0, 3).map(x => x.id), ['kw__16', 'wy__5059661515', 'kw__17'])
  assert.equal(data()[1].name, '民谣榜 · 网易云')
  hidden.wy = ['wy__5059661515']
  assert.equal(data().some(item => item.name.includes('民谣')), false)
  assert.equal(draw().props.action, null)
  hidden.wy = []
  delay = true
  ref.current.show('all'); await tick()
  ref.current.show('kw'); await tick()
  late.resolve(wy); await tick()
  assert.deepEqual(calls, ['kw', 'wy', 'kw', 'wy', 'kw'])
  assert.ok(data().every(board => board.id.startsWith('kw__')))
  assert.equal(draw().props.action.props.children.props.children, '搜民谣')
  draw().props.action.props.onPress()
  assert.equal(searches, 1)
  delay = false
  ref.current.show('wy'); await tick()
  assert.deepEqual(data().slice(0, 3).map(x => x.name), ['热歌榜', '民谣榜', '新歌榜'])
  assert.ok(data().every(board => board.id.startsWith('wy__')))
})
