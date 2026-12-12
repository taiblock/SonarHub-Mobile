const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { load, defaultModule, tick } = require('./load-source.cjs')
const player = 'src/screens/Home/Views/Setting/settings/Player/'
const jsx = (type, props) => ({ type, props })

// A small hook runner for the real settings components; event handlers are taken from rendered JSX.
function fixture(lang = 'zh_cn') {
  const settings = { 'common.langId': lang, 'player.cacheSize': '768', 'player.playQuality': '128k' }
  const calls = []; const notices = []; const events = {}
  let current
  function instance(component, props = {}) {
    const state = []; const refs = []; const handlers = []
    let cursor
    const scope = {
      useState(initial) {
        const i = cursor++
        if (!(i in state)) state[i] = initial
        return [state[i], change => { state[i] = typeof change === 'function' ? change(state[i]) : change }]
      },
      useRef(initial) {
        const i = cursor++
        return refs[i] ??= { current: initial }
      },
      useCallback(fn, deps) {
        const i = cursor++
        const prev = handlers[i]
        if (!prev || !prev.deps.every((dep, index) => deps[index] === dep)) handlers[i] = { deps, fn }
        return handlers[i].fn
      },
      useEffect(fn, deps) {
        const i = cursor++
        const prev = handlers[i]
        if (prev && prev.deps.every((dep, index) => deps[index] === dep)) return
        prev?.cleanup?.()
        handlers[i] = { deps, cleanup: fn() }
      },
    }
    return {
      render() {
        current = scope
        cursor = 0
        return component(props)
      },
      dispose() { for (const handler of handlers) handler?.cleanup?.() },
    }
  }
  const modules = {
    react: {
      memo: f => f, useRef: value => current.useRef(value), useCallback: (fn, deps) => current.useCallback(fn, deps),
      useState: value => current.useState(value), useEffect: (fn, deps) => current.useEffect(fn, deps),
    },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': {
      Pressable: 'Pressable', Text: 'Text', Switch: 'Switch', View: 'View',
      StyleSheet: { hairlineWidth: 1, create: s => s },
      AppState: { addEventListener: () => ({ remove() {} }) },
      NativeModules: { TrackPlayerModule: { sonarPlaybackEq: async mode => { calls.push(mode); return bridge(mode) } } },
    },
    '@/components/common/Text': defaultModule('Text'),
    '@/components/common/Icon': { Icon: 'Icon' },
    '@/store/setting/hook': { useSettingValue: key => settings[key] },
    '@/store/theme/hook': { useTheme: () => ({ 'c-primary-font': '#616df0', 'c-font': '#121212', 'c-primary-input-background': '#eee' }) },
    '@/core/common': { updateSetting: change => Object.assign(settings, change) },
    '@/core/music/utils': { TRY_QUALITYS_LIST: ['flac24bit', 'flac', '320k'] },
    '@/lang': { useI18n: () => key => key },
    '@/utils/tools': { toast: value => notices.push(value) },
    '@/core/lyric': { toggleTranslation: async value => calls.push(['translation', value]), toggleRoma: async value => calls.push(['roma', value]) },
    '../../components/SubTitle': defaultModule('SubTitle'),
  }
  const runtime = { global: { app_event: { on(k, f) { events[k] = f }, off(k) { delete events[k] } } } }
  const views = new Map()
  function view(name) {
    if (!views.has(name)) views.set(name, load(player + name + '.tsx', modules, runtime).default)
    return instance(views.get(name))
  }
  const native = { mode: 'off', status: 'off', curve: '0,0,0,0,0,0,0,0,0,0', savedCurve: '', bands: 0 }
  function bridge(mode) {
    if (mode !== 'status') {
      if (mode.startsWith('custom:')) {
        native.mode = 'custom'
        native.curve = native.savedCurve = mode.slice(7)
      } else {
        native.mode = mode
        native.curve = mode === 'rock' ? '2,3,2,0,-1,0,1,2,2,1' : '0,0,0,0,0,0,0,0,0,0'
      }
      native.status = mode === 'off' ? 'off' : 'pending'
    }
    return { ...native }
  }
  return { view, instance, calls, settings, notices, native, events }
}

function elements(node) {
  if (!node || typeof node !== 'object') return []
  if (Array.isArray(node)) return node.flatMap(elements)
  return [node, ...elements(node.props.children)]
}
function byRole(tree, role) {
  return elements(tree).filter(item => item.props.accessibilityRole === role)
}
function label(tree, name) {
  const target = elements(tree).find(node => node.props.accessibilityLabel === name)
  assert.ok(target, 'Expected control: ' + name)
  return target
}
function caption(tree, text) {
  const target = elements(tree).find(item => item.type === 'Pressable' && elements(item).some(el => el.type === 'Text' && el.props.children === text))
  assert.ok(target, 'Expected label: ' + text)
  return target
}
function press(node) {
  assert.ok(!node.props.disabled)
  node.props.onPress()
}
async function expand(fx) {
  fx.render()
  await tick()
  press(byRole(fx.render(), 'button')[0])
  fx.render()
  await tick()
  return fx.render()
}

