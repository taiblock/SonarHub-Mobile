// Exercise the shipped provider and screen with a deterministic transport. No network or user config.
const { load, defaultModule, pending } = require('./load-source.cjs')
const fs = require('node:fs')

const id = '19723756'
const song = id => ({ id, name: '样例' + id, ar: [{ name: '歌手' }], al: { id: 7 }, dt: 120000 })
const grant = id => ({ id, maxbr: 320000 })
const ok = body => ({ statusCode: 200, body: { code: 200, ...body } })
const board = (ids, fields = {}, boardId = id) => ok({ playlist: { id: boardId, trackIds: ids.map(id => ({ id })), ...fields } })
const detail = ids => ok({ songs: ids.map(song), privileges: ids.map(grant) })

function app(reply, root = '') {
  const calls = [], frames = [], statuses = [], rendered = []
  const src = (path, modules, extras) => load(root + 'src/' + path, modules, extras)
  const wy = 'utils/musicSdk/wy/'
  const api = {
    '../../request': { httpFetch(url, options) {
      const call = { url, form: options.form }
      calls.push(call)
      return { promise: Promise.resolve().then(() => reply(call, calls.length)) }
    } },
    './utils/crypto': { weapi: o => o },
    '../../index': { formatPlayTime: String, sizeFormate: String },
  }
  const messages = src('utils/message.ts', {})
  if (fs.existsSync(root + 'src/' + wy + 'chartResponse.js')) api['./chartResponse'] = src(wy + 'chartResponse.js', { '../../message': messages })
  api['./musicDetail'] = src(wy + 'musicDetail.js', api)
  const provider = src(wy + 'leaderboard.js', api, { console: { log() {} } }).default
  const state = { boards: {}, listDetailInfo: { source: null, id: '', list: [] } }
  const actions = src('store/leaderboard/action.ts', { './state': defaultModule(state) })
  const pages = src('core/sourcePages.ts', { '@/utils': { toNewMusicInfo: row => ({ ...row, id: 'wy_' + row.songmid }) } })
  const core = src('core/leaderboard.ts', {
    '@/store/leaderboard/state': defaultModule(state), '@/store/leaderboard/action': actions,
    './sourcePages': pages, '@/utils/musicSdk': defaultModule({ wy: { leaderboard: provider } }),
    '@/utils/message': messages,
  })
  const ref = {}
  let refs = 0, unmount
  const list = { setList: (rows, append) => rendered.push({ ids: rows.map(row => row.songmid), append }),
    setStatus: (state, feedback) => statuses.push({ state, feedback }) }
  const component = src('screens/Home/Views/Leaderboard/MusicList.tsx', {
    react: { useRef: current => ({ current: refs++ ? current : list }), forwardRef: fn => fn,
      useImperativeHandle(target, make) { target.current = make() }, useEffect(fn) { unmount = fn() } },
    'react/jsx-runtime': { jsx: (_, props) => props }, '@/components/OnlineList': defaultModule('list'),
    '@/core/leaderboard': core, '@/store/leaderboard/state': defaultModule(state), './listAction': {},
  }, { requestAnimationFrame: fn => frames.push(fn) }).default
  const props = component({}, ref)
  const flush = () => { frames.splice(0).forEach(fn => fn()) }
  const select = async(value = id) => { await ref.current.loadList('wy', 'wy__' + value); flush() }
  return { provider, calls, state, statuses, rendered, props, select, flush, unmount, core }
}

function retryFixture(root = '') {
  const requests = [], status = [], ref = {}, items = []
  let refs = 0
  const state = { listDetailInfo: { source: 'wy', id, page: 1, maxPage: 3, list: [{ id: 'row1' }] } }
  const core = {
    getListDetail: (id, page, refresh) => {
      const job = pending()
      requests.push({ ...job, id, page, refresh })
      return job.promise
    },
    setListDetail: (detail, id, page) => {
      Object.assign(state.listDetailInfo, { page, list: detail.list })
      return state.listDetailInfo
    },
    chartMessageKey: () => 'chart_timeout',
  }
  const component = load(root + 'src/screens/Home/Views/Leaderboard/MusicList.tsx', {
    react: { useRef: current => ({ current: refs++ ? current : { setStatus: (...args) => status.push(args), setList: (...args) => items.push(args) } }),
      forwardRef: fn => fn, useImperativeHandle(target, make) { target.current = make() }, useEffect(fn) { fn() } },
    'react/jsx-runtime': { jsx: (_, props) => props }, '@/components/OnlineList': defaultModule('list'),
    '@/core/leaderboard': core, '@/store/leaderboard/state': defaultModule(state), './listAction': {},
  }, { requestAnimationFrame: fn => fn() }).default
  return { requests, status, state, items, props: component({}, ref) }
}
module.exports = { id, song, grant, ok, board, detail, app, retryFixture }
