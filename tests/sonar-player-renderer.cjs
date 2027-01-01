// Exercise actual RN 0.73 reconciliation and effects. Platform hosts, swipes,
// storage, media and Android's picker are adapters; this isn't a device test.
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, existsSync } = require('node:fs')
const { compileFunction } = require('node:vm')
const { load, defaultModule, tick, pending } = require('./load-source.cjs')
const React = require('react')
const jsx = require('react/jsx-runtime')
const renderer = {}
const native = {
  RCTEventEmitter: { register() {} },
  ReactFiberErrorDialog: { showErrorDialog: () => false },
  ReactNativeViewConfigRegistry: { get: name => ({ uiViewClassName: name, validAttributes: {} }) },
  UIManager: { setChildren() {}, createView() {}, updateView() {}, manageChildren() {} },
}
const rendererSource = 'node_modules/react-native/Libraries/Renderer/implementations/ReactNativeRenderer-prod.js'
compileFunction(readFileSync(rendererSource, 'utf8'), ['require', 'exports'], { filename: rendererSource })(id => {
  if (id.endsWith('ReactNativePrivateInitializeCore')) return {}
  if (id.endsWith('ReactNativePrivateInterface')) return native
  return require(id)
}, renderer)
const nodes = new Map()
const noop = () => {}
const UI = props => {
  React.useLayoutEffect(() => {
    if (!props.testID) return
    nodes.set(props.testID, props)
    return () => { nodes.delete(props.testID) }
  })
  return jsx.jsx('RCTView', { children: props.children })
}
const mock = {
  react: React, 'react/jsx-runtime': jsx,
  'react-native': { View: UI, TouchableOpacity: UI, Switch: UI, StyleSheet: { create: x => x, absoluteFill: {} },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: noop }) } },
  '@/lang': { useI18n: () => key => key }, '@/utils/tools': { createStyle: x => x },
  '@/store/theme/hook': { useTheme: () => ({ 'c-font': '#111', 'c-content-background': '#fff' }) },
  '@/components/common/Icon': { Icon: () => null }, '@/components/common/Text': defaultModule(() => null),
}
const compactPath = 'src/components/common/CompactTransportButton.tsx'
const compactButton = () => existsSync(compactPath) ? load(compactPath, {
  ...mock, './Icon': mock['@/components/common/Icon'],
}).default : noop
const click = id => nodes.get(id).onPress()
const e = (type, props) => React.createElement(type, props)
const mount = (type, props, id = 11) => renderer.render(e(type, props), id)
const unmount = (id = 11) => renderer.unmountComponentAtNode(id)

