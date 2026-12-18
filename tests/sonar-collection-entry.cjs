const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule } = require('./load-source.cjs')

const jsx = (type, props) => ({ type, props })
const flatten = tree => Array.isArray(tree) ? tree.flatMap(flatten) : !tree?.props ? [] : [tree, ...flatten(tree.props.children)]
const control = tree => flatten(tree).find(node => node.type === 'CollectionPlayControl')
const base = {
  react: { memo: fn => fn, forwardRef: fn => fn, useMemo: fn => fn(), useEffect() {}, useImperativeHandle() {}, useRef: current => ({ current }), useState: fn => [typeof fn === 'function' ? fn() : fn, () => {}] },
  'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
  'react-native': { View: 'View', TouchableOpacity: 'Touch' },
  '@/components/common/Button': defaultModule('Button'),
  '@/components/common/Text': defaultModule('Text'),
  '@/components/common/Icon': { Icon: 'Icon' },
  '@/components/common/CollectionPlayControl': defaultModule('CollectionPlayControl'),
  '@/store/theme/hook': { useTheme: () => ({}) },
  '@/lang': { useI18n: () => k => k },
  '@/utils/tools': { createStyle: x => x },
}
const row = { id: 'song', source: 'kw' }
const songlist = { id: 'now', source: 'kw', name: 'now' }

test('playlist details put Play all and the mode control above actual songs, using current settings', () => {
  const calls = []
  const current = { listDetailInfo: { id: 'stale', source: 'kw', list: [row] } }
  const view = load('src/screens/SonglistDetail/MusicList.tsx', {
    ...base,
    '@/components/OnlineList': defaultModule('OnlineList'),
    '@/core/songlist': {}, './Header': defaultModule('Header'),
    '@/store/songlist/state': defaultModule(current),
    './listAction': { handlePlay: (...args) => calls.push(args) },
    './state': { useListInfo: () => songlist },
  }).default
  const viewProps = view({ componentId: 'one' }, {}).props
  const button = control(viewProps.ListHeaderComponent)
  assert.ok(button, 'playlist songs have a visible playback-mode control')
  button.props.onPlay()
  current.listDetailInfo.id = 'now'
  button.props.onPlay()
  assert.deepEqual(calls, [['now', 'kw', undefined, 0, 'current'], ['now', 'kw', [row], 0, 'current']])
})

test('ranking MusicList has no visible play-all header and row taps keep exact ID', () => {
  const calls = []
  const state = { listDetailInfo: { id: 'old', source: 'kw', list: [] } }
  const view = load('src/screens/Home/Views/Leaderboard/MusicList.tsx', {
    ...base, '@/components/OnlineList': defaultModule('OnlineList'),
    '@/core/leaderboard': {}, '@/store/leaderboard/state': defaultModule(state),
    './listAction': { handlePlay: (...args) => calls.push(args) },
  }).default({}, {})
  assert.equal(view.props.ListHeaderComponent, undefined, 'no green header or blank spacer')
  state.listDetailInfo = { id: 'latest', source: 'kw', list: [row] }
  view.props.onPlayList(0, { id: 'stale', source: 'kw' })
  view.props.onPlayList(0, row)
  assert.deepEqual(calls, [['latest', [row], 0]])
})

test('Favorites mode menu only attempts playback for the loaded local collection', () => {
  const calls = []
  let fetching = true
  const view = load('src/screens/Home/Views/Mylist/MusicList/ActiveList.tsx', {
    ...base,
    '@/core/discoveryPlayback': { playLocalCollection: (...args) => calls.push(args) },
    '@/core/player/player': {}, '@/core/collectionOrder': {},
    '@/utils/listManage': { getListMusicSync: () => [row] },
    '@/theme': { BorderWidths: {} },
    '@/store/list/hook': { useActiveListId: () => 'love', useListFetching: () => fetching },
    '@/store/list/state': defaultModule({}),
    '@/utils/data': {}, '@/core/list': {},
    '@/components/common/InterfaceDensity': { useInterfaceDensity: () => ({ fontSize: 12 }) },
    '@/components/common/Loading': defaultModule('Loading'),
    '@/config/constant': { LIST_IDS: { LOVE: 'love' } },
    '@/store/setting/hook': { useSettingValue() {} },
  }, { global: { i18n: { t: k => k } } }).default
  const button = () => control(view({}, {}))
  assert.ok(button(), 'favorites has an explicit play-mode choice')
  assert.equal(button().props.disabled, true)
  button().props.onPlay('random')
  assert.deepEqual(calls, [])
  fetching = false
  button().props.onPlay('random')
  assert.equal(button().props.disabled, false)
  assert.deepEqual(calls, [['love', [row], 'current']])
})

