const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule } = require('./load-source.cjs')
const jsx = (type, props) => ({ type, props })
const react = { memo: fn => fn, useRef:current=>({current}), forwardRef: fn => fn, useImperativeHandle() {}, useState: fn => [typeof fn === 'function' ? fn() : fn, () => {}], useEffect() {}, useMemo: fn => fn() }
const theme = { 'c-font': '#e8ebef', 'c-font-label': '#afb7c2', 'c-500': '#506077', 'c-700': '#c2cedf', 'c-button-font': '#404a56' }
const controls = load('src/components/common/headerControl.ts', {})
const text = defaultModule('Text')
const modules = {
  react,
  'react/jsx-runtime': { jsx, jsxs: jsx },
  'react-native': { View:'View', ScrollView:'ScrollView', TouchableOpacity:'Button', FlatList:'FlatList', Alert:{}, StyleSheet:{create:s=>s, absoluteFill:{}, hairlineWidth:0.5}, useWindowDimensions:()=>({fontScale:1}) },
  '@/components/common/headerControl': controls,
  '@/components/common/InterfaceDensity': { useInterfaceDensity: () => controls.densityFor('standard') },
  '@/components/common/Icon': { Icon: 'Icon' }, '@/components/common/Text': text, './Text': text, '@/components/common/Image': defaultModule('Image'),
  '@/components/player/Progress': defaultModule('Progress'), '@/components/player/ProgressBar': defaultModule('Progress'), './Status': defaultModule('Status'),
  '@/components/player/useSeekBar': { useSeekBar: () => ({maxPlayTimeStr:'1:11:24',nowPlayTimeStr:'11:11',bar:{}}) },
  '../Main': { SETTING_SCREENS:['basic','player'] }, '@/utils/pixelRatio':{scaleSizeH:n=>n}, '@/theme': { BorderWidths: {normal:1} }, '@/store/theme/hook': { useTheme: () => theme },
  '@/utils/tools': { createStyle: x=>x }, '@/lang':{useI18n:()=> (key)=>key},
  '@/core/history': { getHistory:()=>[], subscribeHistory:()=>()=>{}, clearHistory: async()=>{} },
  '@/core/discoveryPlayback': { playDiscoveryTracks:async()=>{} },
}
const g = { global: { lx:{settingActiveId:'basic'} } }
const scan = tree => Array.isArray(tree) ? tree.flatMap(scan) : !tree?.props ? [] : [tree,...scan(tree.props.children)]
test('landscape playback clock uses tabular digits like the portrait clock', () => {
  const render = load('src/screens/PlayDetail/Horizontal/Player/PlayInfo.tsx', modules).default
  const row = scan(render()).find(node=>node.props.timeStr==='11:11')
  const clock = row.type(row.props)
  assert.deepEqual(clock.props.style.fontVariant, ['tabular-nums'])
  assert.equal(clock.props.children, '11:11')
})
test('landscape Settings rail reserves stable icon position and exposes selected tabs', () => {
  const render = load('src/screens/Home/Views/Setting/Horizontal/NavList.tsx', modules, g).default
  let selected
  const list=render({ onChangeId:id=>{selected=id} })
  const buttonFor=item=> {
    const el=list.props.renderItem({item})
    return scan(el.type(el.props)).find(n=>n.type==='Button')
  }
  const basic=buttonFor('basic'), player=buttonFor('player')
  assert.equal(basic.props.accessibilityRole,'tab')
  assert.equal(basic.props.accessibilityLabel,'setting_basic')
  assert.equal(basic.props.accessibilityState.selected,true)
  assert.equal(player.props.accessibilityState.selected,false)
  assert.equal(basic.props.style.height, controls.headerControlMetrics.touchHeight)
  assert.equal(basic.props.children[0].props.style.width,player.props.children[0].props.style.width)
  player.props.onPress()
  assert.equal(selected,'player')
})
test('History omits meaningless empty dashboard cards and disables no-op destructive action',()=>{
  const render = load('src/screens/Home/Views/History/index.tsx',modules).default
  const nodes=scan(render())
  assert.equal(nodes.find(n=>n.props.testID==='sonar-history-clear').props.disabled,true)
  assert.equal(nodes.some(n=>n.props.testID==='sonar-history-metrics'),false)
  assert.equal(nodes.some(n=>n.props.children==='播放歌曲后，这里会显示收听记录'),true)
})

test('History metric rails fit compact, wide, and increased font scale',()=>{
  const f=controls.layoutMetricColumns
  assert.equal(f(320,1,8),2)
  assert.equal(f(420,1,8),4)
  assert.equal(f(420,1.5,8),2)
  assert.equal(f(240,1.5,8),1)
  const e={id:'fixture',at:new Date(2026,11,20,12).getTime(),name:'测试歌曲',singer:'测试乐队'}
  const feed={...modules,'@/core/history':{...modules['@/core/history'],getHistory:()=>[e]}}
  const render=load('src/screens/Home/Views/History/index.tsx',feed).default
  const nodes=scan(render())
  assert.equal(nodes.filter(n=>n.props.testID==='sonar-history-metric-row').length,2)
  assert.ok(nodes.some(n=>n.props.accessibilityLabel==='累计播放，1'))
  assert.ok(nodes.some(n=>n.props.accessibilityLabel==='测试歌曲，测试乐队，1 次' && n.props.accessibilityState.disabled))
})
test('landscape player icon controls expose labels, state and 44dp hit areas',()=>{
  const btn=load('src/screens/PlayDetail/Horizontal/components/Btn.tsx',{
    ...modules,'@/config/constant':{HEADER_HEIGHT:32},'@/utils/pixelRatio':{scaleSizeW:n=>n},
  }).default
  const view=btn({label:'桌面歌词',icon:'lyric-on',selected:true,onPress:()=>{}})
  assert.equal(view.props.accessibilityRole,'button')
  assert.equal(view.props.accessibilityLabel,'桌面歌词')
  assert.equal(view.props.accessibilityState.selected,true)
  assert.equal(view.props.style.width, controls.headerControlMetrics.touchHeight)
  assert.equal(view.props.style.height, controls.headerControlMetrics.touchHeight)
})