test('RN renderer: icon presses and swipes update a single pager, comments are lazy and bound to the active track', async t => {
  const events = new (require('node:events').EventEmitter)()
  const common = { componentIds: {} }
  let swipe, pressCover, pressLyric, changeTrack, awake = false, latest = []
  const Pager = React.forwardRef(({ children, onPageSelected }, ref) => {
    swipe = index => onPageSelected({ nativeEvent: { position: index } })
    React.useImperativeHandle(ref, () => ({ setPage: swipe, setPageWithoutAnimation: swipe }))
    return e(UI, { children })
  })
  const comments = load('src/screens/Comment/index.tsx', {
    ...mock, 'react-native-pager-view': defaultModule(() => { throw Error('nested pager') }),
    './components/Header': defaultModule(noop), '@/components/PageContent': defaultModule(UI),
    './CommentHot': defaultModule(({ musicInfo }) => { latest.push('hot:' + musicInfo.id); return null }),
    './CommentNew': defaultModule(({ musicInfo }) => { latest.push('new:' + musicInfo.id); return null }),
    '@/config/constant': {}, '@/core/common': {}, '@/theme': { BorderWidths: { normal: 1 } },
    '@/store/player/state': defaultModule({ playMusicInfo: { musicInfo: null } }),
    '@/store/player/hook': { usePlayMusicInfo() {
      const [musicInfo, set] = React.useState(null)
      changeTrack = set
      return { musicInfo }
    } },
    '@/utils/musicSdk': defaultModule({ kw: { comment: {} } }),
  })
  const Stage = load('src/screens/PlayDetail/Vertical/index.tsx', {
    ...mock, './Pic': defaultModule(({ onPress }) => { pressCover = onPress; return null }),
    './Lyric': defaultModule(({ onStagePress }) => { pressLyric = onStagePress; return null }),
    './Player': defaultModule(noop), './components/Header': defaultModule(noop),
    'react-native-pager-view': defaultModule(Pager), '@/screens/Comment': comments,
    '@/utils/nativeModules/utils': { screenkeepAwake() { awake = true }, screenUnkeepAwake() { awake = false } },
    '@/store/common/state': defaultModule(common), '../components/useStageMotion': { useStageMotion: () => false },
  }, { global: { state_event: events } }).default
  t.after(() => unmount())
  mount(Stage, { componentId: 'test' })
  await tick()
  pressCover()
  assert.equal(nodes.get('sonar-play-lyrics-tab').accessibilityState.selected, true)
  assert.equal(awake, true)
  pressLyric()
  assert.equal(nodes.get('sonar-play-comments').accessibilityState.selected, true)
  assert.equal(awake, false)
  assert.ok(nodes.has('sonar-comment-empty'))
  changeTrack({ id: 'local', source: 'local' })
  assert.ok(nodes.has('sonar-comment-empty'))
  swipe(1)
  changeTrack({ id: 'a', source: 'kw' })
  assert.deepEqual(latest, [])
  click('sonar-play-comments')
  assert.equal(latest.at(-1), 'hot:a')
  click('sonar-comment-new')
  assert.equal(latest.at(-1), 'new:a')
  changeTrack({ id: 'b', source: 'kw' })
  assert.equal(latest.at(-1), 'hot:b')
  swipe(1)
  swipe(0)
  assert.equal(nodes.get('sonar-play-cover-tab').accessibilityState.selected, true)
  assert.equal(common.componentIds.comment, undefined)
})

