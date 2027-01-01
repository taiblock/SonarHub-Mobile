const test=require('node:test')
const a=require('node:assert/strict')
const fs=require('node:fs')
const {compileFunction}=require('node:vm')
const React=require('react')
const jsx=require('react/jsx-runtime')
const {load,defaultModule,tick}=require('./load-source.cjs')
const RN={}
const native={
  RCTEventEmitter:{register(){}},ReactFiberErrorDialog:{showErrorDialog:()=>false},
  ReactNativeViewConfigRegistry:{get:name=>({uiViewClassName:name,validAttributes:{}})},
  UIManager:{setChildren(){},createView(){},updateView(){},manageChildren(){}},
}
const engine='node_modules/react-native/Libraries/Renderer/implementations/ReactNativeRenderer-prod.js'
compileFunction(fs.readFileSync(engine,'utf8'),['require','exports'],{filename:engine})((id)=>{
  if(id.endsWith('ReactNativePrivateInitializeCore'))return {}
  if(id.endsWith('ReactNativePrivateInterface'))return native
  return require(id)
},RN)
const icons=load('src/config/applicationIcon.ts',{})
const events=new (require('node:events').EventEmitter)()
const tree=new Map()
const UI=props=>{
  React.useLayoutEffect(()=>{
    if(!props.testID)return
    tree.set(props.testID,props)
    return ()=>{tree.delete(props.testID)}
  })
  return jsx.jsx('RCTView',{children:props.children})
}
const state={setting:{'common.applicationIcon':'05','common.apiSource':'unchanged-fixture'}}
const write=[]
const hook=load('src/store/setting/hook.ts',{react:React,'./state':defaultModule(state)},{global:{state_event:events}})
let mode='light',fontScale=1
const palettes={light:{'c-font':'#202327','c-primary-font':'#314C9C','c-border-background':'#CBCACC','c-content-background':'#FAF7F0'},
  dark:{'c-font':'#F0F1F5','c-primary-font':'#BEC9FC','c-border-background':'#585C63','c-content-background':'#191A1E'}}
