// Run from the project root with node tests/sonar-search.cjs.
const test = require('node:test')
const assert = require('assert/strict')
const { load, defaultModule, tick, pending } = require('./load-source.cjs')

const searchDir = 'src/screens/Home/Views/Search/'
function searchFixture(kind) {
  const requests = []
  const request = source => (text, page) => {
    const task = { ...pending(), source, text, page }
    requests.push(task)
    return task.promise
  }
  const providers = ['kw', 'wy']
  const sdk = { sources: providers.map(id => ({ id })) }
  for (const id of providers) sdk[id] = { musicSearch: { search: request(id) }, songList: { search: request(id) } }
  const modules = { '@/utils/musicSdk': defaultModule(sdk) }
  const base = 'src/store/search/' + kind
  const state = load(base + '/state.ts', modules)
  const actions = load(base + '/action.ts', {
    './state': state,
    '@/utils/common': { similar: () => 0, sortInsert: (a, value) => a.push(value), arrPush: (a, b) => a.push(...b) },
    '@/utils': { deduplicationList: items => items, toNewMusicInfo: item => item },
  })
  const { search } = load('src/core/search/' + kind + '.ts', {
    ...modules,
    './pagedSearch': load('src/core/search/pagedSearch.ts', {}),
    ['@/store/search/' + kind + '/state']: state,
    ['@/store/search/' + kind + '/action']: actions,
  })
  const complete = (i, id, pages = 1) => {
    requests[i].resolve({ source: requests[i].source, list: id ? [{ id, name: id }] : [], limit: 10, total: pages * 10, allPage: pages })
  }
  const RenderResults = (text, source) => {
    let cleanup
    const view = { rows: [], status: '', setStatus(s) { this.status = s } }
    const react = { useRef: current => ({ current }), useLayoutEffect: f => { cleanup = f() } }
    const { useSearchResults } = load(searchDir + 'useSearchResults.ts', { react })
    const events = useSearchResults({ text, source }, { current: view }, search, (view, items, append, all) => {
      view.rows = items.map(item => item.id)
      view.append = append
      view.all = all
    })
    return { view, ...events, cleanup }
  }
  return { search, state: state.default, requests, complete, render: RenderResults }
}

