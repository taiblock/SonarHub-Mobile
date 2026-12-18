
const test = require('node:test')
const assert = require('node:assert/strict')
const { load, defaultModule, pending, tick } = require('./load-source.cjs')
const parse = load('src/core/authorizedAudioLink.ts', {}).parseAuthorizedAudioLink
const allowed = 'https://files.example.org/music/sample.mp3?key=LOCAL_TEST'

function ui() {
  let index = 0
  const slots = []
  const alerts = []
  const urls = []
  const completes = []
  const jsx = (type, props) => ({ type, props })
  const tree = node => Array.isArray(node) ? node.flatMap(tree) : !node?.props ? [] : [node, ...tree(node.props.children)]
  const screen = load('src/screens/Home/Views/Setting/settings/Other/AuthorizedDownload.tsx', {
    react: {
      memo: f => f,
      useEffect: () => {},
      useRef: value => slots[index++] ?? (slots[index - 1] = { current: value }),
      useState: value => {
        const i = index++
        if (!(i in slots)) slots[i] = value
        return [slots[i], next => { slots[i] = next }]
      },
    },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': {
      View: 'View',
      Alert: { alert(...args) { alerts.push(args) } },
      Linking: { openURL(url) { urls.push(url); const complete = pending(); completes.push(complete); return complete.promise } },
    },
    '../../components/SubTitle': defaultModule('SubTitle'),
    '../../components/Button': defaultModule('Button'),
    '@/components/common/Text': defaultModule('Text'),
    '@/components/common/Input': defaultModule('Input'),
    '@/lang': { useI18n: () => (key, x) => key + (x?.host ? ':' + x.host : '') },
    '@/core/authorizedAudioLink': { parseAuthorizedAudioLink: parse },
  }).default
  const find = type => { index = 0; return tree(screen()).find(n => n.type === type)?.props }
  return {
    alerts, urls, completes, input: () => find('Input'),
    press: () => find('Button').onPress(),
    cancel: n => alerts[n][2][0].onPress?.(),
    confirm: n => alerts[n][2][1].onPress(),
    dismiss: n => alerts[n][3].onDismiss?.(),
  }
}

test('only direct authorized HTTPS audio is accepted; no device or intranet addresses', () => {
  assert.deepEqual(parse(allowed), { url: allowed, host:'files.example.org' })
  // A rejection-only synthetic URL with user info, constructed in the test and never requested.
  const testUserInfo = new URL('https://files.example.org/x.mp3')
  testUserInfo.username = 'u'
  testUserInfo.password = 'p'
  assert.equal(testUserInfo.username + ':' + testUserInfo.password, 'u:p')
  for (const value of ['http://files.example.org/x.mp3',testUserInfo.href,'https://1.2.3.4/x.mp3',
    'https://music.internal/a.mp3','https://files.example.org/x.m3u8','https://files.example.org/x.mp3#z',
    'https://files.example.org/x%q.mp3','https://files.example.org/x.mp3\r\n','https://[::1]/song.mp3']) {
    assert.equal(parse(value), null, value)
  }
})

test('only one confirmation can be opened, and dismiss or cancel never hands off', () => {
  const a = ui()
  a.input().onChangeText(allowed)
  a.press()
  a.press()
  assert.equal(a.alerts.length, 1)
  assert.match(a.alerts[0][1], /files\.example\.org/)
  assert.doesNotMatch(a.alerts[0][1], /LOCAL_TEST/)
  a.cancel(0)
  a.confirm(0)
  assert.deepEqual(a.urls, [])
  a.press()
  a.dismiss(1)
  a.confirm(1)
  assert.deepEqual(a.urls, [])
  assert.equal(a.input().value, allowed)
})

test('failed handoff retains the authorized link and allows a new attempt', async() => {
  const a = ui()
  a.input().onChangeText(allowed)
  a.press()
  a.confirm(0)
  a.confirm(0)
  a.dismiss(0)
  await tick()
  assert.deepEqual(a.urls, [allowed])
  a.completes[0].reject(Error('no browser'))
  await tick()
  assert.equal(a.alerts[1][1], 'authorized_download_failed')
  assert.equal(a.input().value, allowed)
  a.press()
  a.confirm(2)
  await tick()
  a.completes[1].resolve(true)
  await tick()
  assert.deepEqual(a.urls, [allowed, allowed])
  assert.equal(a.input().value, '')
})
