const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {load,defaultModule}=require('./load-source.cjs')
const file='src/config/applicationIcon.ts'
const verify=()=>load(file,{})
const shapes=['01','02','05','11','15']
const palettes=['original','A','B','C','E']
test('icon catalog is strictly five approved shapes and palettes; default retains 05',()=>{
 const x=verify()
 assert.deepEqual(Array.from(x.APPLICATION_ICONS,x=>x.id),shapes)
 assert.deepEqual(Array.from(x.APPLICATION_ICON_COLORS,x=>x.id),palettes)
 const seen=new Set()
 for(const s of shapes)for(const c of palettes){
   const key=x.composeApplicationIconId(s,c)
   assert.equal(x.normalizeApplicationIcon(key),key)
   assert.equal(x.getApplicationIcon(key).id,s)
   assert.equal(x.getApplicationIconColor(key).id,c)
   seen.add(key)
 }
 assert.equal(seen.size,25)
 for(const bad of [undefined,null,'__proto__','constructor',[],{},'12','21-A','05B','05-D','05-F','05-b','../05','05-E.png',' 05-C','https://invalid']){
   assert.equal(x.normalizeApplicationIcon(bad),'05')
 }
 assert.equal(x.composeApplicationIconId('__proto__','A'),'05')
 assert.equal(x.composeApplicationIconId('11','D'),'11')
})
test('configuration migration preserves normal settings, defaults missing icon, persists valid values and resets rejected values',()=>{
 const x=verify()
 const defaultSetting=load('src/config/defaultSetting.ts',{'./applicationIcon':x}).default
 const state={setting:{...defaultSetting,'common.apiSource':'fixture-source-unchanged','player.volume':0.35}}
 const writes=[]
 const storage={'getData':async()=>({...state.setting}),removeData:async()=>{},saveData:(k,v)=>writes.push([k,v])}
 const core=load('src/config/setting.ts',{
   '@/config/constant':{storageDataPrefix:{setting:'config'},storageDataPrefixOld:{}},
   '@/config/defaultSetting':defaultModule(defaultSetting),'./applicationIcon':x,
   '@/plugins/storage':storage,'./migrateSetting':{migrateSetting:x=>x,migrateOldSetting:x=>x},
   '@/store/setting/state':defaultModule(state),'./migrate':{},'@/utils/tools':{},
 })
 assert.equal(defaultSetting['common.applicationIcon'],'05')
 const patch={'common.applicationIcon':'02-E'}
 const next=core.updateSetting(patch)
 assert.equal(next.setting['common.applicationIcon'],'02-E')
 assert.deepEqual(Array.from(next.updatedSettingKeys),['common.applicationIcon'])
 const migrated=core.updateSetting({ 'common.apiSource':'fixture-source-unchanged','player.volume':0.35 },true)
 assert.equal(migrated.setting['common.applicationIcon'],'05')
 assert.equal(migrated.setting['common.apiSource'],'fixture-source-unchanged')
 assert.equal(migrated.setting['player.volume'],0.35)
 assert.equal(core.updateSetting({'common.applicationIcon':'05-D'},true).setting['common.applicationIcon'],'05')
 state.setting=next.setting
 return core.initSetting().then(reopen=>{
   assert.equal(reopen.setting['common.applicationIcon'],'02-E')
   assert.equal(writes.length,1);assert.equal(writes[0][1]['player.volume'],0.35)
 })
})
test('each approved key has only local Metro-bundled adaptive-density files',()=>{
 const format=new Set()
 const png=dir=>fs.readdirSync(dir)
 const m=fs.readFileSync('src/config/applicationIconArtwork.ts','utf8')
 for(const s of shapes)for(const c of palettes){
  const stem='icon_'+s+(c==='original'?'':'_'+c.toLowerCase())
  const root='src/resources/images/applicationIcons'
  assert(m.includes('@/resources/images/applicationIcons/'+stem+'.png'))
  for(const [tail,size] of [['',32],['@2x',64],['@3x',96]]){
   const name=stem+tail+'.png'; format.add(name)
   const d=fs.readFileSync(root+'/'+name)
   assert.equal(d.readUInt32BE(16),size);assert.equal(d.readUInt32BE(20),size)
  }
 }
 assert.deepEqual(png('src/resources/images/applicationIcons').sort(),[...format].sort())
})
test('real entry stays beside theme and brand mark reads the same setting',()=>{
 const settings=fs.readFileSync('src/screens/Home/Views/Setting/settings/Basic/index.tsx','utf8')
 const canvas=fs.readFileSync('src/components/common/SonarMark.tsx','utf8')
 assert.match(settings,/<Section title=.*>\s*<ApplicationIconPicker \/>/)
 assert.match(canvas,/useSettingValue\('common\.applicationIcon'\)/)
 assert.match(canvas,/getApplicationIconArtwork/)
})