const nativeShortcutCalls=[]
let nextShortcutResult='requested',nextShortcutState='available',shortcutTimerId=0
const shortcutTimers=new Map(),shortcutAppEvents=new (require('node:events').EventEmitter)()
const shortcutMockClock={setTimeout:cb=>{const id=++shortcutTimerId;shortcutTimers.set(id,cb);return id},clearTimeout:id=>shortcutTimers.delete(id)}
const deps={
  react:React,'react/jsx-runtime':jsx,
  'react-native':{ Image:UI,TouchableOpacity:UI,View:UI,StyleSheet:{create:x=>x},useWindowDimensions:()=>({fontScale}), NativeModules:{SonarDesktopShortcut:{async apply(id){nativeShortcutCalls.push(id);return nextShortcutResult},async getState(){return nextShortcutState}}}, AppState:{currentState:'active',addEventListener(name,fn){shortcutAppEvents.on(name,fn);return{remove(){shortcutAppEvents.off(name,fn)}}}} },
  '@/components/common/Text':defaultModule(p=>jsx.jsx(UI,{...p,displayText:p.children,children:null})),
  '@/components/common/Icon':{Icon:()=>null},
  '@/store/setting/hook':hook,
  '@/store/theme/hook':{useTheme:()=>palettes[mode]},
  '@/core/common':{updateSetting:p=>{write.push(p);Object.assign(state.setting,p);events.emit('configUpdated',Object.keys(p),p)}},
  '@/lang':{useI18n:()=>k=>require('../src/lang/zh-cn.json')[k]},
  '@/config/applicationIcon':icons,
  '@/config/applicationIconArtwork':{getApplicationIconArtwork:v=>icons.normalizeApplicationIcon(v)},
}
const Picker=load('src/screens/Home/Views/Setting/settings/Basic/ApplicationIconPicker.tsx',deps,shortcutMockClock).default
const Mark=load('src/components/common/SonarMark.tsx',deps).default
// An app-local picker exercised through the actual RN renderer on simulated native hosts.
test('application entry opens, shows precisely allowed choices, follows both groups, persists and restores',async(ctx)=>{
 ctx.after(()=>{ RN.unmountComponentAtNode(11);RN.unmountComponentAtNode(21) })
 const at=(id)=>tree.get('sonar-icon-'+id)
 const click=(id)=>at(id).onPress()
 const mount=()=>RN.render(jsx.jsx(Picker,{}),11)
 const unmount=()=>RN.unmountComponentAtNode(11)
 mount();await tick()
 a.equal(at('expander').accessibilityState.expanded,false);a(!at('color-A'))
 click('expander');await tick()
 a.equal(at('expander').accessibilityState.expanded,true)
 a.deepEqual([...tree.keys()].filter(x=>x.startsWith('sonar-icon-shape-')),['01','02','05','11','15'].map(x=>'sonar-icon-shape-'+x))
 a.deepEqual([...tree.keys()].filter(x=>x.startsWith('sonar-icon-color-')),['original','A','B','C','E'].map(x=>'sonar-icon-color-'+x))
 a(at('restore').disabled);a(at('color-original').accessibilityState.checked)
 click('color-B');await tick()
 click('shape-15');await tick()
 a.equal(state.setting['common.applicationIcon'],'15-B')
 a.equal(state.setting['common.apiSource'],'unchanged-fixture')
 a(at('shape-15').accessibilityState.checked&&at('color-B').accessibilityState.checked)
 a.deepEqual(write,[{'common.applicationIcon':'05-B'},{'common.applicationIcon':'15-B'}])
 RN.render(jsx.jsx(Mark,{size:28}),21);await tick()
 a.equal(tree.get('sonar-app-mark').source,'15-B')
 // The real shared SonarMark uses the same subscription, rather than baking Windows assets into the app name.
 a.match(fs.readFileSync('src/components/common/SonarMark.tsx','utf8'),/source=\{getApplicationIconArtwork\(choice\)\}/)
 unmount();await tick();mount();await tick()
 a.match(at('current').displayText,/15.*B/)
 click('expander');await tick();a(at('color-B').accessibilityState.checked)
 click('restore');await tick()
 a.equal(state.setting['common.applicationIcon'],'05')
 a.equal(tree.get('sonar-app-mark').source,'05')
 RN.unmountComponentAtNode(21)
 a(at('shape-05').accessibilityState.checked&&at('color-original').accessibilityState.checked)
 a(at('restore').disabled)
 unmount();await tick()
})

test('two palettes remain inside their content in light/dark, 304–900dp and system font scaling',async()=>{
 const mount=()=>RN.render(jsx.jsx(Picker,{}),11)
 const at=(id)=>tree.get('sonar-icon-'+id)
 const flat=styles=>Object.assign({},...(Array.isArray(styles)?styles.flat(Infinity):[styles]).filter(Boolean))
 for(const theme of ['light','dark']) for(const width of [304,320,360,412,600,900]) for(const scale of [1,1.3,2]){
   mode=theme;fontScale=scale
   mount();await tick();at('expander').onPress();await tick()
   at('choices-layout').onLayout({nativeEvent:{layout:{width}}});await tick()
   const boxes=['color-original','color-A','color-B','color-C','color-E','shape-05'].map(k=>flat(at(k).style))
   const w=icons.applicationIconCellWidth(width,scale),gap=icons.APPLICATION_ICON_GAP
   a(w>=120&&w<=width,JSON.stringify({width,scale,w}))
   const cap=Math.floor((width+gap)/(w+gap))
   a(cap>=1&&cap<=5&&cap*w+(cap-1)*gap<=width)
   for(const box of boxes){
    a.equal(box.width,w);a(box.minHeight>=48);a.equal(box.backgroundColor,palettes[theme]['c-content-background'])
   }
   RN.unmountComponentAtNode(11);await tick()
 }
})

