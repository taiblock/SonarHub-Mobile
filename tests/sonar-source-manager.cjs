// Run with node --test tests/sonar-source-manager.cjs. No network, JS engine, or device access.
const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule, tick, pending } = require('./load-source.cjs')
const base = 'src/screens/Home/Views/Setting/settings/Basic/'
const dir = base + 'UserApiEditModal/'
const fakeRepo = ['https://github.com/', 'example', '/', 'sources'].join('')
const fakeRawRoot = ['https://raw.githubusercontent.com/', 'example', '/', 'sources'].join('')
const fixture = id => ({ id, name: '音源' + id, author: '团队', version: '1.0', allowShowUpdateAlert: false })
const jsx = (type, props) => ({ type, props })
function nodes (el) {
  if (Array.isArray(el)) return el.flatMap(nodes)
  return el?.props ? [el, ...nodes(el.props.children)] : []
}
function text (el) {
  if (Array.isArray(el)) return el.map(text).join('')
  return el?.props ? text(el.props.children) : el == null || typeof el === 'boolean' ? '' : String(el)
}
function find (tree, type, label = '') {
  const node = nodes(tree).find(n => n.type === type && (!label || n.props.label === label || n.props.hint === label || n.props.accessibilityLabel === label || text(n) === label))
  assert(node, 'Expected ' + type + ' / ' + label + ' in ' + text(tree))
  return node.props
}

// Minimal persistent hook host. Render the actual JSX handlers against inert native components.
function host () {
  const slots = []; const effects = []; const api = { current: null }
  let cursor = 0
  const react = {
    memo: f => f,
    forwardRef: f => () => f({}, api),
    useImperativeHandle: (r, init) => { r.current = init() },
    useRef: value => { const n = cursor++; return (slots[n] ??= { current: value }) },
    useState: value => {
      const n = cursor++
      if (!(n in slots)) slots[n] = value
      return [slots[n], v => { slots[n] = typeof v === 'function' ? v(slots[n]) : v }]
    },
    useEffect: (setup, deps) => {
      const n = cursor++
      if (slots[n] && deps.every((d, i) => slots[n][i] === d)) return
      slots[n] = deps
      effects[n]?.()
      effects[n] = setup()
    },
  }
  return { react, api, render: (View, props) => { cursor = 0; return View(props) }, unmount: () => effects.forEach(fn => fn?.()) }
}
function fixtureApp (initial = [], memory = new Map()) {
  const h = host()
  const state = { list: initial, status: { status: true }, setting: { 'common.apiSource': initial[0]?.id || '' }, dark: false }
  const log = { cancelled: 0, switches: [], imports: [], net: [], removals: [], confirms: [], localReads: [] }
  const control = { allow: true }
  const downloader = {
    async checkSourceSyntax(body) { if(control.parse) return control.parse(body); try { new (require('node:vm').Script)(body); return 'ok' } catch { return 'invalid' } },
    downloadSource (url) {
      log.net.push(url)
      return control.fetch ? control.fetch(url) : Promise.resolve(sample)
    },
    cancelSourceDownload () { log.cancelled++ },
  }
  const modules = {
    '@/components/common/headerControl': load('src/components/common/headerControl.ts', {}),
    '@/components/common/InterfaceDensity': { useInterfaceDensity: () => load('src/components/common/headerControl.ts', {}).densityFor('compact') },
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    react: h.react,
    '@react-native-async-storage/async-storage': defaultModule({ getItem: async k => memory.get(k) ?? null, setItem: async (k,v) => { memory.set(k,v) }, removeItem: async k => { memory.delete(k) } }),
    'react-native': { NativeModules: { UserApiModule: downloader }, Pressable: 'Pressable', View: 'View', Modal: 'Modal', ScrollView: 'Scroll', Switch: 'Switch', ActivityIndicator: 'Spinner', StyleSheet: { create: a => a }, Keyboard: { dismiss () {} } },
    'react-native-vector-icons/MaterialCommunityIcons': defaultModule('Icon'),
    '@/components/common/Text': defaultModule('Text'),
    '@/components/common/Input': defaultModule('Input'),
    '@/components/common/SearchField': defaultModule('SearchField'),
    '@/store/setting/hook': { useSettingValue: key => state.setting[key] },
    '@/store/userApi': { state, useUserApiList: () => state.list, useStatus: () => state.status },
    '@/store/theme/hook': { useTheme: () => ({ isDark: state.dark }) },
    '@/utils/musicSdk/api-source-info': defaultModule([]),
    '@/core/apiSource': { setApiSource: id => { log.switches.push(id); state.setting['common.apiSource'] = id } },
    '@/store/setting/state': defaultModule(state),
    '@/core/userApi': {
      async importUserApi (script) { log.imports.push(script); const item = fixture('new'); state.list.push(item); return item },
      async removeUserApi ([id]) { if (control.writeFail) throw Error('disk'); log.removals.push(id); state.list = state.list.filter(s => s.id !== id) },
      async setUserApiAllowShowUpdateAlert (id, enabled) { state.list.find(s => s.id === id).allowShowUpdateAlert = enabled },
    },
    '@/utils/data': { getUserApiScript: async id => { log.localReads.push(id); return control.read ? control.read(id) : sample } },
    '@/utils/fs': { readFile: async () => sample },
    '@/utils/tools': { toast () {}, confirmDialog: async options => { log.confirms.push(options); return control.allow } },
    '@/lang': { useI18n: () => id => require('../src/lang/zh-cn.json')[id] },
    './List': defaultModule('List'), './ImportBtn': defaultModule('ImportBtn'),
    './ScriptImportExport': defaultModule('Local'), './ScriptImportOnline': defaultModule('Online'),
    './UserApiEditModal': defaultModule('Manager'),
  }
  const extra = { global: { lx: { apiInitPromise: [Promise.resolve(true)] }, i18n: { t: id => id } } }
  const file = path => load(dir + path, modules, extra)
  const catalog = modules['./sourceCatalog'] = file('sourceCatalog.ts')
  const ui = modules['./UserApiEditModal/sourceUi'] = modules['./sourceUi'] = { ...file('sourceUi.tsx'), SourceButton: 'Button' }
  const actions = modules['./action'] = file('action.ts')
  function component (name, props = {}) {
    const View = (name === 'Source' ? load(base + 'Source.tsx', modules, extra) : file(name + '.tsx')).default
    return () => h.render(View, props)
  }
  return { h, state, log, control, catalog, ui, actions, component }
}