test('RN renderer: the compact strip mounts mode, play/pause and queue in order; full player keeps five reachable controls', async t => {
  const actions = []
  let playing = false, selectedTrack = true
  const view = { setting: { 'player.togglePlayMethod': 'list' } }
  const stateEvents = new (require('node:events').EventEmitter)()
  const modeHooks = load('src/store/setting/hook.ts', { react: React, './state': defaultModule(view) }, { global: { state_event: stateEvents } })
  const Compact = compactButton()
  const modes = load('src/core/collectionOrder.ts', {
    '@/config/constant': {}, '@/core/common': { updateSetting(patch) {
      Object.assign(view.setting, patch)
      stateEvents.emit('configUpdated', Object.keys(patch), patch)
    } },
    '@/store/setting/state': defaultModule(view),
  })
  const Mode = load('src/components/common/PlaybackModeButton.tsx', {
    ...mock, './Button': defaultModule(UI), './Icon': { Icon: noop }, './Text': defaultModule(noop),
    './CompactTransportButton': defaultModule(Compact),
    '@/store/setting/hook': modeHooks,
    '@/core/collectionOrder': modes,
  }).default
  const Queue = load('src/components/player/QueueButton.tsx', {
    ...mock, 'react-native': { ...mock['react-native'], Modal: UI, Pressable: UI, VirtualizedList: UI },
    '@/components/common/CompactTransportButton': defaultModule(Compact),
    '@/core/player/playInfo': { getList: () => [] },
    '@/core/player/player': {}, '@/store/player/state': defaultModule({ tempPlayList: [] }),
    '@/store/player/hook': { usePlayInfo: () => ({ playerListId: null }), usePlayMusicInfo: () => ({}) },
    '@/components/common/Text': defaultModule(props => e(UI, { ...props, children: null })),
  }, { global: { app_event: new (require('node:events').EventEmitter)(), state_event: new (require('node:events').EventEmitter)() } }).default
  const Transport = load('src/components/player/Transport.tsx', {
    ...mock,
    '@/components/common/CompactTransportButton': defaultModule(Compact),
    '@/components/common/PlaybackModeButton': defaultModule(Mode), './QueueButton': defaultModule(Queue),
    '@/store/player/hook': { useIsPlay: () => playing, usePlayMusicInfo: () => ({ musicInfo: selectedTrack ? {id:'local-fixture'} : null }) },
    '@/core/player/player': { playPrev: () => actions.push('prev'), playNext: () => actions.push('next'), togglePlay: () => actions.push('play') },
  }).default
  t.after(() => unmount())
  for (const compact of [true, false]) {
    mount(Transport, { compact, mode: e(UI, { testID: 'sonar-mode' }) })
    await tick()
    const key = compact ? 'sonar-mini-' : 'sonar-full-'
    assert.equal(nodes.has('sonar-mode'), !compact)
    assert.equal(nodes.has(key + 'queue'), true)
    assert.equal(nodes.has(key + 'next'), !compact)
    assert.equal(nodes.has(key + 'prev'), !compact)
    if (compact) {
      const order = [...nodes.keys()].filter(id => id.startsWith(key))
      assert.deepEqual(order, ['sonar-mini-mode', 'sonar-mini-toggle', 'sonar-mini-queue'])
      const trio = order.map(id => nodes.get(id))
      const surface = trio[0].style
      for (const item of trio) {
        assert.deepEqual(item.style, surface)
        assert.equal(item.style.width, 48)
        assert.equal(item.style.height, 48)
        assert.equal(item.accessibilityRole, 'button')
        assert.equal(item.children.props.rawSize, item.testID === 'sonar-mini-toggle' ? 23 : 21)
      }
      assert.equal(trio[0].accessibilityValue.text, 'play_list_order')
      assert.equal(trio[0].accessibilityHint, 'play_cycle_next_hint')
      let stopped = 0
      trio[0].onPress({ stopPropagation() { stopped++ } })
      await tick()
      assert.equal(stopped, 1)
      assert.equal(view.setting['player.togglePlayMethod'], 'random')
      assert.equal(nodes.get(key + 'mode').accessibilityValue.text, 'play_list_random')
      assert.equal(nodes.get(key + 'mode').children.props.name, 'list-random')
      assert.deepEqual(actions, [])
      click(key + 'toggle')
      click(key + 'queue')
      await tick()
      assert.ok(nodes.has('sonar-queue-empty'))
      click('sonar-queue-close')
    } else for (const id of ['prev', 'toggle', 'next']) {
      const item = nodes.get(key + id)
      assert.equal(item.style.width, 48)
      assert.equal(item.style.height, 48)
      assert.equal(item.accessibilityRole, 'button')
      assert.equal(item.children.props.children.props.rawSize, id === 'toggle' ? 30 : 21)
      click(key + id)
    }
    assert.equal(nodes.get(key + 'toggle').accessibilityLabel, playing ? 'pause' : 'play')
    selectedTrack=false; mount(Transport, { compact, mode: e(UI,{testID:'sonar-mode'}) }); await tick();
    assert.equal(nodes.get(key+'toggle').disabled,true);assert.equal(nodes.get(key+'toggle').accessibilityState.disabled,true);
    selectedTrack=true; playing = true
  }
  assert.deepEqual(actions, ['play', 'prev', 'play', 'next'])
})

