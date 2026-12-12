
const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule } = require('./load-source.cjs')
const jsx = (type, props) => ({ type, props })
const createStyle = value => value
const react = { useState: value => [value, () => {}], useRef: current => ({ current }), useMemo: f => f(), useEffect() {}, useCallback: f => f, memo: f => f }
const mocks = { react, 'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
  'react-native': { View: 'View', TouchableOpacity: 'TouchableOpacity', Pressable: 'Pressable', FlatList: 'List', AppState: {} },
  './useStageMotion': { useStageMotion: () => true },
  '@/store/setting/hook': { useSettingValue: () => true },
  '@/utils/tools': { createStyle }, '@/store/theme/hook': { useTheme: () => ({}) },
  '@/components/common/Text': { ...defaultModule('Text'), AnimatedColorText: 'AnimatedText' },
  '@/lang': { useI18n: () => key => key },
}
const find = (tree, fn) => {
  if (Array.isArray(tree)) return tree.map(item => find(item, fn)).find(Boolean)
  if (tree?.type) return fn(tree) ? tree : find(tree.props.children, fn)
}
test('three icon pages share one native pager and never push a second comment stack', () => {
  const pages = []; const keep = []
  const Stage = load('src/screens/PlayDetail/Vertical/index.tsx', {
    ...mocks, './Pic': defaultModule('Cover'), './Lyric': defaultModule('Lyric'),
    './Player': defaultModule('Player'), './components/Header': defaultModule('Header'),
    'react-native-pager-view': defaultModule('Pager'),
    '@/utils/nativeModules/utils': { screenkeepAwake() { keep.push(true) }, screenUnkeepAwake() { keep.push(false) } },
    '@/store/common/state': defaultModule({ componentIds: {} }),
    '@/components/common/Icon': { Icon: 'Icon' }, '@/screens/Comment': { InlineComments: 'Comments' },
    '../components/useStageMotion': { useStageMotion: () => true },
  }).default
  const page = Stage({ componentId: 'qa-player' })
  const pager = find(page, node => node.type === 'Pager')
  pager.props.ref.current = { setPage: i => pages.push(i) }
  find(pager, node => node.type === 'Cover').props.onPress()
  assert.deepEqual(pages, [1])
  pager.props.onPageSelected({ nativeEvent: { position: 1 } })
  assert.deepEqual(keep, [true])
  assert.equal(pager.props.children.length, 3)
  assert.equal(pager.props.children[2].props.children.type, 'Comments')
  const lyrics = find(pager, node => node.type === 'Lyric')
  pager.props.onPageScrollStateChanged({ nativeEvent: { pageScrollState: 'dragging' } })
  lyrics.props.onStagePress()
  assert.deepEqual(pages, [1])
  pager.props.onPageScrollStateChanged({ nativeEvent: { pageScrollState: 'idle' } })
  lyrics.props.onStagePress()
  const comment = find(page, node => node.props.testID === 'sonar-play-comments')
  assert.equal(comment.props.accessibilityLabel, 'play_detail_tab_comments')
  comment.props.onPress()
  assert.deepEqual(pages, [1, 2])
  pager.props.onPageSelected({ nativeEvent: { position: 2 } })
  assert.deepEqual(keep, [true, false])
  find(page, node => node.props.testID === 'sonar-play-cover-tab').props.onPress()
  assert.deepEqual(pages, [1, 2, 0])
})

test('empty and active lyric presentation open comments, landscape has no tap interception', () => {
  const verses = [{ text: 'qa-verse', time: 1, extendedLyrics: [] }]
  let data = []
  const Lyric = load('src/screens/PlayDetail/components/LyricView.tsx', {
    ...mocks, '@/plugins/lyric': { useLrcSet: () => data, useLrcPlay: () => ({ line: 0 }) },
    '@/store/setting/hook': { useSettingValue: () => 20 }, '@/utils/pixelRatio': { setSpText: v => v },
    './PlayLine': defaultModule('Seek'), './lyricGeometry': {},
  }).default
  let taps = 0
  const onStagePress = () => taps++
  find(Lyric({ onStagePress }), node => node.props.testID === 'sonar-lyric-tap-comments').props.onPress()
  data = verses
  const list = find(Lyric({ onStagePress }), node => node.type === 'List')
  list.props.renderItem({ item: data[0], index: 0 }).props.onPress()
  const landscape = find(Lyric({ horizontal: true, onStagePress }), node => node.type === 'List')
  assert.equal(landscape.props.renderItem({ item: data[0], index: 0 }).props.onPress, undefined)
  assert.equal(typeof list.props.onScrollBeginDrag, 'function')
  assert.equal(taps, 2)
})