for (const kind of ['music', 'songlist']) {
  test(kind + ' ignores late keywords, old providers, ABA races and cancelled refresh errors', async() => {
    const { render, complete, requests, state, search } = searchFixture(kind)
    const a = render('A', 'kw')
    a.cleanup()
    const b = render('B', 'kw')
    complete(1, 'B')
    await tick()
    complete(0, 'A')
    await tick()
    assert.deepEqual(b.view.rows, ['B'])
    assert.equal(b.view.status, 'end')
    assert.equal(state.searchText, 'B')
    assert.deepEqual(state.listInfos.kw.list.map(item => item.id), ['B'])
    assert.deepEqual(a.view.rows, [])
    b.onRefresh()
    b.cleanup()
    const c = render('B', 'wy')
    complete(3, 'B-wy')
    await tick()
    requests[2].reject(Error('offline'))
    await tick()
    assert.deepEqual(c.view.rows, ['B-wy'])
    assert.equal(c.view.status, 'end')
    assert.equal(state.source, 'wy')
    c.cleanup()
    const slow = search('C', 1, 'kw')
    const fast = search('C', 1, 'wy')
    complete(5, 'new-wy')
    await fast
    complete(4, 'old-kw')
    assert.equal(await slow, null)
    assert.equal(state.source, 'wy')
    const first = search('A', 1, 'kw')
    const second = search('B', 1, 'kw')
    const third = search('A', 1, 'kw')
    complete(8, 'new-A')
    await third
    complete(6, 'old-A')
    complete(7, 'old-B')
    assert.deepEqual(await Promise.all([first, second]), [null, null])
    assert.equal(state.listInfos.kw.list[0].id, 'new-A')
  })

  test(kind + ' cached re-entry, single-flight pagination, end, refresh and retry', async() => {
    const { render, complete, requests } = searchFixture(kind)
    const page = render('Song', 'wy')
    page.onLoadMore()
    assert.equal(requests.length, 1)
    complete(0, 'one', 2)
    await tick()
    page.cleanup()
    const cached = render('Song', 'wy')
    await tick()
    assert.equal(requests.length, 1)
    assert.deepEqual(cached.view.rows, ['one'])
    cached.onLoadMore()
    cached.onLoadMore()
    assert.equal(requests.length, 2)
    assert.deepEqual([requests[1].source, requests[1].text, requests[1].page], ['wy', 'Song', 2])
    complete(1, 'two', 2)
    await tick()
    assert.deepEqual(cached.view.rows, ['one', 'two'])
    assert.equal(cached.view.append, true)
    assert.equal(cached.view.status, 'end')
    cached.onLoadMore()
    assert.equal(requests.length, 2)
    cached.onRefresh()
    requests[2].reject(Error('offline'))
    await tick()
    assert.equal(cached.view.status, 'error')
    assert.deepEqual(cached.view.rows, ['one', 'two'])
    cached.onLoadMore()
    assert.equal(requests[3].page, 1)
    complete(3, 'fresh')
    await tick()
    assert.deepEqual(cached.view.rows, ['fresh'])
    assert.equal(cached.view.append, false)
    cached.cleanup()
  })

  test(kind + ' aggregate tolerates partial failure and distinguishes outage from no matches', async() => {
    const { render, complete, requests } = searchFixture(kind)
    const page = render('Song', 'all')
    requests[0].reject(Error('offline'))
    complete(1, 'wy-1', 2)
    await tick()
    assert.equal(page.view.status, 'idle')
    assert.equal(page.view.all, true)
    page.onLoadMore()
    assert.equal(requests.length, 3)
    assert.equal(requests[2].source, 'wy')
    complete(2, 'wy-2', 2)
    await tick()
    assert.equal(page.view.status, 'end')
    assert.deepEqual(page.view.rows, ['wy-1', 'wy-2'])
    page.onRefresh()
    requests[3].reject(Error('offline'))
    requests[4].reject(Error('offline'))
    await tick()
    assert.equal(page.view.status, 'error')
    page.onLoadMore()
    complete(5, '', 0)
    complete(6, '', 0)
    await tick()
    assert.equal(page.view.status, 'empty')
    assert.deepEqual(page.view.rows, [])
    page.cleanup()
  })
}


for (const kind of ['music', 'songlist']) {
  test(kind + ' remembers a prematurely empty final page when navigating back', async() => {
    const { render, complete, requests } = searchFixture(kind)
    const page = render('t', 'kw')
    complete(0, 'one', 7)
    await tick()
    page.onLoadMore()
    complete(1, '', 7)
    await tick()
    assert.equal(page.view.status, 'end')
    page.cleanup()
    const next = render('t', 'kw')
    await tick()
    assert.equal(next.view.status, 'end')
    next.onLoadMore()
    assert.equal(requests.length, 2)
    assert.deepEqual(next.view.rows, ['one'])
    next.cleanup()
  })
}
test('playlist pagination ignores duplicate IDs within one source but preserves the same ID from another', async() => {
  const { render, requests } = searchFixture('songlist')
  const page = render('t', 'all')
  const reply = i => {
    const source = requests[i].source
    requests[i].resolve({ source, list: [{ source, id: '12', name: source }], limit: 10, total: 20 })
  }
  reply(0)
  reply(1)
  await tick()
  assert.equal(page.view.rows.length, 2)
  page.onLoadMore()
  reply(2)
  reply(3)
  await tick()
  assert.equal(page.view.rows.length, 2)
  page.cleanup()
})

