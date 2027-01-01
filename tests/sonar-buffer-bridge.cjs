const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const meta=require('../package.json')
const lock=require('../package-lock.json')
const metro=require('../metro.config.js')
const alias=metro.resolver.extraNodeModules.buffer
const core=require('node:buffer').Buffer
test('Metro Buffer is standalone and does not import an unavailable QuickBase64 TurboModule',()=>{
 assert.equal(meta.dependencies.buffer,'5.7.1')
 assert.equal(lock.packages['node_modules/buffer'].version,'5.7.1')
 assert.equal(alias,require.resolve('buffer/'))
 assert.equal(Object.keys(lock.packages).filter(k=>k.includes('react-native-quick-base64')).length,1)
 assert.match(require('node:path').normalize(alias),/node_modules[\\/]buffer[\\/]index\.js$/)
})
test('same Buffer polyfill encodes/decodes all bytes, a sliced Uint8Array, UTF-8 and Latin1 without native methods',()=>{
 const oldEncode=global.base64FromArrayBuffer, oldDecode=global.base64ToArrayBuffer
 try{
  global.base64FromArrayBuffer=undefined
  global.base64ToArrayBuffer=undefined
  const poly=require(alias).Buffer
  assert.equal(poly.from('f').toString('base64'),'Zg==')
  assert.equal(poly.from('fo').toString('base64'),'Zm8=')
  assert.equal(poly.from('foo').toString('base64'),'Zm9v')
  const bytes=Uint8Array.from({length:2048},(_,i)=>i%256)
  for(const pair of [[0,1],[1,129],[63,200],[0,2048]]){
   const payload=bytes.subarray(...pair)
   assert.equal(poly.from(payload).toString('base64'),core.from(payload).toString('base64'))
   assert.deepEqual([...poly.from(core.from(payload).toString('base64'),'base64')],[...payload])
  }
  const unicode='音枢-飙升榜🚲'
  assert.equal(poly.from(unicode).toString('base64'),core.from(unicode).toString('base64'))
  const binary=String.fromCharCode(...Uint8Array.from({length:256},(_,i)=>i))
  assert.equal(poly.from(binary,'latin1').toString('base64'),core.from(binary,'latin1').toString('base64'))
  assert.equal(poly.isBuffer(poly.concat([poly.alloc(3),poly.from('test')])),true)
 } finally {global.base64FromArrayBuffer=oldEncode;global.base64ToArrayBuffer=oldDecode}
})
test('NetEase request envelope Base64 does not rely on a QuickBase64 bridge even for its initial constants',()=>{
 const {load}=require('./load-source.cjs')
 const P=require(alias).Buffer
 const seen=[]
 const x=load('src/utils/musicSdk/wy/utils/crypto.js',{
  '@/utils/nativeModules/crypto':{newRequestKey:()=> 'abcd0123abcd0123',
   aesEncryptSync:(msg)=>{seen.push(msg);return msg},aesDecryptSync:msg=>msg,rsaEncryptSync:msg=>msg,
   AES_MODE:{CBC_128_PKCS7Padding:'fixture'},RSA_PADDING:{NoPadding:'fixture'}},
  '../../utils':{toMD5:x=>x},
 },{Buffer:P})
 const sent=x.weapi({id:19723756})
 assert.deepEqual(Object.keys(sent),['params','encSecKey'])
 assert.equal(P.from(seen[0],'base64').toString('utf8'),'{"id":19723756}')
 assert.equal(typeof sent.encSecKey,'string')
})