test('RN renderer: picker cancel, concurrent taps, invalid backup paths, disposal and replacement keep the original intact', async t => {
  const token = 'art-00000000-0000-0000-0000-000000000001.jpg'
  const next = 'art-00000000-0000-0000-0000-000000000002.jpg'
  const settings = { 'playDetail.background': token, 'playDetail.motion': true }
  let selected = pending(), picks = 0
  const released = []
  const gone = { current: false }
  const picker = { directory: '/private', pick: () => { picks++; return selected.promise }, release: x => released.push(x) }
  const api = load('src/screens/PlayDetail/components/playerBackdrop.ts', { 'react-native': { NativeModules: { SonarPlayerBackdrop: picker } } })
  const opts = load('src/screens/PlayDetail/components/SettingPopup/settings/SettingBackdrop.tsx', {
    ...mock, '@/store/setting/hook': { useSettingValue: key => settings[key] },
    '@/utils/hooks': { useUnmounted: () => gone }, '@/core/common': { updateSetting: values => Object.assign(settings, values) },
    '../../playerBackdrop': api,
  }).default
  t.after(() => unmount())
  mount(opts, {})
  for (const invalid of ['../secret', 'https://invalid', 'file:///corrupt', 'art-unknown.jpg']) {
    assert.equal(api.resolveBackdrop(invalid, '/cover'), 'file:///cover')
    api.discardArtwork(invalid)
  }
  assert.equal(api.resolveBackdrop('solid', '/cover'), null)
  assert.equal(api.resolveBackdrop(token, '/cover'), 'file:///private/' + token)
  click('sonar-bg-custom')
  click('sonar-bg-custom')
  selected.resolve(null)
  await tick()
  assert.equal(picks, 1)
  assert.equal(settings['playDetail.background'], token)
  assert.deepEqual(released, [])
  selected = pending()
  click('sonar-bg-custom')
  selected.resolve(next)
  await tick()
  assert.equal(settings['playDetail.background'], next)
  assert.deepEqual(released, [token])
  selected = pending()
  click('sonar-bg-custom')
  gone.current = true
  selected.resolve(token)
  await tick()
  assert.equal(settings['playDetail.background'], next)
  assert.deepEqual(released, [token, token])
})

test('RN renderer: a lost private image followed by a broken cover fails closed and the next track recovers', t => {
  let current = '/missing.jpg'
  const artwork = 'art-12345678-0000-0000-0000-000000000000.jpg'
  const api = load('src/screens/PlayDetail/components/playerBackdrop.ts', { 'react-native': { NativeModules: { SonarPlayerBackdrop: { directory: '/private' } } } })
  const ThemeContext = React.createContext({})
  const StageBackground = load('src/screens/PlayDetail/components/StageBackground.tsx', {
    ...mock,
    'react-native': { ...mock['react-native'], Image: props => e(UI, { ...props, testID: 'backdrop' }) },
    '@/components/common/Image': { defaultHeaders: {} }, '@/components/SizeView': defaultModule(noop),
    '@/store/theme/state': { ThemeContext }, './playerBackdrop': api,
    './stagePalette': { stagePalette: theme => theme },
    '@/store/player/hook': { usePlayerMusicInfo: () => ({ pic: current }) },
    '@/store/setting/hook': { useSettingValue: () => artwork },
  }).default
  t.after(() => unmount())
  mount(StageBackground, {})
  assert.equal(nodes.get('backdrop').source.uri, 'file:///private/' + artwork)
  nodes.get('backdrop').onError()
  assert.equal(nodes.get('backdrop').source.uri, 'file:///missing.jpg')
  nodes.get('backdrop').onError()
  assert.equal(nodes.has('backdrop'), false)
  current = '/new.jpg'
  mount(StageBackground, {})
  assert.equal(nodes.get('backdrop').source.uri, 'file:///new.jpg')
  assert.equal(nodes.get('backdrop').resizeMode, 'cover')
})