test('settings opens the actual manager, tracks status, and restores the compact row', () => {
  const { component, state } = fixtureApp([fixture('A')])
  const render = component('Source')
  assert.match(text(render()), /音源管理.*音源A.*已启用/)
  state.status = { status: false, message: 'initing' }
  assert.match(text(render()), /初始化中/)
  state.status.message = 'not-ok'
  assert.match(text(render()), /初始化失败/)
  find(render(), 'Pressable').onPress()
  find(render(), 'Manager').onClose()
  assert(!nodes(render()).some(n => n.type === 'Manager'))
})

test('no subscriptions, both manual import routes, back dismissal and both contrast palettes', () => {
  let closed = 0
  const { component, ui, state } = fixtureApp()
  const render = component('index', { onClose: () => { closed++ } })
  find(render(), 'ImportBtn')
  assert.match(text(render()), /已安装 0/)
  assert.doesNotMatch(text(render()), /订阅|仓库/)
  assert(!nodes(render()).some(node => node.props.accessibilityRole === 'tab'))
  find(render(), 'List')
  find(render(), 'Modal').onRequestClose()
  assert.equal(closed, 1)
  const light = ui.useSourceColors()
  state.dark = true
  assert.notEqual(ui.useSourceColors().secondary, light.secondary)
  const imports = fixtureApp().component('ImportBtn')()
  assert.equal(find(imports, 'Button', '本地导入').disabled, false)
  assert.equal(find(imports, 'Button', '脚本直链').disabled, false)
})

test('failed removal and cancellation keep selection; success does not run an unrelated custom script', async () => {
  const { component, control, log, state } = fixtureApp([fixture('A'), fixture('B')])
  const render = component('List')
  find(render(), 'Pressable', '音源A 详情').onPress()
  find(render(), 'Switch').onValueChange(true)
  await tick()
  assert(state.list[0].allowShowUpdateAlert)
  control.allow = false
  find(render(), 'Button', '移除').onPress()
  await tick()
  control.allow = true
  control.writeFail = true
  find(render(), 'Button', '移除').onPress()
  await tick()
  assert.match(text(render()), /移除失败/)
  assert.deepEqual(log.switches, [])
  control.writeFail = false
  find(render(), 'Button', '移除').onPress()
  await tick()
  assert.deepEqual(log.removals, ['A'])
  assert.deepEqual(log.switches, [''])
  find(render(), 'Pressable', '音源B，启用').onPress()
  assert.deepEqual(log.switches, ['', 'B'])
})

test('filter is reversible, empty state has an entry point, 20-source limit enforced', async () => {
  const { component, actions, log } = fixtureApp(Array.from({ length: 20 }, (_, i) => fixture('A' + i)))
  const render = component('List')
  const search = find(render(), 'SearchField', '筛选音源')
  assert.equal(search.placeholder, '搜索音源或作者')
  search.onChangeText('NO_RESULTS')
  assert.match(text(render()), /没有匹配/)
  find(render(), 'SearchField').onChangeText('a19')
  assert.match(text(render()), /音源A19/)
  assert.doesNotMatch(text(render()), /音源A0/)
  find(render(), 'SearchField').onChangeText('')
  assert.match(text(render()), /音源A0/)
  assert.equal(find(render(), 'SearchField').value, '')
  assert.equal(await actions.handleImportScript('not run'), false)
  assert.equal(log.imports.length, 0)
  assert.equal(find(fixtureApp(Array(20).fill(fixture('A'))).component('ImportBtn')(), 'Button', '脚本直链').disabled, true)
  assert.match(text(fixtureApp().component('List')()), /手动导入/)
})