// Mount the actual Home pager, bottom navigation, mode selector and portrait settings route.
// Only the unrelated tabs, OS events and Scroller native hosts are mocked.
test('bottom Settings tab in portrait immediately exposes the real picker as the first Basic setting', async(ctx)=>{
  const place='src/screens/Home/'
  const blank=defaultModule(()=>null)
  const marker=id=>defaultModule(()=>jsx.jsx(UI,{testID:id}))
  const common={navActiveId:'nav_songlist',componentIds:{}}
  const nav=(id)=>{common.navActiveId=id;events.emit('navActiveIdUpdated',id)}
  const window={global:{lx:{homePagerIdle:true},state_event:events},requestAnimationFrame:cb=>setImmediate(cb)}
  const nativeDeps={...deps,'react-native':{...deps['react-native'],ScrollView:p=>jsx.jsx(UI,{...p,testID:'portrait-scroll'}),TouchableOpacity:p=>jsx.jsx(UI,{...p,testID:p.testID??(p.accessibilityRole==='tab'?'tab-'+p.accessibilityLabel:undefined)})}}
  nativeDeps['react-native'].TextInput=React.forwardRef((p,ref)=>{React.useImperativeHandle(ref,()=>({focus(){}}));return jsx.jsx(UI,p)})
  nativeDeps['react-native'].Pressable=UI
  const filter=load(place+'Views/Setting/components/SettingsSearchField.tsx',nativeDeps)
  const Section=defaultModule(p=>jsx.jsx(UI,{testID:p.title,sectionEntries:React.Children.toArray(p.children),children:p.children}))
  const portrait=defaultModule(load(place+'Views/Setting/Vertical/Main.tsx',{
    ...nativeDeps,
    '../components/SettingsSearchField':filter,
    '../settings/About':marker('about'),
    '../components/Section':Section,
    '../settings/Theme':marker('theme'),
    '../settings/Basic/Source':marker('source'),
    '../settings/Basic/InterfaceDensity':marker('density'),
    '../settings/Basic/ApplicationIconPicker':defaultModule(Picker),
    '../settings/Player/AudioEffects':marker('effects'),
    '../settings/Player/PlayHighQuality':marker('quality'),
    '../settings/Player/PlaybackOptions':marker('playback'),
    '../settings/Backup':marker('backup'),
  }).default)
  const setting=defaultModule(load(place+'Views/Setting/index.tsx',{
    ...nativeDeps,
    '@/utils/hooks':{useHorizontalMode:()=>false},
    './Vertical':portrait,'./Horizontal':marker('unexpected-landscape'),
    '@/utils/hooks/useBackHandler':{useBackHandler(){}},
    '@/store/common/state':defaultModule(common),
    '@/core/common':{setNavActiveId:nav},
  }).default)
  const Pager=React.forwardRef((p,ref)=>{
    React.useImperativeHandle(ref,()=>({setPageWithoutAnimation(){},setScrollEnabled(){}}))
    return jsx.jsx(UI,{children:p.children})
  })
  const home=load(place+'Vertical/Main.tsx',{
    ...nativeDeps,
    '../Views/Search':blank,'../Views/SongList':blank,'../Views/Mylist':blank,'../Views/Leaderboard':blank,'../Views/History':blank,
    '../Views/Setting':setting,
    '@/store/common/state':defaultModule(common),'@/utils/tools':{createStyle:x=>x},
    'react-native-pager-view':defaultModule(Pager),'@/core/common':{setNavActiveId:nav},'@/store/setting/state':defaultModule(state),
  },window).default
  const tabs=load(place+'Vertical/BottomNav.tsx',{
    ...nativeDeps,'@/components/common/InterfaceDensity':{useInterfaceDensity:()=>({fontSize:13,gap:6,tabGap:3})},
    'react-native-vector-icons/MaterialCommunityIcons':blank,
    '@/core/common':{setNavActiveId:nav},'@/store/common/hook':{useNavActiveId:()=>common.navActiveId},
  }).default
  ctx.after(()=>{RN.unmountComponentAtNode(31);RN.unmountComponentAtNode(41)})
  RN.render(jsx.jsx(home,{}),31)
  RN.render(jsx.jsx(tabs,{}),41)
  await tick()
  a(!tree.has('sonar-icon-expander'))
  tree.get('tab-设置').onPress()
  await tick();await tick();await tick()
  const basic=require('../src/lang/zh-cn.json').setting_basic
  const entry=tree.get('sonar-icon-expander')
  a(entry,'portrait Settings did not mount application icon')
  a.equal(tree.get(basic).sectionEntries[0].props.children.type,Picker,'picker is hidden under unrelated controls')
  a(tree.has('source')&&tree.has('about')&&!tree.has('unexpected-landscape'))
  const search = tree.get('sonar-settings-filter')
  a(search, 'settings must expose a real editable filter')
  search.onChangeText('FLAC'); await tick()
  a(tree.get('setting-scope-quality')?.style.display !== 'none')
  a.equal(tree.get('setting-scope-theme')?.style.display,'none')
  a.equal(tree.get('setting-scope-theme')?.importantForAccessibility,'no-hide-descendants')
  search.onChangeText('unmatched-xyz'); await tick()
  a(tree.has('sonar-settings-no-match'))
  tree.get('sonar-settings-clear').onPress(); await tick()
  a.equal(tree.get('sonar-settings-filter').value,'')
  a.equal(tree.get('setting-scope-theme')?.style.display,'flex')
  a.equal(entry.accessibilityState.expanded,false)
  entry.onPress();await tick()
  a(tree.get('sonar-icon-color-original').accessibilityState.checked)
  a.equal(tree.get('sonar-icon-restore').disabled,true)
})


