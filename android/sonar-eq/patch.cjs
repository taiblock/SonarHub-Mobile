const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const argv = process.argv.slice(2)
const base = path.resolve(argv.find(arg => !arg.startsWith('--')) ?? path.join(__dirname, '../../node_modules/react-native-track-player/android/src/main/java/com/guichaguri/trackplayer'))
const check = argv.includes('--check')
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const replace = (s, anchor, target) => {
  if (s.split(anchor).length !== 2) throw Error('Audio effects patch anchor changed')
  return s.replace(anchor, () => target)
}
const changes = [
  ['module/MusicModule.java', '4ba16643aaebba25add01c70afd8bd3de1d055358433a32c9c3001e6c1c89d47',
    source => replace(source, '    /* ****************************** API ****************************** */', `    @ReactMethod
    public void sonarPlaybackEq(String mode, Promise promise) {
        // Do not start an audio manager from the settings screen.
        final MusicBinder current = binder;
        if (current == null) {
            promise.reject("eq_player_not_ready", "Playback has not been initialized");
            return;
        }
        current.post(() -> {
            if (binder != current) {
                promise.reject("eq_player_not_ready", "Playback session changed");
                return;
            }
            current.sonarPlaybackEq(mode, promise);
        });
    }

    /* ****************************** API ****************************** */`)],
  ['service/MusicBinder.java', 'ae6058ad01dfa2bf654f371abb923f2fd565545c63d71a1de20adde1647d94bf',
    source => replace(source, '    public void setupPlayer(Bundle bundle, Promise promise) {', `    public void sonarPlaybackEq(String mode, Promise promise) {
        ExoPlayback playback = manager.getPlayback();
        if (!(playback instanceof com.guichaguri.trackplayer.service.player.LocalPlayback)) {
            promise.reject("eq_player_not_ready", "Local playback has not been initialized");
            return;
        }
        ((com.guichaguri.trackplayer.service.player.LocalPlayback) playback).sonarPlaybackEq(mode, promise);
    }

    public void setupPlayer(Bundle bundle, Promise promise) {`)],
  ['service/player/LocalPlayback.java', 'c177aac82246194e22a0d9aa8ce9704fed49210847bad8a87e1c44a12b0572c2',
    source => {
      source = replace(source, '    private final long cacheMaxSize;', `    private final long cacheMaxSize;
    private final SonarPlaybackEq playbackEq;`)
      source = replace(source, '        this.cacheMaxSize = maxCacheSize;', `        this.cacheMaxSize = maxCacheSize;
        this.playbackEq = new SonarPlaybackEq(context);`)
      source = replace(source, '        super.onPlaybackStateChanged(playbackState);', `        refreshSonarEq();
        super.onPlaybackStateChanged(playbackState);`)
      return replace(source, '    @Override\n    public void destroy() {\n        super.destroy();', `    private String refreshSonarEq() {
        boolean offload = player.getTrackSelectionParameters().audioOffloadPreferences.audioOffloadMode
                != androidx.media3.common.TrackSelectionParameters.AudioOffloadPreferences.AUDIO_OFFLOAD_MODE_DISABLED;
        return playbackEq.refresh(player.getAudioSessionId(), player.getPlaybackState() == Player.STATE_READY, offload);
    }

    @Override
    public void onAudioSessionIdChanged(int audioSessionId) {
        playbackEq.release();
        refreshSonarEq();
    }

    public void sonarPlaybackEq(String mode, Promise promise) {
        try {
            if (!"status".equals(mode)) playbackEq.request(mode);
            String status = refreshSonarEq();
            com.facebook.react.bridge.WritableMap result = com.facebook.react.bridge.Arguments.createMap();
            result.putString("mode", playbackEq.requested());
            result.putString("status", status);
            promise.resolve(result);
        } catch (IllegalArgumentException invalid) {
            promise.reject("eq_invalid_preset", invalid);
        }
    }

    @Override
    public void destroy() {
        playbackEq.release();
        super.destroy();`)
    }],
]
const sha = content => crypto.createHash('sha256').update(content).digest('hex')
const v1 = [
  '975b5380971e442e4bd4ba1de94676c7ddd83075eb01bf702316f2e3c8e04cfd',
  '5e7d8daac61a4b18771449637b38b6c69d1cc557ad50ae6240cb00e03dd2055a',
  '9d8204b12b4cc35337c6381c8892e45f537ddb245363e90f5dfac2d847b16b2a',
  '11aee19b0a31b5e7c8bf2359abd98a5354f1c92b39e7ecccec534dda6c87ac03',
]
const v2 = ['bf82255bc4fd9be2b0fe33656039ea321a69f897b71f7e82a33b939f2d999b58', 'e0bf2dafcfdeeed36f711747d3ee3ea9cfe83d4b41ba10963505f5d170827a99', '4da3a4f6aa118c3de07333ac7a820f7579956710b1880e6800c9c49f00530468', v1[3]]
const harden = [
  s => replace(s, '        current.post(() -> {\n            if (binder != current)', '        current.postSonarPlaybackEq(() -> {\n            if (binder != current)')
    .replace('            current.sonarPlaybackEq(mode, promise);\n        });', '            current.sonarPlaybackEq(mode, promise);\n        }, promise);'),
  s => replace(s, '    public void sonarPlaybackEq(String mode, Promise promise) {', `    public void postSonarPlaybackEq(Runnable work, Promise promise) {
        final android.os.Handler active = service.handler;
        if (active == null || manager == null || !active.post(() -> {
            if (service.handler != active || service.manager != manager) {
                promise.reject("eq_player_not_ready", "Playback service was replaced");
                return;
            }
            work.run();
        })) promise.reject("eq_player_not_ready", "Playback service is not running");
    }

    public void sonarPlaybackEq(String mode, Promise promise) {`),
  s => {
    s = replace(s, '    private final SonarPlaybackEq playbackEq;', '    private final SonarPlaybackEq playbackEq;\n    private boolean playbackEqDestroyed;')
    s = replace(s, '    private String refreshSonarEq() {', '    private String refreshSonarEq() {\n        if (playbackEq == null || playbackEqDestroyed) return "pending";')
    s = replace(s, '    public void onAudioSessionIdChanged(int audioSessionId) {', '    public void onAudioSessionIdChanged(int audioSessionId) {\n        if (playbackEq == null || playbackEqDestroyed) return;')
    return replace(s, '    public void destroy() {\n        playbackEq.release();', '    public void destroy() {\n        playbackEqDestroyed = true;\n        playbackEq.release();')
  },
  s => s,
]

