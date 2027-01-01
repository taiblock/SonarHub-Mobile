// Offline check for a freshly extracted Sonar Hub Android source release.
// No dependencies; verify the SHA-256 of the ZIP independently as well.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const root = path.resolve(__dirname, '..')
const manifest = 'SOURCE-FILES.sha256'
const read = file => fs.readFileSync(path.join(root, file))
const sha = data => crypto.createHash('sha256').update(data).digest('hex')
const forbidden = /(?:^|\/)(?:\.git|\.github|\.env[^/]*|node_modules|build(?:-[^/]*)?|\.gradle|\.idea|\.vscode|keystore\.properties|local\.properties|ios|windows|publish|cryptoTest\.ts|temp|cache|__MACOSX)(?:\/|$)|\.(?:apk|aab|keystore|jks|cer|der|p12|pem|pfx|key|mobileprovision|sqlite\d?|log|lockb|tmp|bak|zip|7z|mp3|lrc|m4a|ogg|flac|mp4|mov|exe|dll|aar|so|dex|class|map|bundle)$/i
const forbiddenData = [
  /-----BEGIN (?:[\w ]+ )?PRIVATE KEY-----\s+(?:[A-Za-z0-9+/]\s*){48,}/,
  /(?:ghp_|github_pat_|gho_|ghs_|sk-proj-)[a-zA-Z0-9_-]{24,}/,
  /(?:AKIA|ASIA)[0-9A-Z]{16}/,
  /(?:[A-Za-z]:[\\/]+(?:Users|Agent)[\\/]|\/Users\/[\w.-]+\/)/,
  /https?:\/\/[^/\s:@]+:[^/\s@]+@/i,
  /(?:MUSIC_U|MUSIC_A|__csrf|sessionid)=[a-z0-9_-]{16,}/i,
]
const walk = (d = '') => {
  const names = []
  for (const entry of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
    const file = d + entry.name
    if (!d && entry.name === '.git' && entry.isDirectory()) continue
    assert(!entry.isSymbolicLink(), 'Unexpected link: ' + file)
    const cacheModule = /^android\/app\/src\/main\/java\/cn\/toside\/music\/mobile\/cache(?:\/[A-Za-z]+\.java)?$/.test(file)
    assert(cacheModule || !forbidden.test(file), 'Local or private file: ' + file)
    if (entry.isDirectory()) names.push(...walk(file + '/'))
    else {
      assert(entry.isFile(), 'Unexpected entry: ' + file)
      names.push(file)
    }
  }
  return names
}
const names = walk().filter(f => f !== manifest).sort()
assert.equal(new Set(names.map(f => f.toLowerCase())).size, names.length, 'Case collision')
const records = read(manifest).toString().trim().split(/\r?\n/).map(line => {
  const match = /^([a-f0-9]{64})  (\S(?:.*\S)?)$/.exec(line)
  assert(match, 'Invalid checksum row')
  return [match[2], match[1]]
})
assert.deepEqual(records.map(r => r[0]), names, 'Missing, extra or renamed files')
for (const [file, hash] of records) {
  const data = read(file)
  // Git's canonical blob uses LF; Windows checkout may expand the batch file.
  const digest = file.endsWith('.bat') ? sha(Buffer.from(data.toString().replace(/\r\n/g, '\n'))) : sha(data)
  assert.equal(digest, hash, 'Changed file: ' + file)
  if (!/\.(png|jpg|jar|wav|ttf)$/i.test(file)) {
    const text = data.toString()
    for (const rx of forbiddenData) assert(!rx.test(text), 'Review possible credential or machine path in ' + file)
  }
}
const actual = name => names.filter(f => name.test(f))
assert.deepEqual(actual(/\.wav$/i), ['src/resources/medias/sonar-silence.wav'])
assert.deepEqual(actual(/\.jar$/i), ['android/gradle/wrapper/gradle-wrapper.jar'])
assert.equal(sha(read('android/gradle/wrapper/gradle-wrapper.jar')), 'cb0da6751c2b753a16ac168bb354870ebb1e162e9083f116729cec9c781156b8')
assert.equal(sha(read('android/app/src/main/assets/fonts/MaterialCommunityIcons.ttf')), '9e94d4dbe2e87ea495f0d42d879146bc74c4c4e910776a49154a15eefa37ef59')
assert.deepEqual(actual(/^android\/app\/src\/main\/assets\/.*\.(js|mjs|cjs)$/), ['android/app/src/main/assets/script/user-api-preload.js'])
assert(read('src/resources/medias/sonar-silence.wav').subarray(44).every(b => b === 0))
assert.match(read('src/config/defaultSetting.ts').toString(), /'common\.apiSource': ''/)
assert.match(read('src/utils/musicSdk/api-source-info.ts').toString(), /> = \[\s*\]/)
assert.doesNotMatch(read('android/app/build.gradle').toString(), /debug\.keystore|signingConfig signingConfigs\.debug|keystore\.properties/)
assert.doesNotMatch(read('android/app/src/main/AndroidManifest.xml').toString(), /REQUEST_INSTALL_PACKAGES/)
const settings = 'src/screens/Home/Views/Setting/settings/'
const importer = settings + 'Basic/UserApiEditModal/'
assert.deepEqual(actual(/(?:SourceSubscription\.tsx|subscriptionStore\.ts|icomoon\.ttf|defaultUser\.jpg|infSign\.min\.js|fonts\/selection\.json)$/i), [])
// These exact lines describe endpoints derived from
// an explicit user-entered GitHub repository. They are not preset sources.
// Only one instance of each line is removed from this importer-only scan.
// The all-file credential/path scan above applies even to these source files.
const allowedSourceHints = new Map(Object.entries({
  "sourceCatalog.ts": [
    "const match = /^https:\\/\\/([a-z0-9.-]+)(?::(\\d{1,5}))?\\/([^?]+)(?:\\?.*)?$/i.exec(value)",
    "? 'https://github.com/' + value : value",
    "const match = /^https:\\/\\/github\\.com\\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\\/([A-Za-z0-9_.-]{1,100})\\/?$/.exec(address)",
    "return row ? { repository: 'https://github.com/' + row.root, branch: row.ref, directory: row.subdir } : null",
    "return { root, ref, subdir, api: 'https://api.github.com/repos/' + root + '/contents' + (subdir ? '/' + subdir : '') + '?ref=' + encodeURIComponent(ref) }",
    "found.set(path, { name: entry.name, url: 'https://raw.githubusercontent.com/' + request.root + '/refs/heads/' + request.ref + '/' + path })"
  ]
}))
const blockedSourceHint = /https?:[\\\/]+|discoverSources|DEFAULT_(?:REPO|DIRS)|gh-?proxy/i
for (const file of names.filter(name => name.startsWith(importer))) {
  const expected = allowedSourceHints.get(file.slice(importer.length)) || []
  const lines = read(file).toString().split(/\r?\n/).map(line => line.trim())
  for (const hint of expected) {
    const index = lines.indexOf(hint)
    assert(index >= 0, 'Changed audited source hint in ' + file)
    lines.splice(index, 1)
  }
  assert(!blockedSourceHint.test(lines.join('\n')), 'Unexpected embedded source hint in ' + file)
}
assert.deepEqual(read(settings + 'AppReleases.tsx').toString().match(/https?:\/\/[^\s'"]+/g), ['https://github.com/taiblock/SonarHub-Mobile/releases'])
assert.doesNotMatch(read('src/core/init/userApi/index.ts').toString(), /openUrl\(|Linking\.openURL|updateUrl\b/)
for (const [asset, text] of [['LICENSE.txt', 'LICENSE'], ['NOTICE.txt', 'NOTICE'], ['UPSTREAM-TERMS.txt', 'docs/UPSTREAM-TERMS.md'], ['simplify-chinese.txt', 'src/utils/simplify-chinese-main/LICENSE.md'], ['react-native-vector-icons.txt', 'docs/licenses/react-native-vector-icons.txt']]) {
  assert.equal(read('android/app/src/main/assets/notices/' + asset).toString(), read(text).toString(), 'Missing or stale APK notice: ' + asset)
}
for (const file of ['LICENSE', 'NOTICE', 'docs/UPSTREAM-TERMS.md', 'docs/FILE-CHANGES.md', 'src/core/sourcePages.ts', 'src/core/albumQueue.ts', 'src/core/discoveryPlayback.ts', 'android/sonar-eq/patch.cjs']) assert(names.includes(file), 'Missing: ' + file)
for (const f of ['android/sonar-metadata/java/dev/sonar/hub/metadata/AtomNode.java', 'android/sonar-metadata/java/dev/sonar/hub/metadata/AtomIndex.java', 'android/sonar-metadata/tests/MetadataRoundTrip.java', 'docs/METADATA.md', 'android/app/src/main/assets/notices/runtime-licenses.txt', 'android/app/src/main/assets/notices/runtime-components.txt']) assert(names.includes(f), 'Missing: ' + f)
assert.deepEqual(actual(/(?:\/org\/jaudiotagger\/(?:utils\/tree\/|StandardCharsets\.java)|\/DefaultMutableTreeNode\.java|\/DefaultTreeModel\.java)/), [])
assert.match(read('android/build.gradle').toString(), /exclude 'org\/jaudiotagger\/utils\/tree\/\*\*', 'org\/jaudiotagger\/StandardCharsets\.java'/)
assert.match(read('android/app/src/main/assets/notices/runtime-components.txt').toString(), /LGPL 2\.1 or later/)
console.log('Verified ' + names.length + ' files. No changes or unexpected files detected.')
