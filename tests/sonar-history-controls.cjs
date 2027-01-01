const test=require('node:test'),assert=require('node:assert/strict')
const {load,defaultModule,tick}=require('./load-source.cjs')
const controls=load('src/components/common/headerControl.ts',{})
const jsx=(type,props)=>({type,props}), scan=t=>Array.isArray(t)?t.flatMap(scan):t?.props?[t,...scan(t.props.children)]:[]
function harness(real){
  const records=Array.from({length:65},(_,i)=>({id:'Q'+i,name:'合成 '+i,singer:'',at:i+1,music:{id:'Q'+i,meta:{}}}))
  let entries=records.slice(),active=[],calls=[],plays=[],alerts=[],idx=0,states=[],listeners=[],effects=[]
  const react={
    useState:(v)=>{const i=idx++;if(!(i in states))states[i]=typeof v==='function'?v():v;return[states[i],x=>{states[i]=typeof x==='function'?x(states[i]):x}]},
    useEffect:(effect,deps)=>{const i=idx++;if(!(i in states)){states[i]=true;effects.push(effect)}},
    useRef:(v)=>{const i=idx++;return states[i]??(states[i]={current:v})},
    useMemo:fn=>fn(),useCallback:fn=>fn,
  }
  const refresh=()=>listeners.forEach(fn=>fn())
  const mod={
    react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{ Alert:{alert:(...a)=>alerts.push(a)},View:'View',ScrollView:'ScrollView',StyleSheet:{create:x=>x,hairlineWidth:1},TouchableOpacity:'Button',useWindowDimensions:()=>({fontScale:1})},
    '@/components/common/InterfaceDensity':{useInterfaceDensity:()=>controls.densityFor('compact')},
    '@/components/common/headerControl':controls,'@/components/common/Text':defaultModule('Text'),'@/components/common/Image':defaultModule('Image'),
    '@/store/theme/hook':{useTheme:()=>({})},
    '@/core/history':{getHistory:()=>entries.slice(),subscribeHistory:cb=>{listeners.push(cb);return()=>{}},getHistoryReadError:()=>null,initHistory:async()=>{},removeHistoryTracks:async ids=>{calls.push(Array.from(ids));entries=entries.filter(e=>!ids.includes(e.id));refresh()},clearHistory:async()=>{calls.push('clear');entries=[];refresh()}},
    '@/core/discoveryPlayback':{playDiscoveryTracks:(...a)=>plays.push(a)}
  }
  if (real) mod['@/core/history']=real
  const component=load('src/screens/Home/Views/History/index.tsx',mod).default
  const render=()=>{idx=0;active=scan(component());effects.splice(0).forEach(f=>f())}
  const el=id=>active.find(n=>n.props.testID===id)
  const press=id=>{const n=el(id);assert.ok(n,'missing '+id);assert.ok(!n.props.disabled,id+' disabled');n.props.onPress();render()}
  const confirm=async ok=>{const a=alerts.pop();assert.ok(a,'destructive confirmation missing');const b=a[2].find(x=>x.style===(ok?'destructive':'cancel'));assert.ok(b);b.onPress?.();await tick();render()}
  render();return{el,press,confirm,calls,plays,getLength:()=>entries.length}
}
test('history management is reachable; select two pages without triggering replay; cancel/confirm and refresh',async()=>{
  const h=harness();h.press('sonar-history-manage');h.press('sonar-history-track-Q64')
  h.press('sonar-history-next');h.press('sonar-history-track-Q34')
  h.press('sonar-history-delete-selected');await h.confirm(false);assert.equal(h.getLength(),65)
  h.press('sonar-history-delete-selected');await h.confirm(true);assert.equal(h.getLength(),63)
  assert.deepEqual(h.calls,[['Q64','Q34']]);assert.equal(h.plays.length,0)
})
test('single-track delete and full clear require explicit confirmation, no playlist play or deletion on Cancel',async()=>{
  const h=harness();h.press('sonar-history-manage');h.press('sonar-history-remove-Q63');await h.confirm(false)
  assert.deepEqual(h.calls,[])
  h.press('sonar-history-remove-Q63');await h.confirm(true);assert.deepEqual(h.calls,[['Q63']])
  h.press('sonar-history-clear');await h.confirm(false);assert.equal(h.getLength(),64)
  h.press('sonar-history-clear');await h.confirm(true);assert.equal(h.getLength(),0);assert.equal(h.plays.length,0)
})

test('real history screen actions update the real history store and survive a fresh module instance, unrelated keys untouched',async()=>{
  const data=new Map([['playlist',JSON.stringify(['Q63'])],['favorites',JSON.stringify(['Q63','Q64'])],
    ['@sonar_history_v1',JSON.stringify(Array.from({length:65},(_,i)=>({id:'Q'+i,name:'合成 '+i,singer:'',at:i+1}))) ]])
  const calls=[]
  const storage={getItem:async k=>data.get(k)??null,setItem:async(k,v)=>{calls.push(k);data.set(k,v)}}
  function reopen(){return load('src/core/history.ts',{'@react-native-async-storage/async-storage':defaultModule(storage),
    '@/store/player/state':defaultModule({})},{global:{state_event:{on(){}}}})}
  const s=reopen();await s.initHistory()
  const h=harness(s);h.press('sonar-history-manage');h.press('sonar-history-remove-Q63');await h.confirm(false)
  assert.deepEqual(calls,[]);h.press('sonar-history-remove-Q63');await h.confirm(true)
  assert.equal(h.el('sonar-history-track-Q63'),undefined)
  const s2=reopen();await s2.initHistory();const h2=harness(s2)
  assert.equal(h2.el('sonar-history-track-Q63'),undefined);assert.ok(h2.el('sonar-history-track-Q64'));assert.deepEqual(calls,['@sonar_history_v1'])
  assert.equal(data.get('favorites'),JSON.stringify(['Q63','Q64']));assert.equal(data.get('playlist'),JSON.stringify(['Q63']))
})