test('RN renderer: open, dismiss, follow list changes, reject stale touches and select upcoming without replacing the main queue', async t => {
  const EventEmitter = require('node:events').EventEmitter
  const events = { state_event: new EventEmitter(), app_event: new EventEmitter() }
  const calls = []
  const list = []
  const state = {
    playInfo: { playerListId: 'collection' },
    playMusicInfo: { listId: 'collection', musicInfo: null, isTempPlay: false },
    tempPlayList: [],
  }
  const Queue = load('src/components/player/QueueButton.tsx', {
    ...mock,
    '@/components/common/CompactTransportButton': defaultModule(compactButton()),
    'react-native': { ...mock['react-native'], Modal: UI, Pressable: UI, VirtualizedList: UI },
    '@/components/common/Text': defaultModule(props => e(UI, { ...props, children: null })),
    '@/store/player/state': defaultModule(state),
    '@/store/player/hook': { usePlayInfo: () => state.playInfo, usePlayMusicInfo: () => state.playMusicInfo },
    '@/core/player/playInfo': { getList: () => list },
    '@/core/player/player': {
      playQueueTrack: async (...args) => calls.push(['list', ...args]),
      playUpcomingTrack: async (...args) => calls.push(['later', ...args]),
    },
  }, { global: events }).default
  const rows = () => nodes.get('sonar-queue-list')
  const at = index => {
    const { data, getItem, renderItem } = rows()
    return renderItem({ item: getItem(data, index), index }).props
  }
  t.after(() => unmount())
  mount(Queue, { compact: true })
  assert.equal(nodes.get('sonar-mini-queue').style.width, 48)
  assert.equal(nodes.get('sonar-mini-queue').style.height, 48)
  assert.equal(rows(), undefined)
  click('sonar-mini-queue')
  await tick()
  assert.ok(nodes.has('sonar-queue-empty'))
  for (let i = 0; i < 10000; ++i) list.push({ id: 't' + i, name: 'song ' + i })
  state.playMusicInfo.musicInfo = list[6000]
  events.app_event.emit('myListMusicUpdate', ['not-this-list'])
  assert.ok(nodes.has('sonar-queue-empty'))
  events.app_event.emit('myListMusicUpdate', ['collection'])
  assert.equal(rows().initialScrollIndex, 5998)
  assert.equal(rows().getItemCount(rows().data), 10000)
  assert.equal(at(6000).accessibilityState.selected, true)
  assert.equal(at(5999).accessibilityState.selected, false)
  const old = at(2)
  list.splice(2, 1)
  assert.equal(rows().getItem(rows().data, 2).track.id, 't2')
  old.onPress()
  await tick()
  assert.deepEqual(calls, [])
  assert.equal(events.app_event.listenerCount('myListMusicUpdate'), 0)
  click('sonar-mini-queue')
  await tick()
  const song = { id: 'up', name: 'upcoming' }
  state.tempPlayList.push({ musicInfo: song }, { musicInfo: song })
  events.state_event.emit('playTempPlayListChanged', {})
  assert.equal(rows().getItemCount(rows().data), 10001)
  const second = at(1)
  second.onPress()
  second.onPress()
  assert.deepEqual(calls, [['later', 1, 'up']])
  click('sonar-mini-queue')
  at(4).onPress()
  assert.deepEqual(calls.at(-1), ['list', 'collection', 't3'])
  state.playMusicInfo = { musicInfo: song, isTempPlay: true, listId: null }
  click('sonar-mini-queue')
  assert.equal(at(0).accessibilityState.selected, true)
  assert.equal(at(1).accessibilityState.selected, false)
  click('sonar-queue-close')
  await tick()
  assert.equal(rows(), undefined)
  assert.equal(events.state_event.listenerCount('playTempPlayListChanged'), 0)
})

test('RN renderer: mini has one track line; no elapsed/remaining events or status labels, and keyboard hiding is respected', t => {
  let keyboardShown = false, reach = 0
  const song = { id: '42', name: 'Autumn ' + '长标题'.repeat(42), singer: 'Noon' }
  const Title = load('src/components/player/PlayerBar/components/Title.tsx', {
    ...mock,
    '@/navigation': { navigations: { pushPlayDetailScreen() { reach++ } } },
    '@/store/common/state': defaultModule({ componentIds: { home: 'h' } }),
    '@/store/player/state': defaultModule({ playMusicInfo: { listId: 'songlist' } }),
    '@/store/player/hook': { usePlayerMusicInfo: () => song },
    '@/config/constant': { LIST_IDS: {} },
  }).default
  const Bar = load('src/components/player/PlayerBar/index.tsx', {
    ...mock, './components/Pic': defaultModule(noop), './components/Title': defaultModule(Title),
    './components/ControlBtn': defaultModule(noop), '@/utils/hooks': { useKeyboard: () => ({ keyboardShown }) },
    '@/store/setting/hook': { useSettingValue: () => true },
  }).default
  t.after(() => unmount())
  mount(Bar, { isHome: true })
  const item = nodes.get('sonar-mini-title')
  assert.equal(item.accessibilityLabel, song.name + ' · Noon')
  assert.equal(item.children.props.numberOfLines, 1)
  assert.equal(item.children.props.ellipsizeMode, 'tail')
  const barChildren = nodes.get('sonar-mini-bar').children
  assert.equal(barChildren[1].props.style.flex, 1)
  assert.equal(barChildren[1].props.style.minWidth, 0)
  assert.ok(item.style.minHeight >= 44)
  item.onPress()
  assert.equal(reach, 1)
  keyboardShown = true
  mount(Bar, { isHome: false })
  assert.ok(!nodes.has('sonar-mini-bar'))
})

