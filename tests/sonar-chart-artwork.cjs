const test = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load-source.cjs')
const { app, id } = require('./wy-fixtures.cjs')
const wd='src/utils/musicSdk/'
const util={formatPlayTime:String,decodeName:String,sizeFormate:String}
const cover=()=>load(wd+'coverArtwork.js',{})
const messages=()=>load('src/utils/message.ts',{})
const chart=()=>load(wd+'wy/chartResponse.js',{'../../message':messages()})
const kw=(reply)=>load(wd+'kw/leaderboard.js',{
 '../../request':{httpFetch:()=>({promise:Promise.resolve(reply)})},'../../index':util,
 './util':{formatSinger:String,wbdCrypto:{buildParam:()=>'',decodeData:()=>{throw Error('invalid sample ciphertext')}}},
 '../coverArtwork':cover(),'../wy/chartResponse':chart(),
}).default
const legacy=(item)=>({ id:1,songname:'fixture',remark:'album',album_id:7,audio_id:1,authors:[{author_name:'artist'}],duration:18,filesize:0,'320filesize':0,sqfilesize:0,filesize_high:0,hash:'123test',...item})
const kg=()=>load(wd+'kg/leaderboard.js',{
 '../../request':{},'../../index':util,'../utils':{formatSingerName:()=>''},'../coverArtwork':cover(),
}).default
test('小蜗 accepts a permitted JSON response with optional sound quality and correct preserves ordering',async()=>{
 const result=await kw({statusCode:200,body:{code:200,data:{total:'2',musiclist:[{id:2,name:'A',artist:'B',album:'C',duration:'12'},{id:1,name:'B',artist:'A',duration:null,n_minfo:null}]}}}).getList('93',1)
 assert.deepEqual(result.list.map(x=>x.songmid),[2,1]);assert.deepEqual(result.list[1].types,[])
})
test('小蜗 says source busy or denied without retrying malformed ciphertext or mislabeling it empty',async()=>{
 await assert.rejects(kw({statusCode:500,body:'unavailable'}).getList('93',1),{code:'chart_busy'})
 await assert.rejects(kw({statusCode:403,body:'access control'}).getList('93',1),{code:'chart_access'})
})
test('小枸 consumes the album size template exactly once and ignores an unsafe cover',()=>{
 const provider=kg()
 const rows=provider.filterData([legacy({album_sizable_cover:'http://imge.kugou.com/stdmusic/{size}/a.jpg'}),legacy({album_sizable_cover:'https://imge.kugou.com.evil.invalid/{size}/a.jpg'})])
 assert.equal(rows[0].img,'https://imge.kugou.com/stdmusic/160/a.jpg')
 assert.equal(rows[1].img,null)
})
const publicHtml=(chartId,idOfPermission=1)=>{
 const tracks=[{id:1,name:'许可曲目',duration:120000,artists:[{name:'歌手'}],album:{ id:2,name:'专辑',picUrl:'https://p1.music.126.net/a.jpg'},privilege:{id:idOfPermission,st:0,maxbr:320000,pl:128000}},
 {id:2,name:'不可播放项',duration:100000,album:{id:3},privilege:{id:2,st:-200,maxbr:999000,pl:0}}]
 return '<link rel="canonical" href="https://music.163.com/discover/toplist?id='+chartId+'"><textarea id="song-list-pre-data">'+JSON.stringify(tracks)+'</textarea>'
}
test('小芸 format failure renders the verified same public chart; missing permissions only display metadata',async()=>{
 const q=app(({form})=>form?{statusCode:200,body:'<html>changed api</html>'}:{statusCode:200,body:publicHtml(id)})
 await q.select();assert.deepEqual(q.rendered.at(-1).ids,[1,2]);assert.equal(q.calls.length,2)
 const rows=q.state.listDetailInfo.list;assert.equal(rows[0].img,'https://p1.music.126.net/a.jpg');assert.equal(rows[0].types.length,1)
 assert.deepEqual(rows[1].types,[]);assert.equal(rows[1].chartOnly,true)
})
test('小芸 never falls back on access denied or accepts a sibling chart',async()=>{
 const denied=app(()=>({statusCode:403,body:{}}));await denied.select();assert.equal(denied.calls.length,1)
 const wrong=app(({form})=>form?{statusCode:200,body:'<html></html>'}:{statusCode:200,body:publicHtml('3779629')})
 await wrong.select();assert.equal(wrong.statuses.at(-1).feedback.key,'chart_format')
})