const sample = '/**\n * @name 本地示例\n */\nvoid 0;'
const link = 'https://files.invalid/allowed.js?token=EXAMPLE%2B123'
function online (app) {
  const render = app.component('ScriptImportOnline')
  assert.equal(render(), null)
  app.h.api.current.show()
  assert.equal(find(render(), 'Input').value, '')
  return {
    render, close: () => find(render(), 'Modal').onRequestClose(),
    submit (address) {
      find(render(), 'Input').onChangeText(address)
      return find(render(), 'Button','导入').onPress()
    },
  }
}

test('first install is empty, no script provider, subscription tab, network or startup write', () => {
  const app = fixtureApp()
  assert.match(text(app.component('Source')()), /手动导入/)
  assert.equal(app.state.setting['common.apiSource'], '')
  assert.equal(app.state.list.length, 0)
  assert.deepEqual(app.log.net, [])
  assert.deepEqual(app.log.imports, [])
  assert.deepEqual(app.log.switches, [])
  assert.equal(require('node:fs').existsSync(dir + 'SourceSubscription.tsx'), false)
  assert.equal(require('node:fs').existsSync(dir + 'subscriptionStore.ts'), false)
})

test('no repository resolution, HTTP, credentials, fragments, control characters or invalid ports', () => {
  const { catalog } = fixtureApp()
  for (const value of ['owner/repo', 'git@host:owner/repo', 'https://github.com/owner/repo', 'https://github.com/a/b/blob/main/x.js', 'https://files.invalid/r.git', 'http://files.invalid/x.js', 'file:///tmp/a.js', link + '#anchor', 'https://me' + ':test@files.invalid/x.js', 'https://host:0/x.js', 'https://host:65536/x.js', 'https://bad\\host/a', 'https://no path/a', 'https://files.invalid/\na.js', link + 'x'.repeat(4096)]) {
    assert.equal(catalog.normalizeAddress(value), null, value)
  }
  assert.equal(catalog.normalizeAddress('  ' + link + ' '), link)
  assert.equal(catalog.normalizeAddress('https://cdn.invalid:4443/download?id=example'), 'https://cdn.invalid:4443/download?id=example')
  assert.equal(catalog.discoverSources, undefined)
})

test('inline validation does not contact an invalid URL and a failed transport stays retryable', async () => {
  const app = fixtureApp()
  const view = online(app)
  await view.submit('http://file.invalid/x.js')
  assert.match(text(view.render()), /请输入 HTTPS/)
  assert.equal(app.log.net.length, 0)
  app.control.fetch = () => { throw Error('offline') }
  await view.submit(link)
  assert.match(text(view.render()), /无需跳转/)
  assert.equal(find(view.render(), 'Input').editable, true)
  assert.deepEqual(app.log.net, [link])
  assert.deepEqual(app.log.imports, [])
})

test('online address remains unmodified, explicit confirmation before saving, no activation', async () => {
  const app = fixtureApp()
  const view = online(app)
  app.control.allow = false
  await view.submit(link)
  assert.deepEqual(app.log.net, [link])
  assert.deepEqual(app.log.imports, [])
  assert.match(app.log.confirms[0].message, /本地示例/)
  assert(!JSON.stringify(app.log.confirms).includes('EXAMPLE%2B123'))
  app.control.allow = true
  await view.submit(link)
  assert.deepEqual(app.log.imports, [sample])
  assert.deepEqual(app.log.switches, [])
  assert.equal(view.render(), null)
  app.h.api.current.show()
  assert.equal(find(view.render(), 'Input').value, '')
})

test('cancel or unmount during download reliably invalidates a late response', async () => {
  for (const action of ['close', 'unmount']) {
    const app = fixtureApp()
    const wait = pending()
    app.control.fetch = () => wait.promise
    const view = online(app)
    const first = view.submit(link)
    assert.equal(find(view.render(), 'Input').editable, false)
    if (action === 'close') view.close()
    else app.h.unmount()
    assert.equal(app.log.cancelled, 1)
    wait.resolve(sample)
    await first
    assert.deepEqual(app.log.confirms, [])
    assert.deepEqual(app.log.imports, [])
  }
})

test('reopening while a confirmation is pending cannot save the old script or close the new dialog', async () => {
  const app = fixtureApp()
  const wait = pending()
  app.control.allow = wait.promise
  const view = online(app)
  const first = view.submit(link)
  await tick()
  assert.equal(app.log.confirms.length, 1)
  view.close()
  app.h.api.current.show()
  wait.resolve(true)
  await first
  assert.deepEqual(app.log.imports, [])
  assert.equal(find(view.render(), 'Input').value, '')
})

