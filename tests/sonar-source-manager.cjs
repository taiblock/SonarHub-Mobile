// Run with node --test tests/sonar-source-manager.cjs. No network, JS engine, or device access.
const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule, tick, pending } = require('./load-source.cjs')
const base = 'src/screens/Home/Views/Setting/settings/Basic/'
const dir = base + 'UserApiEditModal/'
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
  const node = nodes(tree).find(n => n.type === type && (!label || n.props.label === label || n.props.accessibilityLabel === label || text(n) === label))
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
function fixtureApp (initial = []) {
  const h = host()
  const state = { list: initial, status: { status: true }, setting: { 'common.apiSource': initial[0]?.id || '' }, dark: false }
  const log = { cancelled: 0, switches: [], imports: [], net: [], removals: [], confirms: [] }
  const control = { allow: true }
  const downloader = {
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
  assert.equal(find(imports, 'Button', '在线导入').disabled, false)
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
  assert.equal(find(fixtureApp(Array(20).fill(fixture('A'))).component('ImportBtn')(), 'Button', '在线导入').disabled, true)
  assert.match(text(fixtureApp().component('List')()), /手动导入/)
})

const sample = '/**\n * @name 本地示例\n */'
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
      return find(render(), 'Input').onSubmitEditing()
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