function componentMocks() {
  const jsx = (type, props) => ({ type, props })
  const react = {
    forwardRef: render => render,
    useRef: current => ({ current }),
    useCallback: fn => fn,
    useEffect: fn => { fn() },
    useImperativeHandle: (ref, init) => { ref.current = init() },
  }
  return {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { StyleSheet: { create: styles => styles }, View: 'View', TouchableOpacity: 'TouchableOpacity', TextInput: 'TextInput' },
    '@/components/common/Icon': { Icon: 'Icon' },
    '@/components/common/Text': defaultModule('Text'),
    '@/lang': { useI18n: () => key => key },
    '@/store/theme/hook': { useTheme: () => ({}) },
    '@/utils/pixelRatio': { setSpText: v => v },
    '@/components/common/headerControl': load('src/components/common/headerControl.ts', {}),
    '@/components/common/InterfaceDensity': { useInterfaceDensity: () => load('src/components/common/headerControl.ts', {}).densityFor('compact') },
  }
}

test('home and search share field geometry, IME submit uses native text, backspace and clear reset results', () => {
  const modules = componentMocks()
  const shelf = load('src/screens/Home/components/DiscoveryShelf.tsx', modules)
  const controls = load('src/components/common/headerControl.ts', {})
  const kit = modules['@/components/common/SearchField'] = load('src/components/common/SearchField.tsx', modules)
  const Bar = load('src/screens/Home/components/DiscoverySearchBar.tsx', { ...modules, './DiscoveryShelf': shelf, '@/components/common/headerControl': controls }).default
  let opens = 0
  const home = Bar({ onPress() { opens++ } })
  const search = Bar({ children: 'input' })
  const trigger = home.props.children[0].props.children
  assert.equal(trigger.type, kit.default)
  const homeField = trigger.type(trigger.props)
  assert.equal(home.props.style.paddingHorizontal, shelf.discoveryRailStyle.paddingHorizontal)
  assert.equal(homeField.props.style.height, 44)
  assert.equal(homeField.props.testID, 'sonar-playlist-search')
  homeField.props.onPress()
  assert.equal(opens, 1)
  assert.deepEqual(search.props.children[0].props.style, home.props.children[0].props.style)
  assert.equal(search.props.children[0].props.children, 'input')
  const events = []; const values = []
  modules.react.useState = () => ['typed', v => values.push(v)]
  const Input = load(searchDir + 'HeaderBar/SearchInput.tsx', modules).default
  const ref = {}
  const input = Input({
    onChangeText: s => events.push(['tip', s]),
    onSubmit: s => events.push(['submit', s]),
    onClear: () => events.push(['clear']),
  }, ref)
  assert.equal(input.type, kit.default)
  const searchField = input.type(input.props, input.props.ref)
  const [outline, field, clear] = searchField.props.children
  assert.deepEqual(outline.props.style, homeField.props.children[0].props.style)
  const bg = outline.props.style[0]
  assert.equal(searchField.props.style.height - bg.top - bg.bottom, 32)
  assert.equal(field.props.returnKeyType, 'search')
  field.props.onChangeText('  keyword ')
  field.props.onSubmitEditing({ nativeEvent: { text: '  new word  ' } })
  field.props.onChangeText('')
  field.props.onChangeText('   ')
  clear.props.onPress()
  assert.equal(field.props.style.at(-1).fontSize, 13)
  assert.equal(homeField.props.children[1].props.size, 13)
  assert.deepEqual(events, [['tip', 'keyword'], ['submit', 'new word'], ['clear'], ['clear'], ['clear']])
  assert.equal(values.at(-1), '')
  assert.equal(clear.props.style.height, 44)
})