test('local file path confirms before adding and does not enable the script', async () => {
  const { actions, control, log } = fixtureApp()
  control.allow = false
  actions.handleImportLocalFile('fixture.js')
  await tick()
  assert.equal(log.imports.length, 0)
  control.allow = true
  actions.handleImportLocalFile('fixture.js')
  await tick()
  assert.deepEqual(log.imports, [sample])
  assert.deepEqual(log.net, [])
  assert.deepEqual(log.switches, [])
})

test('untrusted payload must have a bounded comment header and must be confirmed', async () => {
  const { actions, log } = fixtureApp()
  for (const value of ['<html>', '/*', '', sample + 'x'.repeat(9_000_001)]) {
    assert.equal(await actions.handleImportScript(value), false)
  }
  assert.equal(log.confirms.length, 0)
  assert.deepEqual(log.imports, [])
})

test('native import path forbids redirect chains, retry, cookies, and unbounded body reads', () => {
  const java = require('node:fs').readFileSync('android/app/src/main/java/cn/toside/music/mobile/userApi/UserApiModule.java', 'utf8')
  const path = java.slice(java.indexOf('private static final class DownloadClient'), java.indexOf('public void loadScript'))
  for (const token of ['new OkHttpClient.Builder()', '.followRedirects(false)', '.followSslRedirects(false)', '.retryOnConnectionFailure(false)', '.callTimeout(12,', '!request.isHttps()', 'result.code() != 200', 'body.source().request(MAX_SCRIPT_BYTES + 1)', 'call.cancel()']) assert(path.includes(token), token)
  assert.doesNotMatch(path, /Log\.|cookieJar|addHeader|AUTHORIZATION|proxySelector/i)
})

test('source actions and secondary labels meet 4.5:1 contrast on white and dark skins', () => {
  const { state, ui } = fixtureApp()
  const luminance = hex => hex.slice(1).match(/../g).map(pair => {
    const s = parseInt(pair, 16) / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }).reduce((total, c, i) => total + c * [0.2126, 0.7152, 0.0722][i], 0)
  for (const dark of [true, false]) {
    state.dark = dark
    const palette = ui.useSourceColors()
    const page = dark ? '#313131' : '#FFFFFF'
    for (const [text, surface] of [[palette.accent, page], [palette.secondary, page], [palette.accent, palette.tint], [palette.danger, palette.tint], ['#FFFFFF', palette.solid]]) {
      const ratio = (luminance(text) + 0.05) / (luminance(surface) + 0.05)
      assert(Math.max(ratio, 1 / ratio) >= 4.5, text + ' on ' + surface)
    }
  }
})

test('checking a source is read-only and a subsequent import can reuse the checked bytes once', async() => {
  const app = fixtureApp([fixture('selected')])
  const view = online(app)
  find(view.render(), 'Input').onChangeText(link)
  await find(view.render(), 'Button', '检查链接').onPress()
  assert.match(text(view.render()), /文件格式通过.*未验证播放/)
  assert.deepEqual(app.log.net, [link])
  assert.deepEqual(app.log.imports, [])
  assert.deepEqual(app.log.confirms, [])
  assert.deepEqual(app.log.switches, [])
  assert.equal(app.state.setting['common.apiSource'], 'selected')
  await find(view.render(), 'Button', '导入').onPress()
  assert.equal(app.log.net.length, 1)
  assert.equal(app.log.confirms.length, 1)
  assert.equal(app.log.imports.length, 1)
  assert.deepEqual(app.log.switches, [])
})

test('declared disabled and abnormal source files are not imported; a note is not a disable instruction', async() => {
  const {actions, log} = fixtureApp()
  for (const metadata of ['@status unavailable', '@status 失效', '@availability 停用', '@status 异常']) {
    assert.equal(await actions.handleImportScript('/**\n * @name sample\n * ' + metadata + '\n */'), false)
  }
  assert.deepEqual(log.confirms, [])
  assert.deepEqual(log.imports, [])
  assert.equal(await actions.handleImportScript('/**\n * @name sample\n * @description 旧版已失效，当前仍维护。\n */\nvoid 0;'), true)
  assert.equal(log.imports.length, 1)
})

test('a definite missing link is different from a temporary network failure', async() => {
  const app = fixtureApp()
  const view = online(app)
  find(view.render(), 'Input').onChangeText(link)
  for (const [code,message] of [['SOURCE_GONE', /文件不存在或已移除/], ['SOURCE_ACCESS_REQUIRED', /无法判断/], ['DOWNLOAD_FAILED', /暂时无法判断/]]) {
    app.control.fetch = () => Promise.reject(Object.assign(Error('private error text'), { code }))
    await find(view.render(), 'Button', '检查链接').onPress()
    assert.match(text(view.render()),message)
    assert.doesNotMatch(text(view.render()), /private error text/)
    assert.deepEqual(app.log.imports, [])
  }
})

