const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const src = p => fs.readFileSync('src/' + p, 'utf8')
test('online and local song more menus open a shared authorized download form', () => {
  for (const p of ['components/OnlineList/ListMenu.tsx','screens/Home/Views/Mylist/MusicList/ListMenu.tsx']) {
    const text = src(p)
    assert.match(text, /action:\s*'downloadAuthorized'/)
    assert.match(text, /case 'downloadAuthorized':\s*setDownload/)
    assert.match(text, /<AuthorizedDownloadModal/)
  }
})
test('playlist header exposes download without the old playback dropdown', () => {
  const text = src('screens/SonglistDetail/ActionBar.tsx')
  assert.match(text, /<AuthorizedDownloadModal/)
  assert.match(text, /authorized_download_list_action/)
  assert.doesNotMatch(text, /CollectionPlayControl/)
})

const { load, defaultModule } = require('./load-source.cjs')
const jsx = (type, props) => ({ type, props })
function all(n) {
  if (Array.isArray(n)) return n.flatMap(all)
  return n?.props ? [n, ...all(n.props.children)] : []
}
function hooks() {
  const slots = []
  let i = 0
  const api = { current: null }
  const react = {
    memo: fn => fn, forwardRef: fn => fn,
    useRef: value => { const n = i++; return slots[n] ?? (slots[n] = { current: value }) },
    useState: value => { const n = i++; if (!(n in slots)) slots[n] = value; return [slots[n], next => slots[n] = next] },
    useImperativeHandle: (_ref, f) => { api.current = f() },
  }
  return { react, api, rerender: view => { i = 0; return all(view({})) } }
}
const base = h => ({
  react: h.react,
  'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
  '@/lang': { useI18n: () => key => key },
  '@/components/common/AuthorizedDownloadModal': defaultModule('Download'),
})
test('actual online and local song more dispatch captures only selected display name', () => {
  for (const [path, source] of [['components/OnlineList/ListMenu.tsx','kg'],['screens/Home/Views/Mylist/MusicList/ListMenu.tsx','local']]) {
    const h = hooks()
    const screen = load('src/' + path, {
      ...base(h),
      '@/components/common/Menu': defaultModule('Menu'),
      '@/core/albumQueue': { canPlayAlbum: () => false },
      '@/core/dislikeList': { hasDislike: () => false },
      '@/utils/data': { hasMusicUrlByMusic: async () => false },
      '@/utils/fs': { existsFile: async () => false },
    }, { requestAnimationFrame: () => {} }).default
    h.rerender(screen)
    h.api.current.show({ musicInfo: { source, name: 'fixture song', meta: { filePath: 'private.wav' } }, selectedList: [], index: 0 }, { x:0,y:0 })
    const list = h.rerender(screen).find(n => n.type === 'Menu').props
    list.onPress(list.menus.find(m => m.action === 'downloadAuthorized'))
    assert.deepEqual(h.rerender(screen).find(n => n.type === 'Download').props.context, { name:'fixture song', collection:false })
    h.rerender(screen).find(n => n.type === 'Download').props.onClose()
    assert.equal(h.rerender(screen).find(n => n.type === 'Download').props.context,null)
  }
})
test('actual SonglistDetail download callback uses playlist context and not playback', () => {
  const h = hooks()
  const calls = []
  const screen = load('src/screens/SonglistDetail/ActionBar.tsx', {
    ...base(h),
    'react-native': { View:'View' },
    '@/components/common/Button': defaultModule('Button'),
    '@/components/common/Text': defaultModule('Text'),
    '@/utils/tools': { createStyle: a => a },
    '@/navigation': { pop: () => {} },
    '@/store/theme/hook': { useTheme: () => ({}) },
    '@/store/common/state': defaultModule({ componentIds:{} }),
    '@/store/songlist/state': defaultModule({ listDetailInfo:{} }),
    './listAction': { handleCollect: () => {}, handlePlay: (...x) => calls.push(x) },
    './state': { useListInfo: () => ({ id:'fixture', source:'kg', name:'fixture playlist' }) },
  }).default
  h.rerender(screen).find(n => n.type === 'Button' && n.props.children.props.children === 'authorized_download_list_action').props.onPress()
  assert.deepEqual(h.rerender(screen).find(n => n.type === 'Download').props.context, { name:'fixture playlist', collection:true })
  assert.deepEqual(calls,[])
})
