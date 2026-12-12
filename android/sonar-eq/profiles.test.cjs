// Verifies the exact V3 bridge bodies and EQ class, with a deterministic fake Android effect.
// No audio output, device, user media, or global session is used.
const { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')
const target = 'com.guichaguri.trackplayer.service.player'
const moduleRoot = path.resolve(__dirname, '../../node_modules/react-native-track-player/android/src/main/java/com/guichaguri/trackplayer')
const read = file => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const local = read(path.join(moduleRoot, 'service/player/LocalPlayback.java'))
const moduleSource = read(path.join(moduleRoot, 'module/MusicModule.java'))
const binder = read(path.join(moduleRoot, 'service/MusicBinder.java'))
const shell = read(path.join(__dirname, 'SonarPlaybackEq.java'))
assert.equal(read(path.join(moduleRoot, 'service/player/SonarPlaybackEq.java')), shell, 'run patch.cjs --ensure first')
assert.match(moduleSource, /LocalPlayback.sonarEqBeforePlay\(getReactApplicationContext\(\), mode, promise\)/)
assert.match(binder, /LocalPlayback.sonarEqBeforePlay\(service, mode, promise\)/)
assert.match(local, /playbackEq\.refresh\(player\.getAudioSessionId\(\), player\.getPlaybackState\(\) == Player.STATE_READY, offload\)/)
const start = local.indexOf('    public static void sonarEqBeforePlay')
const end = local.indexOf('    @Override\n    public void destroy()', start)
assert.ok(start > 0 && end > start)
const source = {
  'android/content/SharedPreferences.java': `package android.content;
    public interface SharedPreferences {
      String getString(String k, String d);
      Editor edit();
      interface Editor { Editor putString(String k, String v); void apply(); }
    }`,
  'android/content/Context.java': `package android.content;
    import java.util.HashMap;
    public class Context {
      public static final int MODE_PRIVATE=0;
      public HashMap<String, String> values=new HashMap<>();
      public SharedPreferences getSharedPreferences(String s, int n) {
        return new SharedPreferences() {
          public String getString(String k, String d) { return values.getOrDefault(k, d); }
          public Editor edit() { return new Editor() {
            public Editor putString(String k, String v) { values.put(k, v); return this; }
            public void apply() {}
          }; }
        };
      }
    }`,
  'android/media/audiofx/Equalizer.java': `package android.media.audiofx;
    public final class Equalizer {
      public static final int SUCCESS=0;
      public static int constructs, releases;
      public static int[] frequencies={31000,62000,125000,250000,500000,1000000,2000000,4000000,8000000,16000000};
      public static short[] levels;
      public static short minimum = -1500;
      public Equalizer(int priority,int session) {
        if(session <= 0) throw new AssertionError("global session");
        levels=new short[frequencies.length]; constructs++;
      }
      public short getNumberOfBands(){ return (short) frequencies.length; }
      public short[] getBandLevelRange(){ return new short[]{minimum,1500}; }
      public int getCenterFreq(short band){ return frequencies[band]; }
      public boolean hasControl(){ return true; }
      public void setBandLevel(short band,short value) {
        if(value < minimum || value > 0) throw new AssertionError("out of range or positive gain: " + value);
        levels[band]=value;
      }
      public int setEnabled(boolean on){ return SUCCESS; }
      public boolean getEnabled(){ return true; }
      public void release(){ releases++; }
    }`,
  'com/facebook/react/bridge/WritableMap.java': `package com.facebook.react.bridge;
    public class WritableMap extends java.util.HashMap<String,Object> {
      public void putString(String key,String value) { put(key,value); }
      public void putInt(String key,int value) { put(key,value); }
    }`,
  'com/facebook/react/bridge/Arguments.java': `package com.facebook.react.bridge;
    public class Arguments { public static WritableMap createMap(){ return new WritableMap(); } }`,
  'SonarPlaybackEq.java': shell,
  'LocalPlayback.java': `package ${target};
    import android.content.Context;
    import com.facebook.react.bridge.WritableMap;
    class Promise {
      WritableMap value;
      String error;
      void resolve(WritableMap v){ value=v; }
      void reject(String e,Throwable x){ error=e; }
    }
    class LocalPlayback {
      final SonarPlaybackEq playbackEq;
      boolean offload;
      LocalPlayback(Context context){ playbackEq=new SonarPlaybackEq(context); }
      String refreshSonarEq(){ return playbackEq.refresh(21,true,offload); }
      ${local.slice(start, end)}
    }`,
  'CheckProfiles.java': `package ${target};
    import android.content.Context;
    import android.media.audiofx.Equalizer;
    import java.util.Arrays;
    import java.util.HashSet;
    import com.facebook.react.bridge.WritableMap;
    public class CheckProfiles {
      static void eq(Object observed,Object expected) {
        if(!expected.equals(observed)) throw new AssertionError(observed + " != " + expected);
      }
      static WritableMap call(LocalPlayback player, String mode){
        Promise p = new Promise();
        player.sonarPlaybackEq(mode,p);
        if(p.error!=null) throw new AssertionError(p.error);
        return p.value;
      }
      public static void main(String[] argv) {
        Context c = new Context();
        LocalPlayback early=new LocalPlayback(c);
        Promise idle = new Promise();
        LocalPlayback.sonarEqBeforePlay(c,"night",idle);
        eq(idle.value.get("status"),"pending"); eq(idle.value.get("bands"),0);
        eq(Equalizer.constructs,0);
        eq(call(early,"status").get("mode"),"night"); // player created before preference
        String[] names={"bass","voice","pop","rock","electronic","jazz","classical","acoustic",
                        "headphones","commute","night","speaker","soft","dance"};
        HashSet<String> results=new HashSet<>();
        for(String mode:names) {
          WritableMap r=call(early,mode);
          eq(r.get("mode"),mode); eq(r.get("status"),"active"); eq(r.get("bands"),10);
          eq(((String)r.get("curve")).split(",").length,10);
          results.add(Arrays.toString(Equalizer.levels));
        }
        eq(results.size(),names.length);
        String curve="-6,6,0,0,0,0,0,0,0,0";
        Equalizer.frequencies=new int[]{15000,31000,43840,62000,125000,22000000};
        WritableMap saved=call(early,"custom:"+curve);
        eq(saved.get("mode"),"custom"); eq(saved.get("curve"),curve); eq(saved.get("savedCurve"),curve); eq(saved.get("bands"),6);
        eq(Arrays.toString(Equalizer.levels),"[-1200, -1200, -600, 0, -600, -600]");
        eq(call(early,"off").get("bands"),0);
        eq(call(early,"off").get("savedCurve"),curve);
        eq(Equalizer.constructs,Equalizer.releases);
        LocalPlayback reboot = new LocalPlayback(c);
        eq(call(reboot,"status").get("savedCurve"),curve);
        eq(call(reboot,"status").get("mode"),"off");
        Equalizer.minimum=-180;
        eq(call(reboot,"custom:"+curve).get("status"),"active");
        eq(Arrays.toString(Equalizer.levels),"[-180, -180, -180, 0, -180, -180]");
        reboot.offload=true;
        eq(call(reboot,"status").get("status"),"offload");
        eq(Equalizer.constructs,Equalizer.releases);
        reboot.offload=false;
        for(String s:new String[]{"custom:1", "custom:1,2,3,4,5,6,7,8,9,0","custom:0,0,0,0,0,-7,0,0,0,0",
            "custom:0,0,0,0,0,0,0,0,0,0,0","custom:0,0,0,0,0,0,0,0,0,0.1","custom:0,0,0,0,0,0,0,0,0, ",
            "custom:0,0,0,0,0,0,0,0,0,","other",null}) {
          Promise bad=new Promise();
          reboot.sonarPlaybackEq(s,bad);
          eq(bad.error,"eq_invalid_preset");
          eq(c.values.get("mode"),"custom:"+curve);
        }
        Equalizer.frequencies=new int[]{0,10000};
        eq(call(reboot,"status").get("status"),"unavailable");
        Equalizer.frequencies=new int[]{31000,62000};
        Equalizer.minimum=1;
        eq(call(reboot,"status").get("status"),"unavailable");
        eq(Equalizer.constructs,Equalizer.releases);
        c.values.put("mode","corrupted"); c.values.put("custom","custom:abc");
        WritableMap safe=call(new LocalPlayback(c),"status");
        eq(safe.get("mode"),"off"); eq(safe.get("savedCurve"),"");
        System.out.println("14 distinct profiles, bridge, pre-play persistence race, mHz log interpolation, bounds, saved custom recall, 9 rejected inputs, offload & corrupt defaults passed.");
      }
    }`,
}
const proof = mkdtempSync(path.join(tmpdir(), 'sonar-profiles-'))
try {
  for (const [file, content] of Object.entries(source)) {
    const dest = path.join(proof, file)
    mkdirSync(path.dirname(dest), { recursive: true })
    writeFileSync(dest, content)
  }
  const javac = process.argv[2] ?? 'javac'
  const java = process.argv[3] ?? 'java'
  const sdk = process.argv[4]
  if (sdk) {
    const out = path.join(proof, 'android-compile')
    mkdirSync(out)
    execFileSync(javac, ['-encoding', 'UTF-8', '-cp', sdk, '-d', out, path.join(__dirname, 'SonarPlaybackEq.java')], { cwd: proof, stdio: 'inherit' })
    console.log('EQ compiled against Android SDK:', sdk)
  }
  execFileSync(javac, ['-encoding','UTF-8','-d',proof,...Object.keys(source)], { cwd: proof, stdio: 'inherit' })
  execFileSync(java, ['-cp',proof,`${target}.CheckProfiles`], { cwd: proof, stdio: 'inherit' })
} finally {
  if (path.dirname(path.resolve(proof)).toLowerCase() === path.resolve(tmpdir()).toLowerCase() && path.basename(proof).startsWith('sonar-profiles-')) {
    rmSync(proof, { recursive: true, force: true })
  }
}