test('collection action plays in one tap and never opens a dropdown or changes mode', () => {
  const calls = []
  const modes = load('src/core/collectionOrder.ts', {
    '@/config/constant': {}, '@/core/common': {},
    '@/store/setting/state': defaultModule({ setting: { 'player.togglePlayMethod': 'random' } }),
  })
  const Component = load('src/components/common/CollectionPlayControl.tsx', {
    ...base, '@/core/collectionOrder': modes,
    '@/store/setting/hook': { useSettingValue: () => 'random' },
    './Button': defaultModule('Button'), './Menu': defaultModule('Menu'),
    './PlaybackModeButton': defaultModule('PlaybackModeButton'),
    './Text': defaultModule('Text'), './Icon': { Icon: 'Icon' },
  }).default
  const tree = flatten(Component({ onPlay: mode => calls.push(mode) }))
  const control = tree.find(node => node.props.accessibilityLabel === 'play_all')
  assert.ok(control, 'the visible primary action is Play all')
  control.props.onPress()
  assert.deepEqual(calls, ['random'])
  assert.equal(tree.filter(node => node.type === 'PlaybackModeButton').length, 1)
  assert.equal(tree.some(node => node.type === 'Menu'), false)
})

test('the same live cycle control sits in portrait and landscape playback rows, not a landscape overflow', () => {
  const transport = props => jsx('Transport', props)
  const harness = {
    ...base, '@/components/player/Transport': defaultModule(transport),
    '@/components/common/PlaybackModeButton': defaultModule('PlaybackModeButton'),
    './MoreBtn/PlayModeBtn': defaultModule('old'),
  }
  for (const path of [
    'src/screens/PlayDetail/Vertical/Player/components/ControlBtn.tsx',
    'src/screens/PlayDetail/Horizontal/Player/ControlBtn.tsx',
  ]) {
    const render = load(path, harness).default
    assert.equal(render({}).props.mode?.type, 'PlaybackModeButton', path)
  }
  const side = load('src/screens/PlayDetail/Horizontal/MoreBtn/index.tsx', {
    ...base,
    './PlayModeBtn': defaultModule('old'), './MusicAddBtn': defaultModule('add'), './TimeoutExitBtn': defaultModule('timer'),
  }).default
  assert.equal(flatten(side()).some(node => node.type === 'old'), false)
})

test('mode changes immediately announce current and next state, never queue/start playback, and rapid taps use live mode', () => {
  const state = { setting: { 'player.togglePlayMethod': 'none' } }
  const history = []
  const modes = load('src/core/collectionOrder.ts', {
    '@/config/constant': { MUSIC_TOGGLE_MODE: { list: 'list' } },
    '@/store/setting/state': defaultModule(state),
    '@/core/common': { updateSetting: patch => { history.push(patch); Object.assign(state.setting, patch) } },
  })
  const render = load('src/components/common/PlaybackModeButton.tsx', {
    ...base, '@/core/collectionOrder': modes,
    '@/store/setting/hook': { useSettingValue: key => state.setting[key] },
    './Button': defaultModule('Button'), './Text': defaultModule('Text'), './Icon': { Icon: 'Icon' },
    './CompactTransportButton': defaultModule('CompactTransportButton'),
    '@/lang': { useI18n: () => (key, vars) => key + (vars ? ':' + vars.mode : '') },
  }).default
  const button = () => render({ variant: 'transport' })
  const display = () => flatten(button()).find(node => node.type === 'Icon')?.props.name
  assert.equal(history.length, 0, 'mount does not migrate or overwrite a legacy preference')
  assert.equal(display(), 'single')
  assert.equal(button().props.accessibilityValue.text, 'play_single')
  assert.equal(button().props.accessibilityHint, 'play_cycle_next_hint:play_list_order')
  const oldClickHandler = button().props.onPress
  const expected = [
    ['list', 'list-order', 'play_list_random'],
    ['random', 'list-random', 'play_list_loop'],
    ['listLoop', 'list-loop', 'play_single_loop'],
    ['singleLoop', 'single-loop', 'play_list_order'],
    ['list', 'list-order', 'play_list_random'],
  ]
  for (const [mode, icon, next] of expected) {
    oldClickHandler()
    assert.equal(state.setting['player.togglePlayMethod'], mode)
    assert.equal(display(), icon)
    assert.equal(button().props.accessibilityHint, 'play_cycle_next_hint:' + next)
  }
  render({ disabled: true }).props.onPress()
  assert.deepEqual(history, expected.map(([mode]) => ({ 'player.togglePlayMethod': mode })))
})
