// Original Sonar Hub Android release checks. No device, network, or outside scripts.
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { load, defaultModule } = require('./load-source.cjs')
const read = f => readFileSync(f, 'utf8')
const json = f => JSON.parse(read(f))
const res = 'android/app/src/main/res/'

test('Android identity, localization and agreement remain distinct from upstream updates', () => {
  const pkg = json('package.json')
  const lock = json('package-lock.json')
  assert.equal(pkg.name, 'sonar-hub-mobile')
  assert.equal(lock.name, pkg.name)
  assert.equal(lock.packages[''].version, pkg.version)
  assert.equal(json('app.json').displayName, '音枢')
  assert.match(read(res + 'values/strings.xml'), /app_name">音枢</)
  assert.match(read('android/app/build.gradle'), /applicationId "dev\.sonar\.hub\.mobile"/)
  const manifest = read('android/app/src/main/AndroidManifest.xml')
  assert.doesNotMatch(manifest, /REQUEST_INSTALL_PACKAGES/)
  assert.match(manifest, /scheme="lxmusic"/)
  for (const locale of ['zh-cn', 'zh-tw', 'en-us']) {
    const labels = json('src/lang/' + locale + '.json')
    assert.match(labels.sonar_origin, /LX Music Mobile 1\.9\.4/)
    for (const key of ['setting_about', 'notifications_check_tip', 'setting_basic_font_size_preview', 'setting_lyric_desktop_permission_tip']) {
      assert.doesNotMatch(labels[key], /LX Music/i)
      assert.match(labels[key], /音枢|音樞|Sonar Hub/)
    }
    assert(labels.play_source_album && labels.play_detail_queue)
  }
  assert.match(read('src/navigation/components/PactModal.tsx'), /UPSTREAM_TERMS/)
  for (const file of ['src/core/init/index.ts', 'src/navigation/components/PactModal.tsx', 'src/navigation/registerScreens.tsx', 'src/screens/Home/Views/Setting/settings/Version.tsx']) {
    assert.doesNotMatch(read(file), /checkUpdate|downloadUpdate|VersionModal/)
  }
})

test('about and version actions use only the Android release page, never on render', async () => {
  const controls = []; const actions = []
  const jsx = (el, props) => {
    if (typeof el === 'function') return el(props)
    if (props.onPress) controls.push(props)
    return { el, props }
  }
  let offline = false
  const deps = {
    react: { memo: f => f },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { View: 'View', TouchableOpacity: 'Link', StyleSheet: { create: s => s } },
    '../components/Section': defaultModule('Section'),
    '@/components/common/Text': defaultModule('Text'),
    '@/components/common/SonarMark': defaultModule('Mark'),
    '@/store/theme/hook': { useTheme: () => ({}) },
    '@/lang': { useI18n: () => key => key },
    '@/utils/tools': {
      openUrl: async url => { if (offline) throw Error('no browser'); actions.push(url) },
      toast: msg => actions.push(msg),
    },
    '@/core/common': { showPactModal: () => actions.push('terms') },
  }
  const base = 'src/screens/Home/Views/Setting/settings/'
  const releases = 'https://github.com/taiblock/SonarHub-Mobile/releases'
  deps['./AppReleases'] = load(base + 'AppReleases.tsx', deps)
  for (const file of ['About', 'Version']) load(base + file + '.tsx', deps).default()
  assert.deepEqual(actions, [])
  assert.deepEqual(controls.map(x => x.accessibilityRole), ['button', 'link', 'link'])
  for (const item of controls.slice(1)) {
    assert.equal(item.accessibilityHint, releases)
    assert(item.style.minHeight >= 44)
  }
  controls.forEach(x => x.onPress())
  assert.deepEqual(actions, ['terms', releases, releases])
  offline = true
  controls[1].onPress()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(actions, ['terms', releases, releases, 'sonar_release_failed'])
  for (const locale of ['zh-cn', 'zh-tw', 'en-us']) {
    const labels = json('src/lang/' + locale + '.json')
    assert(labels.sonar_releases && labels.sonar_release_failed && labels.sonar_update_policy)
  }
  assert.doesNotMatch(read('src/core/init/userApi/index.ts'), /openUrl\(|Linking\.openURL|updateUrl\b/)
})

test('legacy, adaptive and monochrome icons have valid size and resource references', () => {
  for (const [d, size] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
    const png = round => readFileSync(res + 'mipmap-' + d + '/ic_launcher' + (round ? '_round' : '') + '.png')
    for (const b of [png(true), png(false)]) {
      assert.equal(b.toString('hex', 0, 8), '89504e470d0a1a0a')
      assert.equal(b.readUInt32BE(16), size)
      assert.equal(b.readUInt32BE(20), size)
    }
    assert(!png(true).equals(png(false)))
  }
  for (const kind of ['ic_launcher', 'ic_launcher_round']) {
    for (const sdk of [26, 33]) {
      const xml = read(res + 'mipmap-anydpi-v' + sdk + '/' + kind + '.xml')
      assert.match(xml, /@drawable\/ic_launcher_foreground/)
      assert.equal(xml.includes('@drawable/ic_launcher_mono'), sdk === 33)
    }
  }
  assert.match(read(res + 'drawable/ic_launcher_foreground.xml'), /@drawable\/sonar_launcher_art/)
  assert.match(read(res + 'drawable/ic_launcher_mono.xml'), /@drawable\/sonar_launcher_mono/)
  const mono = readFileSync(res + 'drawable-nodpi/sonar_launcher_mono.png')
  assert.equal(mono.toString('hex', 0, 8), '89504e470d0a1a0a')
  assert.equal(mono.readUInt32BE(16), 432)
  assert.equal(mono.readUInt32BE(20), 432)
  assert.equal(mono[25], 6) // RGBA for Android's monochrome tint mask.
})

test('the player placeholder is exactly two seconds of original zero PCM', () => {
  const wav = readFileSync('src/resources/medias/sonar-silence.wav')
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
  assert.equal(wav.readUInt16LE(20), 1)
  assert.equal(wav.readUInt32LE(40), wav.length - 44)
  assert.equal(wav.readUInt32LE(40) / wav.readUInt32LE(28), 2)
  assert(wav.subarray(44).every(b => b === 0))
})