test('both Settings and player expose the same equalizer; 14 profiles plus bypass reach native names', async() => {
  for (const entry of ['src/screens/Home/Views/Setting/Vertical/Main.tsx', player + 'index.tsx', 'src/screens/PlayDetail/components/SettingPopup/index.tsx']) {
    const code = fs.readFileSync(entry, 'utf8')
    assert.equal(code.match(/<AudioEffects\b/g)?.length, 1)
  }
  const f = fixture()
  const tab = f.view('AudioEffects')
  const popup = f.view('AudioEffects')
  const tree = await expand(tab)
  await expand(popup)
  const all = byRole(tree, 'radio')
  assert.equal(all.length, 15)
  assert.equal(all.filter(node => node.props.accessibilityState.checked).length, 1)
  const source = fs.readFileSync('android/sonar-eq/SonarPlaybackEq.java', 'utf8')
  const known = [...source.matchAll(/case "([a-z]+)": return new int/g)].map(m => m[1])
  assert.equal(known.length, 15)
  for (const [index, expected] of known.entries()) {
    const previous = f.calls.length
    press(byRole(tab.render(), 'radio')[index])
    await tick()
    assert.deepEqual(f.calls.slice(previous), [expected, 'status'])
    assert.equal(byRole(popup.render(), 'radio')[index].props.accessibilityState.checked, true)
  }
  f.native.status = 'offload'
  f.events.play()
  await tick()
  assert.ok(byRole(popup.render(), 'radio').slice(1).every(r => r.props.disabled))
  assert.equal(byRole(popup.render(), 'radio')[0].props.disabled, false)
  popup.dispose()
  tab.dispose()
})

test('10-band custom editor stages edits, clamps gain, saves, and can restore a personal curve after preset changes', async() => {
  const f = fixture()
  const tab = f.view('AudioEffects')
  const tree = await expand(tab)
  press(label(tree, '摇滚'))
  await tick()
  press(caption(tab.render(), '自定义均衡器'))
  assert.equal(byRole(tab.render(), 'radio').length, 0)
  const target = elements(tab.render()).find(node => typeof node.type === 'function' && node.props.initial)
  const editor = f.instance(target.type, target.props)
  assert.equal(byRole(editor.render(), 'adjustable').length, 10)
  assert.equal(label(editor.render(), '31 Hz').props.accessibilityValue.now, 2)
  const start = f.calls.length
  press(label(editor.render(), '31 Hz'))
  for (let i = 0; i < 4; i++) press(label(editor.render(), '提高 31 Hz'))
  assert.equal(label(editor.render(), '提高 31 Hz').props.disabled, true)
  for (let i = 0; i < 9; i++) label(editor.render(), '16k Hz').props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } })
  assert.equal(label(editor.render(), '16k Hz').props.accessibilityValue.now, -6)
  assert.equal(f.calls.length, start)
  press(caption(editor.render(), '保存并应用'))
  await tick()
  const expected = 'custom:6,3,2,0,-1,0,1,2,2,-6'
  assert.equal(f.calls.at(-1), expected)
  press(label(tab.render(), '原声'))
  await tick()
  press(caption(tab.render(), '我的曲线'))
  await tick()
  assert.equal(f.calls.at(-1), expected)
  editor.dispose()
  tab.dispose()
})

test('secondary options stay collapsed, lyric toggles apply, and cache changes are persisted by key', () => {
  const f = fixture()
  const options = f.view('PlaybackOptions')
  const toggles = tree => elements(tree).filter(node => node.props.setting).map(node => f.instance(node.type, node.props).render())
  const visible = toggles(options.render())
  assert.equal(visible.length, 3)
  visible.forEach(press)
  assert.deepEqual(f.calls, [['translation', true], ['roma', true]])
  assert.equal(f.settings['player.isSavePlayTime'], true)
  press(label(options.render(), '更多播放设置'))
  const more = options.render()
  assert.equal(toggles(more).length, 7)
  const list = byRole(more, 'radio')
  assert.equal(list.filter(r => r.props.accessibilityState.checked)[0].props.accessibilityLabel, '768 MiB')
  press(label(more, '512 MiB'))
  assert.equal(f.settings['player.cacheSize'], '512')
  assert.deepEqual(f.notices, ['setting_play_cache_size_save_tip'])
  assert.equal(f.settings['player.startupAutoPlay'], undefined)
  assert.equal(f.settings['player.isEnableAudioOffload'], undefined)
})

test('quality selectors preserve the existing four priorities and never claim the stream has switched', () => {
  for (const lang of ['zh_cn', 'zh_tw', 'en_us']) {
    const f = fixture(lang)
    const quality = f.view('PlayHighQuality')
    press(byRole(quality.render(), 'button')[0])
    const priorities = byRole(quality.render(), 'radio')
    assert.equal(priorities.length, 4)
    press(priorities[3])
    assert.equal(f.settings['player.playQuality'], 'flac24bit')
    assert.equal(byRole(quality.render(), 'radio').length, 0)
  }
})
