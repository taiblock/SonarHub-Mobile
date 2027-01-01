const test=require('node:test')
const assert=require('node:assert/strict')
const {load,defaultModule}=require('./load-source.cjs')
const h=(type,props)=>({type,props})
const palettes=[{'c-button-background':'#ddd','c-button-font':'#222'},{'c-button-background':'#222','c-button-font':'#eee'}]
const d=load('src/components/common/headerControl.ts',{}).densityFor
test('settings command preserves accessible name, activation, disabled state and 44dp hit area in three densities and two themes',()=>{
 for (const p of palettes) for (const mode of ['compact','standard','relaxed']) {
  const Button=load('src/screens/Home/Views/Setting/components/Button.tsx',{
   react:{memo:f=>f},'react/jsx-runtime':{jsx:h,jsxs:h},'@/components/common/Button':defaultModule('Button'),
   '@/components/common/Text':defaultModule('Text'),'@/store/theme/hook':{useTheme:()=>p},
   '@/components/common/InterfaceDensity':{useInterfaceDensity:()=>d(mode)},
   '@/utils/tools':{createStyle:x=>x},
  }).default
  let calls=0;const render=disabled=>Button({children:'Choose',accessibilityLabel:'Choose a folder',disabled,onPress:()=>calls++})
  const enabled=render(false).props,disabled=render(true).props
  assert.equal(enabled.accessibilityRole,'button');assert.equal(enabled.accessibilityLabel,'Choose a folder')
  enabled.onPress();assert.equal(calls,1);assert.equal(disabled.accessibilityState.disabled,true);assert.equal(disabled.disabled,true)
  const style=Object.assign({},...[enabled.style].flat(2))
  assert.ok(style.minHeight>=44&&style.minWidth>=44);assert.equal(style.backgroundColor,p['c-button-background'])
 }
})

test('real settings search field shows its accent only on focus; clear empties and restores focus in light and dark',()=>{
 for(const palette of [
  {'c-primary-font':'#27508a','c-border-background':'#acb2bb','c-primary-input-background':'#f2f3f5','c-font':'#171818'},
  {'c-primary-font':'#b4caff','c-border-background':'#515760','c-primary-input-background':'#25282c','c-font':'#f8f8f8'},
 ]){
  let isFocused=false,value='FLAC',refocus=0
  const textRef={current:{focus(){refocus++}}}
  const Screen=load('src/screens/Home/Views/Setting/components/SettingsSearchField.tsx',{
   react:{useRef:()=>textRef,useState:()=>[isFocused,v=>{isFocused=v}]},
   'react/jsx-runtime':{jsx:h,jsxs:h},'react-native':{StyleSheet:{create:s=>s},TextInput:'Input',Pressable:'Button',View:'View'},
   '@/components/common/Icon':{Icon:'Icon'},'@/store/theme/hook':{useTheme:()=>palette},'@/lang':{useI18n:()=>id=>id},
  }).default
  const render=()=>Screen({value,onChange:v=>{value=v}})
  const style=x=>Object.assign({},...[x].flat(2))
  let field=render()
  assert.equal(style(field.props.style).borderColor,palette['c-border-background'])
  field.props.children[1].props.onFocus();field=render()
  assert.equal(style(field.props.style).borderColor,palette['c-primary-font'])
  const clear=field.props.children[2]
  assert.equal(clear.props.accessibilityRole,'button');assert.ok(style(clear.props.style).minWidth>=44)
  clear.props.onPress();assert.equal(value,'');assert.equal(refocus,1);assert.equal(render().props.children[2],false)
 }
})
