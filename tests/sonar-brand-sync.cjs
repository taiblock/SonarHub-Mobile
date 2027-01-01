
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync: read} = require('node:fs')
const {createHash} = require('node:crypto')
const {load,defaultModule} = require('./load-source.cjs')
const originalTerms=read('android/app/src/main/assets/notices/UPSTREAM-TERMS.txt','utf8')
const langs=['zh-cn','zh-tw','en-us'].map(id=>require('../src/lang/'+id+'.json'))
const noLegacy=/LX\s*Music|洛雪|落雪/i
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : !node?.props ? [] : [node, ...nodes(node.props.children)]
const text = node => Array.isArray(node) ? node.map(text).join(' ') : node?.props ? text(node.props.children) : typeof node === 'string' ? node : ''
const label = (tree, name) => {
  const n=nodes(tree).find(n => n.type==='Button' && (n.props.accessibilityLabel === name || text(n)===name))
  assert(n, 'missing button: '+name+' in '+text(tree).slice(0,400))
  return n.props
}
function mount(lang, already=false) {
  const timers=new Map(), states=[], refs=[], effects=[], writes=[], closes=[], dialogs=[], requests=[]
  let tick=0, cur=0, ref=0, fx=0, timerId=0, exits=0, deeplinks=0
  const setting={'common.isAgreePact':already}
  const tr=(key,args={})=>lang[key]?.replace(/\{(\w+)\}/g,(_,k)=>String(args[k]??'')) ?? key
  const jsx=(type,props)=>typeof type==='function' ? type(props) : ({type,props})
  const react={
    memo:f=>f, useMemo:f=>f(),
    useState(initial){const i=cur++;if (!(i in states)) states[i]=initial;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v}]},
    useRef(initial){const i=ref++;return refs[i]??(refs[i]={current:initial})},
    useEffect(run,deps){const i=fx++;const old=effects[i];if(!old || deps.some((value,n)=>value!==old.deps[n])){
      old?.cleanup?.();effects[i]={deps,cleanup:run()}
    }},
  }
  const extra={
    setTimeout(fn,ms){const id=++timerId;timers.set(id,{at:tick+ms,fn});return id},
    clearTimeout(id){timers.delete(id)},
  }
  const deps={
    react,'react/jsx-runtime':{jsx,jsxs:jsx,Fragment:'Fragment'},
    'react-native':{View:'View',ScrollView:'ScrollView',Alert:{alert:(...args)=>dialogs.push(args)}},
    'react-native-navigation':{Navigation:{dismissOverlay:async id=>closes.push(id)}},
    '@/components/common/Button':defaultModule('Button'),
    '@/components/common/Text':defaultModule('Text'),
    '@/utils/tools':{createStyle:s=>s,openUrl:async url=>requests.push(url)},
    '@/store/setting/hook':{useSettingValue:k=>setting[k]},
    '@/store/theme/hook':{useTheme:()=>({})},
    './ModalContent':defaultModule('ModalContent'),
    '@/utils/nativeModules/utils':{exitApp:()=>{exits++}},
    '@/core/common':{updateSetting:x=>{writes.push(x);Object.assign(setting,x)}},
    '@/core/init/deeplink':{initDeeplink:async()=>{deeplinks++}},
    '@/store/setting/state':defaultModule({setting}),
    '@/lang':{useI18n:()=>tr},
    './pactUpstream':{UPSTREAM_TERMS:originalTerms},
  }
  const App=load('src/navigation/components/PactModal.tsx',deps,extra).default
  const render=()=>{cur=ref=fx=0;return App({componentId:'testOverlay'})}
  const advance=ms=>{
    const end=tick+ms
    for (;;) {
      const next=[...timers.entries()].sort((a,b)=>a[1].at-b[1].at)[0]
      if (!next || next[1].at>end) break
      timers.delete(next[0]); tick=next[1].at; next[1].fn(); render()
    }
    tick=end
  }
  return {render,advance,setting,writes,closes,dialogs,requests,exits:()=>exits,deeplinks:()=>deeplinks,tr}
}
test('onboarding begins on Sonar Hub, keeps named upstream terms offline and gates acceptance for all 20 seconds', () => {
  for (const lang of langs) {
    const m=mount(lang)
    let page=m.render()
    assert.doesNotMatch(text(page),noLegacy)
    assert.match(text(page),/音枢|音樞|Sonar Hub/)
    assert.match(text(page),/Apache License 2\.0/)
    const acceptLabel=time=>m.tr('sonar_pact_wait',{time})
    assert.equal(label(page,acceptLabel(20)).disabled,true)
    m.advance(2000)
    page=m.render()
    assert.equal(label(page,acceptLabel(18)).disabled,true)
    label(page,acceptLabel(18)).onPress()
    assert.deepEqual(m.writes,[])
    label(page,m.tr('sonar_pact_upstream_open')).onPress()
    assert.match(text(m.render()),/LX Music Mobile · 原项目补充协议/)
    assert.match(text(m.render()),/24 小时内/)
    assert.deepEqual(m.requests,[])
    label(m.render(),m.tr('sonar_pact_upstream_back')).onPress()
    assert.doesNotMatch(text(m.render()),noLegacy)
    assert.equal(label(m.render(),acceptLabel(18)).disabled,true)
    m.advance(17_999)
    assert.equal(label(m.render(),acceptLabel(1)).disabled,true)
    m.advance(1)
    const accept=label(m.render(),m.tr('sonar_pact_accept'))
    assert.equal(accept.disabled,false)
    accept.onPress()
    accept.onPress()
    assert.deepEqual(m.writes,[{'common.isAgreePact':true}])
    assert.deepEqual(m.closes,['testOverlay'])
    m.advance(2000)
    assert.equal(m.dialogs.length,1)
    m.dialogs[0][2][0].onPress()
    assert.equal(m.deeplinks(),1)
  }
})
test('accepted upgrades retain their original consent, and refusal exits without silently changing data', () => {
  const m=mount(langs[0],true)
  label(m.render(),m.tr('close')).onPress()
  assert.deepEqual(m.writes,[])
  assert.deepEqual(m.closes,['testOverlay'])
  const initial=mount(langs[0])
  label(initial.render(),initial.tr('sonar_pact_refuse')).onPress()
  assert.equal(initial.exits(),1)
  assert.deepEqual(initial.writes,[])
})
test('the old app name in storage prompts is gone but original terms and attribution remain', () => {
  for (const lang of langs) {
    for(const k of ['storage_permission_tip_disagree_ask_again','storage_permission_tip_request']) {
      assert.doesNotMatch(lang[k],noLegacy)
      assert.match(lang[k],/音枢|音樞|Sonar Hub/)
    }
    assert.match(lang.sonar_origin,/LX Music Mobile 1\.9\.4/)
  }
  assert.match(read('NOTICE','utf8'),/LX Music Mobile 1\.9\.4 by lyswhut/)
  assert.match(originalTerms,/本项目.*LX Music/)
})
test('original SonarHub mark matches exact Android adaptive and in-app renditions', () => {
  for(const [p, hash] of [['src/resources/images/sonar.png','6fdd7879d09d0682d9be2454ed8ac68e766b30852919db1c6357f9097983817b'],['android/app/src/main/res/drawable-nodpi/sonar_launcher_art.png','6a46553c05d9bb162be80f51d88b83bf19168bd78444e1c646ab9b652a176ba1']]) {
    assert.equal(createHash('sha256').update(read(p)).digest('hex'),hash)
  }
  assert.match(read('src/components/common/Image.tsx','utf8'),/source=\{sonarArtwork\}/)
  const status=read('src/plugins/player/utils.ts','utf8')
  assert.match(status,/icon:\s*notificationWave/)
  assert.match(status,/sonar-notification\.png/)
  assert.match(read('android/app/src/main/res/drawable/ic_launcher_foreground.xml','utf8'),/@drawable\/sonar_launcher_art/)
  const source=read('android/app/src/main/res/drawable/ic_launcher_mono.xml','utf8')
  assert.match(source,/@drawable\/sonar_launcher_mono/)
  assert.doesNotMatch(source,/#77E3CB/)
})