test('RN renderer: disc animation runs natively only for the active foreground page and stops when reduced motion is requested', async t => {
  const counters = { starts: 0, stops: 0, removed: 0 }
  let appState
  class Value {
    setValue() {}
    interpolate() { return '0deg' }
  }
  const Vinyl = load('src/screens/PlayDetail/Vertical/Vinyl.tsx', {
    ...mock, '@/components/common/Image': defaultModule(noop),
    '@/config/constant': { NAV_SHEAR_NATIVE_IDS: {} }, '@/store/player/hook': { useIsPlay: () => true },
    'react-native': {
      ...mock['react-native'], Easing: { linear: noop },
      AppState: { currentState: 'active', addEventListener(_, handler) { appState = handler; return { remove: () => { counters.removed++ } } } },
      Animated: {
        Value, View: UI,
        timing(_, options) {
          assert.equal(options.useNativeDriver, true)
          assert.equal(options.isInteraction, false)
          return { start: noop, stop: noop }
        },
        loop: () => ({ start: () => { counters.starts++ }, stop: () => { counters.stops++ } }),
      },
    },
  }).default
  const props = { diameter: 300, pic: '/album', motion: true, active: true }
  const render = async extra => { mount(Vinyl, { ...props, ...extra }); await tick() }
  t.after(() => unmount())
  await render({})
  assert.equal(nodes.get('sonar-turntable').style.height, 381)
  assert.equal(counters.starts, 1)
  appState('background')
  await tick()
  assert.equal(counters.stops, 1)
  appState('active')
  await tick()
  await render({ active: false })
  assert.equal(counters.stops, 2)
  await render({ motion: false })
  await render({ pic: null })
  assert.equal(counters.starts, 2)
  unmount()
  await tick()
  assert.equal(counters.removed, 1)
})

test('Stage palette uses the actual bundled black preset without modifying it, and restores light comments and custom images', () => {
  const presets = load('src/theme/themes/themes.ts', {}).default
  const black = presets.find(x => x.id === 'black')
  const original = JSON.stringify(black)
  const { buildActiveThemeColors } = load('src/theme/themes/index.ts', {
    '@/utils/data': {}, '@/theme/themes/themes': defaultModule(presets),
    '@/store/setting/state': defaultModule({ setting: {} }), '@/store/theme/state': defaultModule({}),
    '@/utils': {}, '@/utils/fs': {},
    './images/china_ink.jpg': 1, './images/jqbg.jpg': 2, './images/landingMoon2.png': 3, './images/myzcbg.jpg': 4, './images/xnkl.png': 5,
  })
  const { stagePalette } = load('src/screens/PlayDetail/components/stagePalette.ts', {
    '@/theme/themes/themes': defaultModule(presets), '@/theme/themes': { buildActiveThemeColors },
  })
  const light = { id: 'grey', isDark: false }
  const cover = stagePalette(light, true, false)
  assert.equal(cover.isDark, true)
  assert.equal(cover['c-font'], '#FFFAF6')
  assert.equal(cover['bg-image'], undefined)
  assert.equal(stagePalette(light, true, true)['c-content-background'], '#FFFFFF')
  assert.equal(stagePalette(light, false, false).isDark, false)
  assert.equal(stagePalette(cover, true, true).isDark, true)
  assert.equal(JSON.stringify(black), original)
})