test('suggestions deduplicate taps, suppress late replies and stay hidden after clearing', async() => {
  const modules = componentMocks()
  const timers = new Map(); const requests = []; const rows = []
  let id = 0
  modules.react.useState = () => [[], values => rows.push(values)]
  const tipSearch = {
    search: keyword => {
      const task = { ...pending(), keyword }
      requests.push(task)
      return task.promise
    },
  }
  const Tips = load(searchDir + 'TipList.tsx', {
    ...modules,
    '@/utils/musicSdk': defaultModule({ kw: { tipSearch } }),
    '@/store/search/state': defaultModule({ temp_source: 'kw' }),
    '@/screens/Home/components/DiscoveryShelf': { discoveryMetrics: { inset: 14 } },
  }, {
    setTimeout: fn => { timers.set(++id, fn); return id },
    clearTimeout: key => timers.delete(key),
  }).default
  const ref = {}
  Tips({}, ref)
  const fire = () => {
    assert.equal(timers.size, 1)
    const [callback] = timers.values()
    timers.clear()
    callback()
  }
  ref.current.search('a')
  ref.current.search('a')
  fire()
  ref.current.search('b')
  ref.current.search('c')
  fire()
  assert.deepEqual(requests.map(r => r.keyword), ['a', 'c'])
  requests[1].resolve(['c', '', 'c', 'ca'])
  requests[0].resolve(['stale'])
  await tick()
  assert.deepEqual(rows.at(-1), ['c', 'ca'])
  ref.current.search('d')
  fire()
  ref.current.hide()
  requests[2].resolve(['hidden'])
  await tick()
  assert.deepEqual(rows.at(-1), [])
  ref.current.search('e')
  ref.current.hide()
  assert.equal(timers.size, 0)
})

test('source and type switches commit the draft, override slow preferences, and back restores the committed text', async() => {
  const modules = componentMocks()
  const stored = pending()
  const common = { navActiveId: 'nav_search', componentIds: { home: 1 } }
  const state = { searchText: 'old', searchType: 'music' }
  const queries = []; const saves = []; const input = []; const effects = []; const listeners = {}
  let back; let closed = 0
  modules.react.useEffect = fn => { effects.push(fn) }
  modules.react.useState = value => [value, () => {}]
  const Search = load(searchDir + 'index.tsx', {
    ...modules,
    './HeaderBar': defaultModule('Header'),
    './TipList': defaultModule('Tips'),
    './List': defaultModule('List'),
    '@/store/search/state': defaultModule(state),
    '@/store/search/music/state': defaultModule({ sources: ['all', 'kw', 'wy'] }),
    '@/store/search/songlist/state': defaultModule({ sources: ['all', 'kw'] }),
    '@/utils/data': { getSearchSetting: () => stored.promise, saveSearchSetting: setting => saves.push(setting) },
    '@/core/search/search': {
      setSearchType: type => { state.searchType = type },
      setSearchText: text => { state.searchText = text },
      addHistoryWord() {},
    },
    '@/utils/hooks/useBackHandler': { useBackHandler: fn => { back = fn } },
    '@/screens/Home/Vertical/searchNavigation': { closeSearch: () => { closed++ } },
    '@/store/common/state': defaultModule(common),
  }, { global: { app_event: { on: (key, fn) => { listeners[key] = fn }, off: key => { delete listeners[key] } } } }).default
  const [header, body] = Search().props.children
  const [tips, list] = body.props.children
  header.props.ref.current = { setText: s => input.push(s), setSourceList() {}, blur() {} }
  tips.props.ref.current = { hide() {}, search() {} }
  list.props.ref.current = { loadList: (...args) => queries.push(args) }
  const cleanups = effects.map(fn => fn())
  header.props.onTipSearch('draft')
  assert.equal(state.searchText, 'old')
  header.props.onSourceChange('wy')
  listeners.searchTypeChanged('songlist')
  stored.resolve({ type: 'music', source: 'kw' })
  await tick()
  assert.deepEqual(queries, [['draft', 'wy', 'music'], ['draft', 'all', 'songlist']])
  assert.deepEqual(saves.at(-1), { type: 'songlist', source: 'all' })
  header.props.onTipSearch('unsubmitted')
  common.componentIds.detail = 2
  assert.equal(back(), false)
  delete common.componentIds.detail
  assert.equal(back(), true)
  assert.equal(input.at(-1), 'draft')
  assert.equal(closed, 1)
  header.props.onClear()
  assert.equal(state.searchText, '')
  for (const cleanup of cleanups) cleanup?.()
  assert.deepEqual(Object.keys(listeners), [])
})

