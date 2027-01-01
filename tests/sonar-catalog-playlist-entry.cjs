const test = require('node:test')
const a = require('node:assert/strict')
const fs = require('node:fs')
const {load} = require('./load-source.cjs')
const prefix='src/screens/Home/Views/'
const cat=()=>load(prefix+'Setting/settings/Basic/UserApiEditModal/sourceCatalog.ts',{'react-native':{NativeModules:{}}})
const parse=()=>load(prefix+'SongList/HeaderBar/OpenList/sharedPlaylist.ts',{}).parseSharedPlaylist
test('directory authorization may store a blank-default, normalized user-selected repository without auto-request',()=>{
 const {githubCatalogRequest, savedGithubCatalog}=cat()
 const fixture='fictional-fixture/scanned-directory'
 const form=savedGithubCatalog({repository:fixture,branch:'',directory:'collection'})
 a.deepEqual(form,{repository:'https://github.com/'+fixture,branch:'main',directory:'collection'})
 a.equal(githubCatalogRequest(form.repository,form.branch,form.directory).root,fixture)
 for(const repository of ['','http://github.com/'+fixture,'https://github.com/'+fixture+'?token=x','https://github.com.bad.invalid/'+fixture,'https://github.com/'+fixture+'/tree/main']){
  a.equal(savedGithubCatalog({repository,branch:'main',directory:''}),null)
 }
 a.equal(savedGithubCatalog({repository:fixture,branch:'../../main',directory:''}),null)
})
test('opens allowlisted public playlist links by their actual provider and accepts an ID for the selected supported provider',()=>{
 const p=parse()
 a.deepEqual(p('朋友分享的歌单：https://music.163.com/#/playlist?id=12345','kw'),{source:'wy',id:'12345'})
 a.deepEqual(p('https://www.kuwo.cn/playlist_detail/12345','wy'),{source:'kw',id:'12345'})
 a.deepEqual(p('https://y.qq.com/n/ryqq/playlist/12345','wy'),{source:'tx',id:'12345'})
 a.deepEqual(p('12345','tx'),{source:'tx',id:'12345'})
})
test('ambiguous, non-playlist, credential links and unsupported providers do not navigate',()=>{
 const p=parse()
 for(const text of ['https://localhost/playlist?id=12345','https://music.163.com.example.invalid/playlist?id=12345','https://music.163.com/playlist?id=1&id=2','https://music.163.com/song?id=12','https://alice@music.163.com/playlist?id=12','https://music.163.com/playlist?id=12&token=hidden','https://music.163.com/playlist?id=1 https://y.qq.com/n/ryqq/playlist/2','https://music.163.com/playlist?id=-12345','file:///test']){
  a.equal(p(text,'wy'),null)
 }
 a.equal(p('12345','kg'),null)
})
test('actual playlist landing and sound settings expose their previously buried entries persistently',()=>{
 const song=fs.readFileSync(prefix+'SongList/Content.tsx','utf8')
 const api=fs.readFileSync(prefix+'Setting/settings/Basic/UserApiEditModal/ImportBtn.tsx','utf8')
 const body=fs.readFileSync(prefix+'Setting/settings/Basic/UserApiEditModal/ScriptImportOnline.tsx','utf8')
 a.match(song,/<OpenList[\s>]/)
 a.match(api,/show\('repo'\)/)
 a.match(body,/source-repo-summary/)
 a.match(body,/等待|待检/)
})