test('changing the link discards the previous checked bytes', async() => {
  const app = fixtureApp()
  const view = online(app)
  find(view.render(), 'Input').onChangeText(link)
  await find(view.render(), 'Button', '检查链接').onPress()
  await view.submit('https://other.invalid/new.js')
  assert.deepEqual(app.log.net, [link, 'https://other.invalid/new.js'])
  assert.equal(app.log.imports.length, 1)
})

test('source selector shows per-entry local checks without fetching, enabling, or changing the selected source', async() => {
  const app = fixtureApp(['good','gone','page','unknown','abnormal'].map(fixture))
  app.control.read = async id => ({
    good: sample,
    gone: '/**\n * @name old\n * @status disabled\n */',
    page: '<html>not a source</html>',
    abnormal: '/**\n * @name flakey\n * @status 异常\n */',
  })[id] ?? Promise.reject(Error('missing bytes'))
  const render = app.component('List')
  assert.equal(text(render()).match(/未检测/g).length, 5)
  await find(render(),'Button','检查音源').onPress()
  assert.match(text(render()), /文件可导入.*本地无原链接无法复查/)
  assert.match(text(render()), /已失效/)
  assert.match(text(render()), /文件格式异常/)
  assert.match(text(render()), /暂无法判断/)
  assert.match(text(render()), /来源声明异常/)
  assert.deepEqual(app.log.net, [])
  assert.deepEqual(app.log.switches, [])
  assert.deepEqual(app.log.imports, [])
  assert.equal(app.state.setting['common.apiSource'], 'good')
  assert.equal(app.state.list.length, 5)
})

test('source selector bounds parallel local reads, cancels late updates, and can retry', async() => {
  const app = fixtureApp(Array.from({length: 10}, (_, i) => fixture('item' + i)))
  const waits = []
  app.control.read = () => { const d = pending(); waits.push(d); return d.promise }
  const render = app.component('List')
  const run = find(render(),'Button','检查音源').onPress()
  assert.match(text(render()), /检查中/)
  assert.equal(waits.length, 3)
  find(render(),'Button','停止检查').onPress()
  waits.forEach(p => p.resolve(sample))
  await run
  assert.equal(app.log.localReads.length, 3)
  assert.doesNotMatch(text(render()), /文件可导入/)
  app.control.read = async () => sample
  await find(render(),'Button','检查音源').onPress()
  assert.equal(app.log.localReads.length, 13)
  assert.equal(text(render()).match(/文件可导入/g).length, 10)
})

test('manual link validation rejects address literals, synthetic internal names, and encoded controls', () => {
  const {catalog} = fixtureApp()
  for (const input of ['https://127.0.0.1/a.js','https://[::1]/a.js','https://testing.internal/a.js',
      'https://thing.local/a.js','https://2130706433/a.js','https://10.0.1.2/a.js',
      'https://test.example.org/a%0d%0a.js','\nhttps://test.example.org/a.js']) {
    assert.equal(catalog.normalizeAddress(input), null, input)
  }
})

test('remember address is explicit, local-only, clearable, and never fetches on reopening', async () => {
  const memory = new Map()
  const app = fixtureApp([], memory)
  const view = online(app)
  find(view.render(), 'Input').onChangeText('https://files.invalid/sample.js')
  await find(view.render(), 'Button', '记住地址').onPress()
  assert.equal(memory.size, 1)
  view.close()
  app.h.api.current.show()
  await tick()
  assert.equal(find(view.render(), 'Input').value, 'https://files.invalid/sample.js')
  assert.deepEqual(app.log.net, [])
  await find(view.render(), 'Button', '清除已存地址').onPress()
  assert.equal(memory.size, 0)
  find(view.render(), 'Input').onChangeText('https://files.invalid/sample.js?token=TEST')
  await find(view.render(), 'Button', '记住地址').onPress()
  assert.equal(memory.size, 0)
  assert.deepEqual(app.log.switches, [])
})

test('individual installed check reads only that script and does not enable or play', async () => {
  const app = fixtureApp([fixture('A'), fixture('B')])
  const render = app.component('List')
  find(render(), 'Pressable', '音源B 详情').onPress()
  await find(render(), 'Button', '检查此源').onPress()
  assert.deepEqual(app.log.localReads, ['B'])
  assert.match(text(render()), /未验证播放/)
  assert.deepEqual(app.log.net, [])
  assert.deepEqual(app.log.switches, [])
})