test('manual lyric drag and fling cannot route to comments, settled taps still work and include translated verses', () => {
  const lines = [
    { text: 'verse', time: 1, extendedLyrics: ['translation', 'romanization'] },
    { text: 'next', time: 2, extendedLyrics: [] },
  ]
  const Lyric = load('src/screens/PlayDetail/components/LyricView.tsx', {
    ...mocks, '@/plugins/lyric': { useLrcSet: () => lines, useLrcPlay: () => ({ line: 0 }) },
    '@/store/setting/hook': { useSettingValue: () => 20 }, '@/utils/pixelRatio': { setSpText: v => v },
    './PlayLine': defaultModule('Seek'), './lyricGeometry': { lyricAtCenter: () => 0 },
  }, { setTimeout: () => 42, clearTimeout() {} }).default
  let taps = 0
  const list = find(Lyric({ onStagePress: () => taps++ }), node => node.type === 'List').props
  const row = list.renderItem({ item: lines[0], index: 0 }).props
  const next = list.renderItem({ item: lines[1], index: 1 }).props
  list.onScrollBeginDrag({ nativeEvent: { contentOffset: { y: 40 }, layoutMeasurement: { height: 160 } } })
  row.onPress()
  list.ListHeaderComponent.props.onPress()
  list.onScrollEndDrag()
  list.onMomentumScrollBegin()
  next.onPress()
  list.ListFooterComponent.props.onPress()
  assert.equal(taps, 0)
  list.onMomentumScrollEnd()
  next.onPress()
  list.ListHeaderComponent.props.onPress()
  assert.equal(taps, 2)
  assert.match(row.accessibilityLabel, /verse.*translation.*romanization/)
  assert.equal(row.accessibilityHint, 'play_detail_tap_comments')
  assert.equal(next.accessibilityRole, 'button')
})

test('switching artwork mid-fade never leaves a dim cover with reduced motion or a failed preference lookup', async () => {
  const { tick, pending } = require('./load-source.cjs')
  const effects = []
  let status = Promise.resolve(false)
  let opacity = 1
  let animations = 0
  const value = { setValue: next => { opacity = next }, stopAnimation() {} }
  const Pic = load('src/screens/PlayDetail/Vertical/Pic.tsx', {
    ...mocks, react: { ...react, useEffect: effect => effects.push(effect) },
    'react-native': { ...mocks['react-native'], AccessibilityInfo: { isReduceMotionEnabled: () => status },
      Animated: { View: 'Artwork', Value: function () { return value }, timing: () => ({ start() { animations++ } }) } },
    '@/components/common/Icon': { Icon: 'Icon' }, '@/store/player/hook': { usePlayerMusicInfo: () => ({ pic: 'art' }) },
    '@/utils/hooks': { useWindowSize: () => ({ width: 390, height: 780 }) }, '@/config/constant': { NAV_SHEAR_NATIVE_IDS: {} },
    '@/navigation': { useNavigationComponentDidAppear() {} }, './components/Header': { HEADER_HEIGHT: 60 },
    './Vinyl': defaultModule('Vinyl'), '@/components/common/Image': defaultModule('Image'), '@/store/common/hook': { useStatusbarHeight: () => 0 },
    '@/store/common/state': defaultModule({ componentIds: {} }),
  }).default
  Pic({ componentId: 'qa', accessibilityLabel: 'lyrics', onPress() {} })
  const reveal = effects.at(-1)
  const stop = reveal()
  await tick()
  assert.equal(animations, 1)
  opacity = 0.25
  stop()
  status = Promise.resolve(true)
  reveal() // no further animation when reduced motion is enabled
  await tick()
  assert.equal(opacity, 1)
  const stale = pending()
  status = stale.promise
  reveal()()
  opacity = 0.1
  status = Promise.reject(new Error('preference unavailable'))
  reveal()
  stale.resolve(false)
  await tick()
  assert.equal(opacity, 1)
  assert.equal(animations, 1)
})