test('RN renderer: a late motion preference cannot override the latest system signal', async t => {
  const initial = pending()
  let onChange, visible, removed = false
  const hooks = load('src/screens/PlayDetail/components/useStageMotion.ts', {
    react: React,
    'react-native': { AccessibilityInfo: {
      addEventListener: (key, handler) => { onChange = handler; return { remove() { removed = true } } },
      isReduceMotionEnabled: () => initial.promise,
    } },
    '@/store/setting/hook': { useSettingValue: () => true },
  })
  const Probe = () => { visible = hooks.useStageMotion(); return null }
  t.after(() => unmount())
  mount(Probe, {})
  await tick()
  assert.equal(visible, false)
  onChange(true)
  initial.resolve(false)
  await tick()
  assert.equal(visible, false)
  onChange(false)
  assert.equal(visible, true)
  unmount()
  await tick()
  assert.equal(removed, true)
})

test('RN renderer: start at the actual share entry, no navigation until confirmed, dismiss invalidates clipboard work', async t => {
  const root = 'src/screens/Home/Views/SongList/HeaderBar/OpenList/'
  let readClipboard = 0, dismiss = 0
  const requests = []
  const clipboard = pending()
  const component = (testID, props) => e(UI, { ...props, testID, children: null })
  const Modal = load(root + 'Modal.tsx', {
    react: React, 'react/jsx-runtime': jsx,
    'react-native': { Keyboard: { dismiss() { dismiss++ } }, StyleSheet: { hairlineWidth: 1, create: x => x },
      View: UI, Pressable: UI, Modal: UI, KeyboardAvoidingView: UI },
    '@react-native-clipboard/clipboard': defaultModule({ getString() { readClipboard++; return clipboard.promise } }),
    '@/components/common/Input': defaultModule(props => component('share-input', props)),
    '@/components/common/Text': defaultModule(noop),
    '@/components/common/headerControl': { headerControlMetrics: { sheetRadius: 12, radius: 6 } },
    '@/screens/Home/Views/Setting/settings/Basic/UserApiEditModal/sourceUi': {
      SourceButton(props) { return component(props.label, props) }, useSourceColors: () => ({}) },
    './sharedPlaylist': load(root + 'sharedPlaylist.ts', {}),
  }).default
  const launcher = load(root + 'index.tsx', {
    react: React, 'react/jsx-runtime': jsx,
    './Modal': defaultModule(Modal),
    '@/components/common/HeaderControlButton': defaultModule(UI),
    '@/navigation': { navigations: { pushSonglistDetailScreen(home, {id, source}) { requests.push({home, id, source}) } } },
    '@/store/common/state': defaultModule({ componentIds: { home: 'test-home' } }),
  }).default
  t.after(() => unmount())
  mount(launcher, {})
  assert.equal(nodes.has('share-input'), false)
  click('sonar-open-shared-playlist'); await tick()
  assert.equal(readClipboard, 0)
  assert.equal(nodes.get('打开').disabled, true)
  nodes.get('share-input').onChangeText('https://music.163.com.example.invalid/playlist?id=123'); await tick()
  assert.equal(nodes.get('打开').disabled, true)
  assert.deepEqual(requests, [])
  click('粘贴'); assert.equal(readClipboard, 1)
  click('取消'); await tick()
  clipboard.resolve('https://y.qq.com/n/ryqq/playlist/888'); await tick()
  click('sonar-open-shared-playlist'); await tick()
  assert.equal(nodes.get('share-input').value, '')
  assert.deepEqual(requests, [])
  nodes.get('share-input').onChangeText('https://music.163.com/#/playlist?id=123'); await tick()
  assert.equal(nodes.get('打开').disabled, false)
  assert.deepEqual(requests, [])
  click('打开'); await tick()
  assert.deepEqual(requests, [{home: 'test-home', id: '123', source: 'wy'}])
  assert.equal(nodes.has('share-input'), false)
  assert.equal(dismiss, 2)
})