test('public GitHub listing uses only the generated API URL and waits for explicit script selection', async () => {
  const app = fixtureApp()
  const view = online(app)
  find(view.render(), 'Pressable', '在线收集').onPress()
  find(view.render(), 'Input', '公开 GitHub 仓库').onChangeText(fakeRepo)
  find(view.render(), 'Input', '公开分支').onChangeText('stable')
  find(view.render(), 'Input', '仓库子目录').onChangeText('public')
  app.control.fetch = async url => url.includes('api.github.com') ? JSON.stringify([
    { type: 'file', name: 'sample.js', path: 'public/sample.js', size: 345, download_url: 'https://untrusted.invalid/never-used' },
    { type: 'symlink', name: 'hidden.js', path: 'public/hidden.js', size: 54 },
    { type: 'file', name: 'oversized.js', path: 'public/oversized.js', size: 99999999 },
  ]) : sample
  assert.deepEqual(app.log.net, [])
  await find(view.render(), 'Button', '拉取目录').onPress()
  assert.deepEqual(app.log.net, ['https://api.github.com/repos/example/sources/contents/public?ref=stable'])
  find(view.render(), 'Button', 'sample.js').onPress()
  assert.equal(find(view.render(), 'Input', '脚本网址').value, fakeRawRoot + '/refs/heads/stable/public/sample.js')
  assert.equal(app.log.net.length, 1)
  await find(view.render(), 'Button', '检查链接').onPress()
  assert.equal(app.log.net.length, 2)
  assert.deepEqual(app.log.imports, [])
  assert.deepEqual(app.log.switches, [])
})

test('GitHub catalog rejects credentials, traversal, malformed paths and reports capped results', () => {
  const { catalog } = fixtureApp()
  for (const [url, branch, dir] of [
    ['https://github.com.evil.invalid/a/b','main',''],
    ['https://user@github.com/a/b','main',''],
    ['https://github.com/a/b?token=abc','main',''],
    ['https://github.com/a/b','../private',''],
    ['https://github.com/a/b','main','a/../b'],
  ]) assert.equal(catalog.githubCatalogRequest(url,branch,dir), null)
  const request = catalog.githubCatalogRequest(fakeRepo,'feature/public','demo')
  assert.match(request.api, /ref=feature%2Fpublic$/)
  const body = JSON.stringify(Array.from({length:25}, (_, i) => ({type:'file',name:i+'.js',path:'demo/'+i+'.js',size:42})))
  assert.equal(catalog.githubCatalogCandidates(body,request).length,20)
  assert.throws(() => catalog.githubCatalogCandidates('x'.repeat(270000),request))
})

async function sourcePanel(app, names) {
  const v = online(app)
  find(v.render(), 'Pressable', '在线收集').onPress()
  find(v.render(), 'Input', '公开 GitHub 仓库').onChangeText(fakeRepo)
  app.control.fetch = async () => JSON.stringify(names.map(name => ({type:'file', name:name+'.js', path:name+'.js', size:70})))
  await find(v.render(),'Button','拉取目录').onPress()
  assert.equal(app.log.net.length,1)
  return v
}

test('ordinary comment is not a source; installation requires recognizable source metadata', () => {
  const {catalog} = fixtureApp()
  assert.equal(catalog.scriptPreview('/* generated CSS */\na { color: red }'), null)
  assert.equal(catalog.scriptPreview('/**\n * @name  \n */'), null)
})
test('catalog run reports file checks, declared retirement and temporary failures distinctly; does not import or play', async() => {
  const app = fixtureApp()
  const v = await sourcePanel(app, ['good','retired','busy','bad'])
  app.control.fetch = async url => {
    if (url.endsWith('retired.js')) return '/**\n * @name Old\n * @status disabled\n */'
    if (url.endsWith('busy.js')) throw Object.assign(Error('secret response'),{code:'DOWNLOAD_FAILED'})
    if (url.endsWith('bad.js')) return '/* plain comment */'
    return sample
  }
  await find(v.render(),'Button','开始检测').onPress()
  assert.match(text(v.render()), /4已列出.*1语法通过.*1已失效.*2异常.*0待检/s)
  assert.doesNotMatch(text(v.render()), /secret response/)
  assert.deepEqual(app.log.imports,[]); assert.deepEqual(app.log.switches,[]); assert.deepEqual(app.log.confirms,[])
  assert.equal(app.log.net.length,5)
  assert.equal(find(v.render(),'Button','导入 good.js').disabled, false)
  assert.equal(find(v.render(),'Button','导入 busy.js').disabled, true)
  await find(v.render(),'Button','导入 good.js').onPress()
  assert.deepEqual(app.log.imports,[sample]); assert.equal(app.log.confirms.length,1)
  assert.deepEqual(app.log.switches,[])
})
test('catalog stop cancels in-flight I/O, preserves completed counts and rejects the late result after stop', async() => {
  const app=fixtureApp(), v=await sourcePanel(app,['one','two','three'])
  const d=pending()
  app.control.fetch=async url=>url.endsWith('one.js')?sample:d.promise
  const job=find(v.render(),'Button','开始检测').onPress()
  await tick()
  find(v.render(),'Button','停止检测').onPress()
  d.resolve(sample); await job
  assert.equal(app.log.cancelled,1)
  assert.match(text(v.render()), /3已列出.*1语法通过.*0已失效.*0异常.*2待检/s)
  assert.equal(app.log.net.length,3)
  assert.deepEqual(app.log.imports,[])
})
test('local filter shows scoped counts; a stopped second pass keeps the earlier result',async()=>{
  const app=fixtureApp(Array.from({length:6},(_,i)=>fixture('item'+i)))
  const render=app.component('List')
  await find(render(),'Button','检查音源').onPress()
  find(render(),'SearchField').onChangeText('item2')
  assert.match(text(render()),/总数 1.*格式通过 1.*已失效 0.*异常 0.*待检 0/s)
  const d=pending();app.control.read=()=>d.promise
  const job=find(render(),'Button','检查音源').onPress()
  find(render(),'Button','停止检查').onPress();d.resolve('bad');await job
  assert.match(text(render()),/总数 1.*格式通过 1.*已失效 0.*异常 0.*待检 0/s)
})