test('playlist tiles fit the shared margins at narrow and landscape widths and keep source-specific keys', () => {
  const modules = componentMocks()
  modules.react.memo = render => render
  modules.react.useMemo = fn => fn()
  modules.react.useState = v => [v, () => {}]
  const shelf = load('src/screens/Home/components/DiscoveryShelf.tsx', modules)
  modules['@/screens/Home/components/DiscoveryShelf'] = shelf
  modules['@/config/constant'] = { NAV_SHEAR_NATIVE_IDS: {} }
  modules['@/components/common/Image'] = defaultModule('Image')
  modules['react-native-vector-icons/MaterialCommunityIcons'] = defaultModule('Icon')
  modules['@/core/discoveryMusic'] = load('src/core/discoveryMusic.ts', {})
  modules['@/core/discoveryPlayback'] = { playDiscoveryPlaylist: async() => {} }
  const directory = 'src/screens/Home/Views/SongList/components/Songlist/'
  const Item = load(directory + 'ListItem.tsx', modules).default
  const songlist = { source: 'kw', id: '12', name: 'title' }
  for (const width of [0, 20, 160, 280, 320, 360, 375, 412, 720, 1080]) {
    const Grid = load(directory + 'List.tsx', {
      ...modules, './ListItem': defaultModule(Item), '@/utils/hooks': { useLayout: () => ({ width }) },
    }).default
    const presses = []
    const list = Grid({ onOpenDetail: (...args) => presses.push(args) }, {}).props.children
    if (width < 24) {
      assert.equal(list, null)
      continue
    }
    const { contentContainerStyle, columnWrapperStyle, keyExtractor, numColumns, renderItem } = list.props
    const tile = Item(renderItem({ item: songlist, index: 7 }).props)
    const inset = contentContainerStyle.paddingHorizontal
    const span = numColumns * tile.props.style.width + (numColumns - 1) * (columnWrapperStyle?.gap ?? 0)
    assert.equal(inset, 12)
    assert.ok(Math.abs(width - 2 * inset - span) < 0.001)
    assert.notEqual(keyExtractor(songlist), keyExtractor({ ...songlist, source: 'wy' }))
    const [open, play] = tile.props.children
    assert.equal(open.props.accessibilityLabel, 'title')
    assert.equal(play.props.accessibilityLabel, '播放歌单：title')
    open.props.onPress()
    assert.deepEqual(presses, [[songlist, 7]])
  }
})

test('discovery controls keep matching geometry but only search removes the fill in both real palettes', () => {
  const controls = load('src/components/common/headerControl.ts', {})
  const palettes = load('src/theme/themes/themes.ts', {}).default
  const bases = []
  for (const id of ['grey', 'black']) {
    const colors = palettes.find(x => x.id === id).config.themeColors
    const palette = {
      ...colors, isDark: id === 'black',
      'c-primary-input-background': colors['c-primary-light-400-alpha-700'],
      'c-border-background': colors['c-primary-light-100-alpha-700'],
      'c-font': colors['c-850'],
    }
    const modules = componentMocks()
    modules['@/store/theme/hook'] = { useTheme: () => palette }
    const kit = { ...modules, './headerControl': controls }
    const Button = load('src/components/common/HeaderControlButton.tsx', kit).default
    const rail = load('src/screens/Home/components/DiscoveryShelf.tsx', modules)
    const field = modules['@/components/common/SearchField'] = load('src/components/common/SearchField.tsx', modules)
    const Bar = load('src/screens/Home/components/DiscoverySearchBar.tsx', { ...modules, './DiscoveryShelf': rail, '@/components/common/headerControl': controls }).default
    const Selector = load('src/components/SourceSelector.tsx', {
      ...modules,
      react: { ...modules.react, useMemo: fn => fn(), useState: v => [v, () => {}] },
      '@/utils/tools': { createStyle: styles => styles },
      '@/store/setting/hook': { useSettingValue: () => 'alias' },
      '@/components/common/DorpDownMenu': defaultModule('Menu'),
      '@/components/common/headerControl': controls,
    }).default
    const selector = Selector({ compact: true, onSourceChange() {} }, {}).props.children
    const surface = node => node.props.children[0].props.style
    const trigger = Bar({ onPress() {} }).props.children[0].props.children
    const search = trigger.type(trigger.props)
    assert.equal(search.type, 'TouchableOpacity')
    assert.equal(trigger.type, field.default)
    const current = Button({ label: 'Current', selected: true, onPress() {} })
    const other = Button({ label: 'Other', selected: false, onPress() {} })
    assert.equal(search.props.style.height, 44)
    assert.equal(current.props.style.height, 44)
    assert.equal(current.props.style.height - surface(current)[0].top - surface(current)[0].bottom, 32)
    assert.equal(current.props.children[1].props.size, 13)
    assert.equal(selector.props.children[1].props.size, 13)
    assert.equal(surface(current)[0].borderRadius, 6)
    assert.equal(other.props.children[0], null)
    const settings = Button({ label: '榜单设置', icon: 'slider', onPress() {} })
    assert.equal(settings.props.accessibilityLabel, '榜单设置')
    assert.equal(settings.props.children[1], 'slider')
    assert.deepEqual(surface(settings), surface(selector))
    assert.equal(selector.props.style.height, 44)
    assert.deepEqual(surface(search)[0], surface(selector)[0])
    assert.equal(surface(search)[1].backgroundColor, 'transparent')
    assert.equal(surface(search)[1].borderWidth, 1)
    assert.equal(surface(search)[2].borderColor, id === 'black' ? '#62666D' : '#E5E8ED')
    assert.equal(surface(settings)[1].backgroundColor, surface(current)[1].backgroundColor)
    assert.notEqual(surface(settings)[1].backgroundColor, 'transparent')
    assert.notEqual(surface(settings)[1].borderColor, surface(current)[1].borderColor)
    assert.equal(current.props.accessibilityState.selected, true)
    bases.push(surface(current)[1].backgroundColor)
  }
  assert.notEqual(bases[0], bases[1])
})

