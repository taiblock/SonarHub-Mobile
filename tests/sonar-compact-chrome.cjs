const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule } = require('./load-source.cjs')
const common = 'src/components/common/'
const controls = load(common + 'headerControl.ts', {})
const jsx = (type, props) => ({ type, props })
let density = controls.densityFor('compact')
const setting = { 'common.interfaceDensity': 'compact' }
const modules = {
  react: { forwardRef: fn => fn, useMemo: fn => fn(), useState: value => [value, () => {}], useRef: current => ({current}), useImperativeHandle() {} },
  'react/jsx-runtime': { jsx, jsxs: jsx },
  'react-native': { TouchableOpacity: 'Button', View: 'View', StyleSheet: { create: x => x } },
  '@/components/common/headerControl': controls, './headerControl': controls,
  '@/components/common/InterfaceDensity': { useInterfaceDensity: () => density },
  '@/components/common/Icon': { Icon: 'Icon' },
  '@/components/common/Text': defaultModule('Text'),
  'react-native-vector-icons/MaterialCommunityIcons': defaultModule('Material'),
  '@/store/common/hook': { useNavActiveId: () => 'nav_top' },
  '@/store/theme/hook': { useTheme: () => ({}) },
  '@/core/common': { updateSetting: data => Object.assign(setting, data) },
}
test('density compact, standard, relaxed: instant toggle, 44dp hit targets, no lyrics side effects', () => {
  const menu = load('src/screens/Home/Views/Setting/settings/Basic/InterfaceDensity.tsx', modules).default
  const btn = load(common + 'HeaderControlButton.tsx', modules).default
  assert.equal(controls.densityFor('corrupt').mode, 'compact')
  for (const [index, mode, size, h, gap] of [[1,'standard',14,36,8],[2,'relaxed',15,40,10],[0,'compact',13,32,6]]) {
    menu().props.children[1].props.children[index].props.onPress()
    assert.deepEqual(setting, { 'common.interfaceDensity': mode })
    density = controls.densityFor(setting['common.interfaceDensity'])
    const active = menu().props.children[1].props.children[index]
    assert.equal(active.props.accessibilityState.checked, true)
    const tab = btn({ label: '热歌榜', selected: true })
    const frame = tab.props.children[0].props.style[0]
    assert.equal(tab.props.style.height, 44)
    assert.equal(tab.props.style.height - frame.top - frame.bottom, h)
    assert.equal(tab.props.children[1].props.size, size)
    assert.equal(density.gap, gap)
    assert.equal(btn({ label: '新歌榜', selected: false }).props.children[0], null)
    assert.ok(density.tabGap < 6)
  }
})
test('source display strips only a localized suffix and keeps provider identities', () => {
  const {shortSourceLabel} = controls
  for (const [name, short] of [['小蜗音乐','小蜗'],['小蝸音樂','小蝸'],['KW Music','KW'],['音乐','音乐'],['NetEase','NetEase'],['音乐工作室','音乐工作室']]) assert.equal(shortSourceLabel(name),short)
  const selector = load('src/components/SourceSelector.tsx', {
    ...modules, '@/components/common/DorpDownMenu': defaultModule('Menu'), '@/store/setting/hook': { useSettingValue: () => 'alias' },
    '@/lang': {useI18n: () => () => '小蜗音乐'}, '@/utils/tools': {createStyle: value => value},
  })
  assert.deepEqual(selector.useSourceListI18n(['kw'],true), [{action: 'kw', label: '小蜗'}])
  assert.equal(selector.default({ compact:true },{}).props.children.props.children[1].props.children,'小蜗音乐')
  assert.equal(selector.default({ compact:true, shortNames:true },{}).props.children.props.children[1].props.children,'小蜗')
})
test('bottom tabs keep five labels, native slider, filled disc, three rounded bars, heart and clock with return arrow', () => {
  const nav = load('src/screens/Home/Vertical/BottomNav.tsx', modules).default
  const tabs = nav().props.children
  assert.deepEqual(tabs.map(item => item.props.accessibilityLabel), ['歌单','排行榜','我的列表','收听历史','设置'])
  const glyphs = tabs.map(item => item.props.children[0]).map(g => g.type(g.props))
  assert.equal(glyphs[0].props.name, 'circle')
  assert.equal(glyphs[1].props.children.length, 3)
  assert.equal(glyphs[2].props.name, 'heart')
  assert.equal(glyphs[3].props.children[0].props.name, 'history')
  assert.equal(glyphs[3].props.children[1].props.children.props.name, 'clock')
  assert.equal(glyphs[4].props.name, 'slider')
  const { Icon, iconNames } = load(common + 'Icon.tsx', {
    ...modules, react: { memo: f => f },
    '@/store/theme/hook': { useTheme: () => ({}), useTextShadow: () => false },
    '@/utils/pixelRatio': { scaleSizeW: x => x },
  })
  const glyphmap = require('react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json')
  assert.equal(Object.keys(iconNames).length, 52)
  for (const [name, glyph] of Object.entries(iconNames)) {
    assert(glyphmap[glyph], glyph)
    const item = Icon({ name, rawSize: 21, color: '#fefefe' })
    assert.equal(item.props.name, glyph)
    assert.equal(item.props.size, 21)
    assert.equal(item.props.color, '#fefefe')
  }
  assert.equal(iconNames.slider, 'tune')
})

test('my list shows left-aligned Create then Import at narrow width; both original actions still work', () => {
  const local = {id: 'sonar_local_songs'}
  const lists = [{id: 'fav'}, local]
  const calls = []
  const header = load(common + 'HeaderControlButton.tsx', modules).default
  const screen = load('src/screens/Home/Views/Mylist/MyList/index.tsx', {
    ...modules, react: { ...modules.react, useEffect () {} },
    '@/components/common/HeaderControlButton': defaultModule('Header'),
    '@/store/list/state': defaultModule({ userList: lists }),
    '@/store/list/hook': { useMyList: () => lists },
    './listAction': {},
    ...Object.fromEntries(['ListMenu','ListNameEdit','List','ListImportExport','ListMusicSort','DuplicateMusic'].map(name => ['./'+name, defaultModule(name)])),
  }).default
  const children = screen().props.children
  const row = children[0].props
  const buttons = row.children
  assert.equal(row.style.flexDirection, 'row')
  assert.equal(row.style.justifyContent, 'flex-start')
  assert.equal(row.style.alignSelf, 'stretch')
  assert.equal(row.style.flexWrap, 'wrap')
  assert.deepEqual(buttons.map(x => x.props.label), ['新建','导入'])
  for (const mode of ['compact','standard','relaxed']) {
    density = controls.densityFor(mode)
    const actual = buttons.map(x => header(x.props).props)
    let width = row.style.gap
    for (const {style,accessibilityLabel} of actual) {
      assert(style.height >= 44 && style.minWidth >= 44)
      width += Math.max(style.minWidth, accessibilityLabel.length * density.fontSize * 1.5 + style.paddingHorizontal * 2)
    }
    assert(width <= 240 - 28, 'fits assumed 240dp viewport with 1.5x text, wraps if needed')
  }
  children.find(x => x?.type === 'ListNameEdit').props.ref.current = {showCreate: i => calls.push(i)}
  children.find(x => x?.type === 'ListImportExport').props.ref.current = {selectFile: (item, mode) => calls.push([item.id,mode])}
  buttons.forEach(x => x.props.onPress())
  assert.deepEqual(calls, [2, ['sonar_local_songs', 2]])
  lists.pop()
  assert.equal(screen().props.children[0].props.children[1], null)
})