test('desktop action verifies an actual pin, never treats a launcher request as added, and updates one existing pin',async(ctx)=>{
  ctx.after(()=>{RN.unmountComponentAtNode(51);shortcutTimers.clear()})
  nativeShortcutCalls.length=0; nextShortcutResult='requested'; nextShortcutState='available'
  RN.render(jsx.jsx(Picker,{}),51);await tick();await tick()
  const at=id=>tree.get('sonar-icon-'+id)
  a(at('desktop-preview'),'missing distinct desktop shortcut preview')
  const button=at('desktop-shortcut')
  a.equal(button.accessibilityRole,'button')
  a.equal(at('desktop-action-label').displayText,require('../src/lang/zh-cn.json').sonar_shortcut_add)
  a.equal(nativeShortcutCalls.length,0)
  const flat=x=>Object.assign({},...(Array.isArray(x)?x.flat(Infinity):[x]).filter(Boolean))
  a(flat(button.style).minHeight>=48)
  button.onPress();button.onPress()
  await tick();await tick()
  a.deepEqual(nativeShortcutCalls,['05'])
  a(at('desktop-shortcut').accessibilityState.busy)
  a.equal(at('desktop-status').displayText,require('../src/lang/zh-cn.json').sonar_shortcut_requested)
  shortcutAppEvents.emit('focus');await tick();await tick()
  a.notEqual(at('desktop-action-label').displayText,require('../src/lang/zh-cn.json').sonar_shortcut_update)
  nextShortcutState='pinned'
  shortcutAppEvents.emit('change','active');await tick();await tick()
  a.equal(at('desktop-action-label').displayText,require('../src/lang/zh-cn.json').sonar_shortcut_update)
  a.equal(at('desktop-status').displayText,require('../src/lang/zh-cn.json').sonar_shortcut_added)
  a.equal(shortcutTimers.size,0)
  at('expander').onPress();await tick();at('color-B').onPress();await tick()
  a.deepEqual(nativeShortcutCalls,['05'],'changing in-app icon alone must not edit the desktop')
  nextShortcutResult='updated'
  at('desktop-shortcut').onPress();await tick();await tick()
  a.deepEqual(nativeShortcutCalls,['05','05-B'])
  a.equal(at('desktop-status').displayText,require('../src/lang/zh-cn.json').sonar_shortcut_updated)
  at('restore').onPress();await tick()
})
test('an accepted request with no final pin becomes not-added and can retry without new pending prompts',async(ctx)=>{
  ctx.after(()=>{RN.unmountComponentAtNode(51);shortcutTimers.clear()})
  nativeShortcutCalls.length=0;nextShortcutState='available';nextShortcutResult='requested'
  RN.render(jsx.jsx(Picker,{}),51);await tick();await tick()
  const at=id=>tree.get('sonar-icon-'+id)
  at('desktop-shortcut').onPress();await tick();await tick()
  a(at('desktop-shortcut').disabled)
  for(const [id,cb] of [...shortcutTimers]){shortcutTimers.delete(id);cb()}
  await tick();await tick()
  a.equal(at('desktop-status').displayText,require('../src/lang/zh-cn.json').sonar_shortcut_not_added)
  a.equal(at('desktop-shortcut').disabled,false)
  a.equal(at('desktop-action-label').displayText,require('../src/lang/zh-cn.json').sonar_shortcut_add)
  nextShortcutResult='not_added'
  at('desktop-shortcut').onPress();await tick();await tick()
  a.deepEqual(nativeShortcutCalls,['05','05'])
  a.equal(at('desktop-status').displayText,require('../src/lang/zh-cn.json').sonar_shortcut_not_added)
})
test('an unsupported launcher leaves native creation untouched, with truthful desktop-drag fallback',async(ctx)=>{
  ctx.after(()=>{RN.unmountComponentAtNode(51);shortcutTimers.clear()})
  nativeShortcutCalls.length=0;nextShortcutState='unsupported'
  RN.render(jsx.jsx(Picker,{}),51);await tick();await tick()
  a(tree.get('sonar-icon-desktop-shortcut').disabled)
  a.equal(tree.get('sonar-icon-desktop-status').displayText,require('../src/lang/zh-cn.json').sonar_shortcut_unsupported)
  a.match(tree.get('sonar-icon-desktop-fallback').displayText,/原图标/)
  a.deepEqual(nativeShortcutCalls,[])
  nextShortcutState='available'
})