test('search and filter: 2 palettes × 3 densities, touch, focus, plain actions, clear only when needed', () => {
  const controls = load('src/components/common/headerControl.ts', {})
  const localized = ['zh-cn', 'zh-tw', 'en-us'].map(id => require('../src/lang/' + id + '.json'))
  for (const strings of localized) {
    assert.ok(strings.search_clear_input)
    assert.notEqual(strings.search_clear_input, strings.search_clear_history)
  }
  const palettes = load('src/theme/themes/themes.ts', {}).default
  for (const id of ['grey', 'black']) {
    const colors = palettes.find(x => x.id === id).config.themeColors
    for (const [mode, visual] of [['compact', 32], ['standard', 36], ['relaxed', 40]]) {
      const density = controls.densityFor(mode)
      const kit = load('src/components/common/SearchField.tsx', {
        ...componentMocks(),
        '@/components/common/InterfaceDensity': { useInterfaceDensity: () => density },
        '@/store/theme/hook': { useTheme: () => ({ ...colors, isDark: id === 'black', 'c-font': colors['c-850'] }) },
      })
      const calls = []
      const ref = { current: null }
      const props = { placeholder: '搜索音源或作者', accessibilityLabel: '筛选音源',
        onChangeText: word => calls.push(word), onFocus: () => calls.push('focus'), onBlur: () => calls.push('blur') }
      const empty = kit.default({ ...props, value: '' }, ref)
      assert.equal(empty.props.children[2], null)
      const filled = kit.default({ ...props, value: '歌曲' }, ref)
      const [frame, input, button] = filled.props.children.map(child => child.props)
      const box = Object.assign({}, ...frame.style)
      const field = Object.assign({}, ...input.style)
      assert.equal(frame.pointerEvents, 'none')
      assert.equal(frame.children.props.name, 'search-2')
      assert.equal(box.backgroundColor, 'transparent')
      assert.equal(field.backgroundColor, 'transparent')
      assert.equal(field.height - box.top - box.bottom, visual)
      assert.equal(box.borderRadius, 6)
      assert.equal(input.underlineColorAndroid, 'transparent')
      assert.equal(input.returnKeyType, 'done')
      assert.equal(input.accessibilityLabel, props.accessibilityLabel)
      assert.equal(input.ref, ref)
      assert.equal(input.placeholderTextColor, colors['c-650'])
      assert.equal(field.fontSize, density.fontSize)
      assert.equal(button.accessibilityLabel, 'search_clear_input')
      assert.equal(button.children.props.name, 'remove')
      assert.equal(button.children.props.color, frame.children.props.color)
      assert.equal(button.style.backgroundColor, undefined)
      assert.equal(button.style.height, 44)
      assert.equal(button.style.width, 44)
      input.onFocus()
      button.onPress()
      input.onBlur()
      for (const label of ['搜索', '取消']) {
        const action = kit.SearchAction({ label, onPress: () => calls.push(label) }).props
        assert.equal(action.accessibilityRole, 'button')
        assert.equal(action.children.type, 'Text')
        assert.equal(action.children.props.children, label)
        assert.equal(action.style.backgroundColor, undefined)
        assert.ok(action.style.height >= 44 && action.style.minWidth >= 44)
        action.onPress()
      }
      assert.deepEqual(calls, ['focus', '', 'blur', '搜索', '取消'])
    }
  }
})

