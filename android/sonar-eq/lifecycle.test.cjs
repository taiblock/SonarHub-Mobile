const { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const proof = mkdtempSync(path.join(tmpdir(), 'sonar-eq-test-'))
const pkg = 'com.guichaguri.trackplayer.service.player'
const source = {
  'android/content/SharedPreferences.java': `package android.content;
    public interface SharedPreferences {
      String getString(String k, String d);
      Editor edit();
      interface Editor { Editor putString(String k, String v); void apply(); }
    }`,
  'android/content/Context.java': `package android.content;
    public class Context {
      public static final int MODE_PRIVATE=0;
      private String value;
      public SharedPreferences getSharedPreferences(String s, int n) {
        return new SharedPreferences() {
          public String getString(String k, String d) { return value == null ? d : value; }
          public Editor edit() { return new Editor() {
            public Editor putString(String k, String v) { value = v; return this; }
            public void apply() {}
          }; }
        };
      }
    }`,
  'android/media/audiofx/Equalizer.java': `package android.media.audiofx;
    public final class Equalizer {
      public static final int SUCCESS=0;
      public static int constructs, releases, session;
      public static boolean supported=true, ownsEngine=true, works=true;
      public static short[] levels = new short[3];
      private boolean enabled;
      public Equalizer(int priority, int id) {
        if (id <= 0) throw new AssertionError("global or invalid session");
        constructs++; session=id;
        if(!supported) throw new UnsupportedOperationException();
      }
      public short getNumberOfBands() { return 3; }
      public short[] getBandLevelRange() { return new short[] {-250, 250}; }
      public int getCenterFreq(short i) { return new int[] {100000,1000000,8000000}[i]; }
      public void setBandLevel(short i, short v) { levels[i]=v; }
      public boolean hasControl() { return ownsEngine; }
      public int setEnabled(boolean on) { enabled=on && works; return works ? SUCCESS : -1; }
      public boolean getEnabled() { return enabled; }
      public void release() { enabled=false; releases++; }
    }`,
  'SonarPlaybackEq.java': readFileSync(path.join(__dirname, 'SonarPlaybackEq.java'), 'utf8'),
  'Smoke.java': `package ${pkg};
    import android.content.Context;
    import android.media.audiofx.Equalizer;
    import java.util.Arrays;
    public class Smoke {
      static void eq(Object a,Object b) { if(!a.equals(b)) throw new AssertionError(a + " != " + b); }
      public static void main(String[] args) {
        Context context=new Context();
        SonarPlaybackEq eq=new SonarPlaybackEq(context);
        eq(eq.refresh(23,true,false),"off");
        eq.request("bass");
        eq(eq.refresh(0,true,false),"pending");
        eq(eq.refresh(-1,true,false),"pending");
        eq(eq.refresh(23,false,false),"pending");
        eq(eq.refresh(23,true,true),"offload");
        eq(Equalizer.constructs,0);
        eq(eq.refresh(23,true,false),"active");
        eq(Equalizer.session,23);
        eq(Arrays.toString(Equalizer.levels),"[0, -250, -250]");
        eq(eq.refresh(23,true,false),"active");
        eq(Equalizer.constructs,1);
        eq(eq.refresh(26,true,false),"active");
        eq(Equalizer.session,26);
        eq(Equalizer.releases,1);
        eq.request("voice");
        eq(Equalizer.releases,2);
        eq(eq.refresh(26,true,false),"active");
        eq(Arrays.toString(Equalizer.levels),"[-250, 0, -250]");
        eq(eq.refresh(26,true,true),"offload");
        eq(Equalizer.releases,3);
        Equalizer.supported=false;
        eq(eq.refresh(26,true,false),"unavailable");
        Equalizer.supported=true;
        Equalizer.ownsEngine=false;
        eq(eq.refresh(26,true,false),"unavailable");
        eq(Equalizer.releases,4);
        Equalizer.ownsEngine=true;
        Equalizer.works=false;
        eq(eq.refresh(26,true,false),"unavailable");
        eq(Equalizer.releases,5);
        Equalizer.works=true;
        eq(new SonarPlaybackEq(context).requested(),"voice");
        eq.request("off");
        eq(eq.refresh(26,true,false),"off");
        eq(new SonarPlaybackEq(context).requested(),"off");
        try { eq.request("bad"); throw new AssertionError("invalid preset accepted"); }
        catch(IllegalArgumentException expected) { }
        eq(eq.requested(),"off");
        System.out.println("EQ lifecycle: off, positive-session-only, ready gate, offload gate, idempotency, session change, preset clamp, unsupported hardware, control loss, enable failure, persistence and invalid preset passed");
      }
    }`,
}
try {
  for (const [file, content] of Object.entries(source)) {
    const dest = path.join(proof, file)
    mkdirSync(path.dirname(dest), { recursive: true })
    writeFileSync(dest, content)
  }
  const javac = process.argv[2] ?? 'javac'
  const java = process.argv[3] ?? 'java'
  execFileSync(javac, ['-encoding','UTF-8','-d',proof,...Object.keys(source)], { cwd: proof, stdio: 'inherit' })
  execFileSync(java, ['-cp',proof,`${pkg}.Smoke`], { cwd: proof, stdio: 'inherit' })
} finally {
  // mkdtemp returned an isolated child of the system temp directory, created above.
  if (path.dirname(path.resolve(proof)).toLowerCase() === path.resolve(tmpdir()).toLowerCase() && path.basename(proof).startsWith('sonar-eq-test-')) {
    rmSync(proof, { recursive: true, force: true })
  }
}
