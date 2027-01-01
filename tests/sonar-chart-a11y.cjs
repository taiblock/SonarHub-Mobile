const assert=require('node:assert/strict')
const test=require('node:test')
const fs=require('node:fs')
const vm=require('node:vm')
const ts=require('typescript')
const {load,defaultModule}=require('./load-source.cjs')
const themes=load('src/theme/themes/themes.ts',{}).default
const buildTheme=load('src/theme/themes/index.ts',{
 '@/utils/data':{},'@/theme/themes/themes':defaultModule(themes),'@/store/setting/state':defaultModule({}),
 '@/store/theme/state':defaultModule({}),'@/utils':{},'@/utils/fs':{},
}).buildActiveThemeColors
const theme=(id)=>buildTheme(structuredClone(themes.find(x=>x.id===id)))
const toolsText=fs.readFileSync('src/utils/tools.ts','utf8')
const footerText=fs.readFileSync('src/components/OnlineList/List.tsx','utf8')
const Badge=Symbol('badge'), Text=Symbol('text'), Icon=Symbol('icon')
const ListPic=Symbol('list picture')
const StyleSheet={create:x=>x,flatten:x=>Array.isArray(x)?Object.assign({},...x.map(StyleSheet.flatten)):x??{}}
const View=Symbol('view'), TouchableOpacity=Symbol('button')
const jsx=(type,props)=>({type,props})
const stub=Symbol('child')
function evaluate(source,extra) {
 const props=Object.keys(extra)
 const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText
 const mod={exports:{}}
 vm.compileFunction(js,['require','module','exports',...props])(
   id=>id==='react/jsx-runtime'?{jsx,jsxs:jsx}:(()=>{throw Error(id)})(),
   mod,mod.exports,...Object.values(extra))
 return mod.exports
}
function pixel(width,height,density,fontScale,appFont) {
 return load('src/utils/pixelRatio.ts',{
   'react-native':{PixelRatio:{get:()=>density,getFontScale:()=>fontScale,getPixelSizeForLayoutSize:x=>Math.round(x*density)}},
   './windowSizeTools':{windowSizeTools:{getSize:()=>({width,height})}},
 },{global:{lx:{fontSize:appFont}}})
}
function createMocks(th,p) {
 const start=toolsText.indexOf('export const trasformeStyle')
 const end=toolsText.indexOf('export const isHorizontalMode',start)
 const {createStyle}=evaluate(toolsText.slice(start,end),{StyleSheet,trasformeProps:[],...p})
 return {
  react:{memo:x=>x,useRef:()=>({current:null})},'react/jsx-runtime':{jsx,jsxs:jsx},
  'react-native':{View,TouchableOpacity,StyleSheet},'@/utils/tools':{createStyle},
  '@/store/theme/hook':{useTheme:()=>th},'@/lang':{useI18n:()=>key=>key},
  '@/components/common/Text':defaultModule(Text),'@/components/common/Icon':{Icon},
  './Icon':{Icon},'@/components/common/Image':defaultModule(ListPic),
  '@/components/common/Badge':defaultModule(Badge),'@/utils/pixelRatio':p,
  '@/config/constant':{LIST_ITEM_HEIGHT:54},'@/utils/hooks':{useKeyboard:()=>({keyboardShown:false})},
  '@/store/setting/hook':{useSettingValue:()=>false},'./components/Pic':defaultModule(stub),
  './components/Title':defaultModule(stub),'./components/ControlBtn':defaultModule(stub),
 }
}
const token=(s)=>s.startsWith('#')?s.substring(1).match(/../g).map(v=>parseInt(v,16)):s.match(/[0-9.]+/g).map(Number)
const mix=(fore,back)=>back.map((v,i)=>v*(1-(fore[3]??1))+fore[i]*(fore[3]??1))
const l=a=>a.slice(0,3).map(v=>(v/=255)<=0.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((x,y,i)=>x+y*[.2126,.7152,.0722][i],0)
const contrast=(k,b)=>{const a=l(mix(token(k),b)),x=l(b);return (Math.max(a,x)+.05)/(Math.min(a,x)+.05)}
const minText=(k,b,message)=>assert.ok(contrast(k,b)>=4.5,message+': '+contrast(k,b).toFixed(2))
const cases=[[320,640,2],[360,780,3],[412,900,2.625],[600,1000,2]]
for(const id of ['grey','black']) {
 const t=theme(id), back=token(t['c-content-background'])
 test(id+' mini buttons reserve exactly 48×48 physical dp without dividing the title below its minimum',()=>{
  let minimum=Infinity, max=0
  for(const [w,h,screenDpi] of cases) for(const app of [.8,1,1.3]) for(const android of [1,1.3,2]) {
   const css=createMocks(t,pixel(w,h,screenDpi,android,app))
   const Button=load('src/components/common/CompactTransportButton.tsx',css).default
   const Bar=load('src/components/player/PlayerBar/index.tsx',css).default
   const Pic=load('src/components/player/PlayerBar/components/Pic.tsx',{
    ...css,react:{useCallback:x=>x},'@/navigation':{navigations:{}},'@/store/player/hook':{usePlayerMusicInfo:()=>({id:'x'})},
    '@/store/common/state':defaultModule({}), '@/store/player/state':defaultModule({}),
    '@/config/constant':{NAV_SHEAR_NATIVE_IDS:{}},'@/core/player/playInfo':{},
   }).default
   const barStyle=StyleSheet.flatten(Bar({isHome:true}).props.style)
   const gutter=barStyle.paddingHorizontal??0
   const siblings=Bar({isHome:true}).props.children
   const center=StyleSheet.flatten(siblings[1].props.style)
   const cover=StyleSheet.flatten(Pic({isHome:true}).props.style)
   const buttons=['mode','toggle','queue'].map((type,i)=>{
     const element=Button({testID:type,label:type,icon:type,primary:i===1,onPress:()=>{}})
     const style=StyleSheet.flatten(element.props.style)
     assert.equal(style.width,48,[id,w,app,android,type,'width'].join(' '))
     assert.equal(style.height,48,[id,w,app,android,type,'height'].join(' '))
     assert.equal(style.flexShrink,0)
     assert.equal(element.props.children.props.rawSize,i===1?23:21)
     return style.width
   })
   const available=w-2*gutter-cover.width-(center.paddingLeft??0)-(center.paddingRight??0)-buttons.reduce((a,b)=>a+b,0)
   minimum=Math.min(minimum,available);max=Math.max(max,available)
   assert.ok(available>=80, 'title gets '+available+' dp at '+w+' font '+app)
  }
  assert.ok(minimum>80)
  assert.ok(max>=300)
  console.log(id+' mini 36 combinations, title content available '+minimum+'…'+max+' dp (component width model)')
 })
 test(id+' long song name stays one line and keeps the full accessibility name',()=>{
  const long='这是一首特别特别长的歌名跨好几个屏幕测试'.repeat(6)
  const a=createMocks(t,pixel(320,640,2,2,1.3))
  const Title=load('src/components/player/PlayerBar/components/Title.tsx',{
   ...a,'@/navigation':{navigations:{}},
   '@/store/player/hook':{usePlayerMusicInfo:()=>({id:'x',name:long,singer:'歌手'})},
   '@/store/common/state':defaultModule({}),'@/store/player/state':defaultModule({}),
  }).default
  const props=Title({isHome:true}).props
  assert.equal(props.accessibilityLabel,long+' · 歌手')
  assert.equal(props.children.props.numberOfLines,1)
  assert.equal(props.children.props.ellipsizeMode,'tail')
  minText(props.children.props.color,back,id+' title')
  minText(props.children.props.children[1].props.color,back,id+' secondary artist on mini')
 })
 test(id+' chart retry is readable, wraps, reserves a 48dp target and is callable',()=>{
  const a=createMocks(t,pixel(320,640,2,2,.8))
  const from=footerText.indexOf('type FooterLabel')
  const to=footerText.indexOf('export default List',from)
  const {Footer}=evaluate(footerText.slice(from,to)+'\nexport {Footer}',{
   View,Text,StyleSheet,TouchableOpacity,useTheme:()=>t,useI18n:()=>k=>k,createStyle:a['@/utils/tools'].createStyle,
  })
  let presses=0
  for(const key of ['chart_busy','chart_access','chart_format','chart_empty_retry']){
   const btn=Footer({label:key,onLoadMore:()=>{presses++}}).props.children.props
   assert.equal(btn.accessibilityRole,'button')
   assert.equal(btn.numberOfLines,undefined)
   const ss=StyleSheet.flatten(btn.style)
   assert.ok(ss.minHeight>=48)
   assert.equal(btn.children,key)
   minText(btn.color,back,id+' '+key)
   btn.onPress()
  }
  assert.equal(presses,4)
  const normal=Footer({label:'list_end',onLoadMore:()=>{throw Error('End is not retry')}}).props.children.props
  assert.equal(normal.onPress,undefined)
  minText(normal.color,back,id+' plain status')
 })
 test(id+' chart/recommendation song row metadata stays readable even selected and keeps single-line title',()=>{
  const a=createMocks(t,pixel(320,640,2,1,1.3))
  const Row=load('src/components/OnlineList/ListItem.tsx',a).default
  const long='歌曲名称很长不会把右侧时长挤出边界'.repeat(4)
  const item={name:long,singer:'测试歌手',source:'wy',interval:'12:34',meta:{chartOnly:true,_qualitys:{}}}
  const get=selectedList=>Row({item,index:120,selectedList,isShowInterval:true,rowInfo:{rowWidth:320}}).props
  for(const selected of [false,true]) {
   const node=get(selected?[item]:[])
   const b=mix(token(node.style.backgroundColor),back)
   const [idx,pic,detail,duration]=node.children[0].props.children
   assert.equal(pic.props.songPlaceholder,true)
   assert.equal(detail.props.children[0].props.numberOfLines,1)
   assert.equal(detail.props.children[0].props.children,long)
   const [label,,artist]=detail.props.children[1].props.children
   const scope=id+(selected?' selected':' default')
   minText(idx.props.color,b,scope+' row index')
   minText(duration.props.color,b,scope+' row duration')
   minText(artist.props.color,b,scope+' row artist')
   minText(label.props.color??t['c-badge-tertiary'],b,scope+' browse-only badge')
  }
 })
}