test('my lists: clearing, cancelling, changing lists or typing again blocks stale reads and debounced matches', async() => {
  const ui = componentMocks()
  const loadRequests = []; const timers = []; const frames = []; const results = []; const listeners = {}
  const events = { on: (id, fn) => { listeners[id] = fn }, off: id => { delete listeners[id] } }
  const state = { activeListId: 'favorites' }
  let dispose; let mounted = true
  const Search = load('src/screens/Home/Views/Mylist/MusicList/ListMusicSearch.tsx', {
    ...ui,
    react: { ...ui.react, useMemo: f => f(), useEffect: fn => { dispose = fn() }, useState: () => [mounted, () => {}] },
    '@/components/SearchTipList': defaultModule('Tips'),
    '@/utils': { debounce: fn => (...args) => { timers.length = 0; timers.push(() => fn(...args)) } },
    './listAction': { searchListMusic: (list, text) => list.filter(name => name.includes(text)) },
    '@/components/common/Button': defaultModule('Button'),
    '@/utils/tools': { createStyle: o => o },
    '@/utils/pixelRatio': { scaleSizeH: v => v },
    '@/core/list': { getListMusics(id) { const task = pending(); loadRequests.push({ task, id }); return task.promise } },
    '@/store/list/state': defaultModule(state),
  }, { global: { state_event: events, app_event: events }, requestAnimationFrame: fn => frames.push(fn) }).default
  const ref = {}
  const view = Search({}, ref)
  view.props.ref.current = { setHeight: h => assert.equal(h, 320), setList: list => results.push([...list]) }
  const find = word => ref.current.search(word, 320)
  find('a'); find('b')
  loadRequests[1].task.resolve(['b-new'])
  loadRequests[0].task.resolve(['a-old'])
  await tick(); timers.shift()()
  assert.deepEqual(results, [['b-new']])
  find('c'); find('')
  loadRequests[2].task.resolve(['c'])
  await tick()
  assert.equal(timers.length, 0)
  assert.deepEqual(results.at(-1), [])
  find('d')
  loadRequests[3].task.resolve(['d'])
  await tick(); view.props.onPressBg(); timers.shift()()
  assert.deepEqual(results.at(-1), [])
  find('e')
  state.activeListId = 'local'
  listeners.mylistToggled('local')
  assert.equal(loadRequests[5].id, 'local')
  loadRequests[5].task.resolve(['e-local'])
  loadRequests[4].task.resolve(['e-favorites'])
  await tick(); timers.shift()()
  assert.deepEqual(results.at(-1), ['e-local'])
  listeners.myListMusicUpdate(['local'])
  ref.current.hide()
  loadRequests[6].task.resolve(['e-late'])
  await tick()
  assert.equal(timers.length, 0)
  assert.deepEqual(results.at(-1), [])
  dispose()
  assert.deepEqual(listeners, {})
  mounted = false
  Search({}, ref)
  find('not-mounted')
  find('')
  frames.shift()()
  assert.equal(loadRequests.length, 7)
  dispose()
})