test('main desktop action meets contrast in both real production themes',async(ctx)=>{
 const prods=load('src/theme/themes/themes.ts',{}).default
 const rgb=s=>s.match(/\d+/g).slice(0,3).map(i=>+i/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
 const L=s=>rgb(s).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0)
 const ratio=(a,b)=>{const [x,y]=[a,b].map(L).sort((c,d)=>c-d);return (y+.05)/(x+.05)}
 const saved={...palettes}
 ctx.after(()=>{Object.assign(palettes,saved);mode='light';RN.unmountComponentAtNode(51)})
 nextShortcutState='available'
 for (const item of prods.filter(x=>['grey','black'].includes(x.id))){
  mode=item.id==='black'?'dark':'light'
  const p=item.config.themeColors
  palettes[mode]={...palettes[mode],'c-primary-font':p['c-primary'],'c-primary-dark-100':p['c-primary-dark-100'],'c-content-background':p['c-primary-light-1000']}
  RN.render(jsx.jsx(Picker,{}),51);await tick();await tick()
  const action=tree.get('sonar-icon-desktop-shortcut')
  const styles=Object.assign({},...action.style)
  a(ratio(styles.backgroundColor,p['c-primary-light-1000'])>=4.5,item.id+' desktop button must have at least 4.5:1 contrast')
  RN.unmountComponentAtNode(51);await tick()
 }
})