const targets = [...changes.map(([file]) => file), 'service/player/SonarPlaybackEq.java'].map(file => path.join(base, file))
const current = targets.map(dest => fs.existsSync(dest) ? read(dest) : null)
const fingerprints = current.map(s => s == null ? null : sha(s))
const baseline = [...changes.map(([, known]) => known), null]
const known = version => version.every((fingerprint, i) => fingerprint === fingerprints[i])
const upgrade = [
  s => replace(s, '            promise.reject("eq_player_not_ready", "Playback has not been initialized");',
    '            com.guichaguri.trackplayer.service.player.LocalPlayback.sonarEqBeforePlay(getReactApplicationContext(), mode, promise);'),
  s => replace(s, '            promise.reject("eq_player_not_ready", "Local playback has not been initialized");',
    '            com.guichaguri.trackplayer.service.player.LocalPlayback.sonarEqBeforePlay(service, mode, promise);'),
  s => {
    s = replace(s, '    public void sonarPlaybackEq(String mode, Promise promise) {', `    // Persist user intent without starting a service, requesting permission, or attaching an effect.
    public static void sonarEqBeforePlay(Context context, String mode, Promise promise) {
        try {
            SonarPlaybackEq pending = new SonarPlaybackEq(context);
            if (!"status".equals(mode)) pending.request(mode);
            resolveSonarEq(pending, pending.refresh(0, false, false), promise);
        } catch (IllegalArgumentException invalid) {
            promise.reject("eq_invalid_preset", invalid);
        }
    }

    private static void resolveSonarEq(SonarPlaybackEq eq, String status, Promise promise) {
        com.facebook.react.bridge.WritableMap result = com.facebook.react.bridge.Arguments.createMap();
        result.putString("mode", eq.requested());
        result.putString("status", status);
        result.putString("curve", eq.curve());
        result.putString("savedCurve", eq.savedCurve());
        result.putInt("bands", eq.attachedBands());
        promise.resolve(result);
    }

    public void sonarPlaybackEq(String mode, Promise promise) {`)
    return replace(s, `            String status = refreshSonarEq();
            com.facebook.react.bridge.WritableMap result = com.facebook.react.bridge.Arguments.createMap();
            result.putString("mode", playbackEq.requested());
            result.putString("status", status);
            promise.resolve(result);`, '            resolveSonarEq(playbackEq, refreshSonarEq(), promise);')
  },
]
const v3 = ['74eac107f44602c698972e21430ebbdb818f685a0f4a9018b49527dc9e2b6152','c549b5301d9019f8487e58492c4cec0dd6204629d51725805704efe1ec65c284','511d1d29c06e4092d435168a5d7a84a2fd97499dfff16979d374f4f8efa18345','6a353789f59e0bd1c41588e3651aae495c06a0831c7b933e8b6649ed404037d9']
const sourceEq = read(path.join(__dirname, 'SonarPlaybackEq.java'))
if (sha(sourceEq) !== v3[3]) throw Error('Reviewed SonarPlaybackEq.java fingerprint changed')
const version = known(baseline) ? 'baseline' : known(v1) ? 'v1' : known(v2) ? 'v2' : known(v3) ? 'v3' : null
if (!version) throw Error('TrackPlayer EQ inputs are partial, modified or from another revision; reinstall locked dependencies')
if (version === 'v3') {
  console.log('TrackPlayer EQ already at exact v3 (no writes)')
} else {
  // The old EQ class is superseded wholesale. Verify every old dependency before upgrading.
  let sources = current.slice(0, 3)
  if (version === 'baseline') {
    sources = changes.map(([, , transform], i) => transform(sources[i]))
    if (!sources.every((s, i) => sha(s) === v1[i])) throw Error('TrackPlayer EQ v1 expected outputs did not match')
  }
  if (version !== 'v2') {
    sources = sources.map((s, i) => harden[i](s))
    if (!sources.every((s, i) => sha(s) === v2[i])) throw Error('TrackPlayer EQ v2 expected outputs did not match')
  }
  const desired = [...sources.map((s, i) => upgrade[i](s)), sourceEq]
  if (!desired.every((s, i) => sha(s) === v3[i])) throw Error('TrackPlayer EQ v3 expected outputs did not match')
  if (!check) targets.forEach((dest, i) => { if (desired[i] !== current[i]) fs.writeFileSync(dest, desired[i]) })
  console.log(`TrackPlayer EQ ${version} -> v3 ${check ? '(checked, no writes)' : '(applied)'}`)
}