test('online import opens without a keyboard and keeps the directory form behind an explicit tab', () => {
  const app=fixtureApp(), v=online(app)
  const linkBox=find(v.render(),'Input','脚本网址')
  assert.notEqual(linkBox.autoFocus,true)
  assert(!nodes(v.render()).some(x=>x.type==='Input' && x.props.accessibilityLabel==='公开 GitHub 仓库'))
  assert.equal(find(v.render(),'Button','检查链接').kind,'primary')
  find(v.render(),'Pressable','在线收集').onPress()
  assert(!nodes(v.render()).some(x=>x.type==='Input' && x.props.accessibilityLabel==='脚本网址'))
  assert.equal(find(v.render(),'Button','拉取目录').kind,'primary')
})
test('the IME action checks the URL; it never opens an import confirmation by itself', async()=>{
  const app=fixtureApp(), v=online(app)
  find(v.render(),'Input','脚本网址').onChangeText(link)
  await find(v.render(),'Input','脚本网址').onSubmitEditing()
  assert.equal(app.log.net.length,1)
  assert.deepEqual(app.log.imports,[])
  assert.deepEqual(app.log.confirms,[])
})
test('when directory detection starts, stop stays in the fixed footer and mode cannot switch', async()=>{
  const app=fixtureApp(), v=await sourcePanel(app,['one','two'])
  const stalled=pending()
  app.control.fetch=()=>stalled.promise
  const job=find(v.render(),'Button','开始检测').onPress()
  const footer=nodes(v.render()).find(x=>x.props.testID==='source-online-footer')
  assert.ok(footer)
  assert.equal(find(footer,'Button','停止检测').kind,'danger')
  assert.equal(find(v.render(),'Pressable','脚本直链').disabled,true)
  find(footer,'Button','停止检测').onPress()
  stalled.resolve(sample); await job
  assert.equal(find(v.render(),'Pressable','脚本直链').disabled,false)
})

test('source controls use 48 dp hit areas, expandable captions, and one tab stop per action',()=>{
  const app=fixtureApp()
  const ui=load(dir+'sourceUi.tsx',{
    'react/jsx-runtime': {jsx,jsxs:jsx,Fragment:'Fragment'},
    'react-native': {ActivityIndicator:'Spinner',Pressable:'Pressable',View:'View',StyleSheet:{create:x=>x}},
    'react-native-vector-icons/MaterialCommunityIcons': defaultModule('Icon'),
    '@/components/common/headerControl': load('src/components/common/headerControl.ts',{}),
    '@/components/common/Text': defaultModule('Text'),
    '@/store/theme/hook': {useTheme:()=>({isDark:false})},
  })
  const result=ui.SourceButton({label:'一段较长的音源操作名称',onPress:()=>{},kind:'primary'})
  const styles=find(result,'Pressable').style({pressed:false})
  assert.equal(styles[0].minHeight,48)
  const caption=find(result,'Text')
  assert.equal(caption.numberOfLines,undefined)
  assert.equal(caption.style.flexShrink,1)
  const v=online(app)
  const footer=nodes(v.render()).find(x=>x.props.testID==='source-online-footer')
  assert.ok(footer)
  const directActions=nodes(footer).find(x=>x.props.style?.flexWrap==='wrap')
  assert.ok(directActions)
  assert.equal(find(v.render(),'Input','脚本网址').style[0].minHeight,44)
})
test('mode switch does not trigger a fetch, and returning to direct entry retains input',()=>{
  const app=fixtureApp(), v=online(app)
  find(v.render(),'Input','脚本网址').onChangeText(link)
  find(v.render(),'Pressable','在线收集').onPress()
  find(v.render(),'Input','公开 GitHub 仓库').onChangeText(fakeRepo)
  find(v.render(),'Pressable','脚本直链').onPress()
  assert.equal(find(v.render(),'Input','脚本网址').value,link)
  assert.equal(find(v.render(),'Pressable','脚本直链').accessibilityState.selected,true)
  assert.deepEqual(app.log.net,[])
  assert.deepEqual(app.log.imports,[])
})

