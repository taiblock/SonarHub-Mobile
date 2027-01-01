const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule, pending, tick } = require('./load-source.cjs')
const path = require('node:path'), fs = require('node:fs'), os = require('node:os')
const file = 'src/core/history.ts', key = '@sonar_history_v1'
const entry = (id, at=1) => ({ id, at, name: '合成-'+id, singer:'QA' })
function open(storage) {
  const hooks = {}
  const player = { isPlay:true, playRate:1, playMusicInfo:{musicInfo:{...entry('new'), meta:{}}} }
  let now = 1700000000000
  const store = load(file, {
    '@react-native-async-storage/async-storage':defaultModule(storage),
    '@/store/player/state':defaultModule(player),
  },{global:{state_event:{on:(k,cb)=>{hooks[k]=cb}}},Date:class extends Date {static now(){return now}}})
  return { ...store, add(){hooks.playMusicInfoChanged();hooks.playProgressChanged({nowPlayTime:0});now+=6000;hooks.playProgressChanged({nowPlayTime:6})} }
}
const ids = s => s.getHistory().map(x=>x.id)
test('bulk removal drops all selected repetitions, retains unrelated storage and survives re-opening real temporary storage',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sonar-synthetic-history-')), filename=path.join(dir,'history.json')
  t.after(()=>{fs.unlinkSync(filename);fs.rmdirSync(dir)})
  const favorite={keep:'unmodified'};fs.writeFileSync(filename,JSON.stringify([entry('a'),entry('b',2),entry('b',3),entry('c',4),entry('d',5)]))
  let writes=0
  const adapter={getItem:async k=>{assert.equal(k,key);return fs.promises.readFile(filename,'utf8')},setItem:async(k,v)=>{assert.equal(k,key);writes++;await fs.promises.writeFile(filename,v)}}
  const s=open(adapter);await s.initHistory()
  assert.equal(typeof s.removeHistoryTracks,'function','per-track mutation is missing')
  await s.removeHistoryTracks(['b','c','b'])
  assert.deepEqual(ids(s),['a','d']);assert.equal(writes,1)
  await s.removeHistoryTracks([]);await s.removeHistoryTracks(['missing']);assert.equal(writes,1)
  const reopened=open(adapter);await reopened.initHistory();assert.deepEqual(ids(reopened),['a','d'])
  assert.deepEqual(favorite,{keep:'unmodified'})
  await reopened.clearHistory();assert.deepEqual(JSON.parse(await fs.promises.readFile(filename)),[])
})
test('pending initial read cannot resurrect deleted entries and repeated init shares hydration',async()=>{
  const wait=pending();let reads=0, data=null
  const s=open({getItem:async()=>{reads++;return wait.promise},setItem:async(k,v)=>{data=v}})
  const first=s.initHistory(),second=s.initHistory()
  const removing=s.removeHistoryTracks(['old'])
  wait.resolve(JSON.stringify([entry('old'),entry('keep')]))
  await Promise.all([first,second,removing])
  assert.equal(reads,1);assert.deepEqual(ids(s),['keep']);assert.deepEqual(JSON.parse(data).map(x=>x.id),['keep'])
})
test('failed deletion does not erase records or block later writes; playback added during a failed delete is preserved',async()=>{
  const gate=pending();let writes=0,data=JSON.stringify([entry('a'),entry('b')])
  const s=open({getItem:async()=>data,setItem:async(k,v)=>{if(++writes===1)await gate.promise;data=v}})
  await s.initHistory()
  const failed=s.removeHistoryTracks(['a']);await tick();s.add()
  gate.reject(Error('no space'));await assert.rejects(failed,/no space/);await tick()
  assert.deepEqual(ids(s),['a','b','new']);assert.deepEqual(JSON.parse(data).map(x=>x.id),['a','b','new'])
  await s.removeHistoryTracks(['a']);assert.deepEqual(ids(s),['b','new'])
})
test('read failure does not overwrite unread history; retry and remove safely',async()=>{
  let fail=true,writes=0,data=JSON.stringify([entry('a'),entry('b')])
  const s=open({getItem:async()=>{if(fail)throw Error('unreadable');return data},setItem:async(k,v)=>{writes++;data=v}})
  await s.initHistory(); await assert.rejects(s.clearHistory(),/unreadable/);assert.equal(writes,0)
  fail=false;await s.initHistory();await s.removeHistoryTracks(['a'])
  assert.deepEqual(JSON.parse(data).map(x=>x.id),['b'])
})