test('release: directly parse fetched script; malformed code and metadata-only cannot be imported', async () => {
  const app = fixtureApp(), v = online(app)
  const header = '/**\n * @name test\n */'
  for (const bad of [header, header + '\n// no code', header + '\nconst broken = ;']) {
    app.control.fetch = () => bad
    await v.submit(link)
    assert.equal(app.log.imports.length, 0)
    assert.equal(app.log.confirms.length, 0)
  }
})
test('release: static check neither executes source nor claims playback; in-flight cancellation cannot import', async () => {
  const app = fixtureApp(), v = online(app), deferred = pending()
  app.control.fetch = () => sample + '\nthrow new Error("do not run")'
  app.control.parse = () => deferred.promise
  const job=v.submit(link); await tick();v.close();deferred.resolve('ok');await job
  assert.equal(app.log.imports.length,0); assert.equal(app.log.confirms.length,0)
})

test('refresh timeout preserves the last checked directory until a replacement succeeds, and does not leak diagnostics', async()=>{
 const app=fixtureApp(),v=await sourcePanel(app,['first','second'])
 app.control.fetch=async()=>sample
 await find(v.render(),'Button','开始检测').onPress()
 let page=v.render()
 assert.match(text(page),/first.js.*语法通过 · 未试播/s)
 const prior=app.log.net.length
 app.control.fetch=async()=>{throw Object.assign(Error('private transport payload'),{code:'DOWNLOAD_FAILED'})}
 await find(page,'Button','重新拉取').onPress()
 page=v.render()
 assert.match(text(page),/first.js.*second.js/s)
 assert.match(text(page),/保留上次目录和检测结果/)
 assert.doesNotMatch(text(page),/private transport payload/)
 assert.equal(app.log.net.length,prior+1)
 app.control.fetch=async()=>JSON.stringify([{type:'file',name:'next.js',path:'next.js',size:70}])
 await find(page,'Button','重新拉取').onPress()
 page=v.render()
 assert.match(text(page),/next.js.*待检测/s)
 assert.doesNotMatch(text(page),/first.js|second.js/)
 assert.deepEqual(app.log.imports,[]);assert.deepEqual(app.log.switches,[])
})
test('stop directory refresh before completion without closing; its late response cannot replace the list',async()=>{
 const app=fixtureApp(),v=await sourcePanel(app,['first'])
 const wait=pending()
 app.control.fetch=()=>wait.promise
 const job=find(v.render(),'Button','重新拉取').onPress()
 await tick()
 const page=v.render()
 find(page,'Button','停止拉取').onPress()
 assert.match(text(v.render()),/first.js.*已停止拉取/s)
 assert.equal(app.log.cancelled,1)
 wait.resolve(JSON.stringify([{type:'file',name:'late.js',path:'late.js',size:70}]))
 await job
 assert.match(text(v.render()),/first.js/)
 assert.doesNotMatch(text(v.render()),/late.js/)
 assert.deepEqual(app.log.imports,[])
})
test('blank and empty repository are distinct, duplicate results are shown once and limit does not imply entire directory', async()=>{
 const app=fixtureApp(),v=online(app)
 find(v.render(),'Pressable','在线收集').onPress()
 await find(v.render(),'Button','拉取目录').onPress()
 assert.equal(app.log.net.length,0)
 assert.match(text(v.render()),/仓库/)
 find(v.render(),'Input','公开 GitHub 仓库').onChangeText(fakeRepo)
 app.control.fetch=async()=>JSON.stringify([])
 await find(v.render(),'Button','拉取目录').onPress()
 assert.match(text(v.render()),/没有|未找到|目录为空/)
 const many=Array.from({length:23},(_,i)=>({type:'file',name:'row'+i+'.js',path:'row'+i+'.js',size:90}))
 app.control.fetch=async()=>JSON.stringify([many[0],many[0],...many.slice(1)])
 await find(v.render(),'Button','拉取目录').onPress()
 const page=v.render()
 assert.equal(nodes(page).filter(x=>x.type==='Text'&&text(x)==='row0.js').length,1)
 assert.match(text(page),/20已列出.*最多显示 20 项/s)
 assert.doesNotMatch(text(page),/目录总数/)
 assert.equal(app.log.net.length,2)
 assert.deepEqual(app.log.imports,[])
})
test('syntax success is not playback permission; declining confirmation leaves imports and active source unchanged',async()=>{
 const app=fixtureApp(),v=await sourcePanel(app,['fixture'])
 app.control.fetch=async()=>sample
 await find(v.render(),'Button','开始检测').onPress()
 const textOutput=text(v.render())
 assert.match(textOutput,/语法通过 · 未试播/);assert.doesNotMatch(textOutput,/可播放/)
 assert.deepEqual(app.log.imports,[])
 app.control.allow=false
 await find(v.render(),'Button','导入 fixture.js').onPress()
 assert.equal(app.log.confirms.length,1)
 assert.deepEqual(app.log.imports,[])
 assert.deepEqual(app.log.switches,[])
 assert.match(text(v.render()),/fixture.js/)
})
