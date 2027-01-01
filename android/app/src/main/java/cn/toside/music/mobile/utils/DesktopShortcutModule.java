package cn.toside.music.mobile.utils;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.SystemClock;

import cn.toside.music.mobile.MainActivity;
import cn.toside.music.mobile.R;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.UiThreadUtil;

import java.util.Collections;
import java.util.Locale;
import java.util.regex.Pattern;

/** Optional pinned launcher shortcut. Never changes the app's launcher or the current icon setting. */
public final class DesktopShortcutModule extends ReactContextBaseJavaModule {
  static final String SHORTCUT_ID = "sonarhub-appearance-shortcut";
  private static final Pattern ICON_ID = Pattern.compile("(?:01|02|05|11|15)(?:-[ABCE])?");
  private long lastRequest;

  DesktopShortcutModule(ReactApplicationContext context) { super(context); }

  @Override public String getName() { return "SonarDesktopShortcut"; }

  @ReactMethod public void apply(String choice, Promise promise) {
    UiThreadUtil.runOnUiThread(() -> {
      Activity activity = getCurrentActivity();
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        promise.resolve("unsupported");
      } else if (activity == null || activity.isFinishing() || !activity.hasWindowFocus()) {
        promise.resolve("unavailable");
      } else {
        getReactApplicationContext().runOnNativeModulesQueueThread(() -> {
          try {
            promise.resolve(applyOnLauncher(activity, choice));
          } catch (RuntimeException error) {
            promise.resolve("unavailable");
          }
        });
      }
    });
  }

  @ReactMethod public void getState(Promise promise) {
    // The bridge calls this on its native worker thread. Binder/ShortcutManager work stays off main.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      promise.resolve("unsupported");
      return;
    }
    try {
      ShortcutManager launcher = getReactApplicationContext().getSystemService(ShortcutManager.class);
      if (launcher == null || !launcher.isRequestPinShortcutSupported()) promise.resolve("unsupported");
      else promise.resolve(hasShortcut(launcher) ? "pinned" : "available");
    } catch (RuntimeException error) {
      promise.resolve("unavailable");
    }
  }

  @android.annotation.TargetApi(26)
  private boolean hasShortcut(ShortcutManager launcher) {
    for (ShortcutInfo existing : launcher.getPinnedShortcuts()) {
      if (SHORTCUT_ID.equals(existing.getId()) && existing.isEnabled()) return true;
    }
    return false;
  }

  @android.annotation.TargetApi(26)
  private String applyOnLauncher(Activity activity, String choice) {
    if (choice == null || !ICON_ID.matcher(choice).matches()) return "unavailable";
    ShortcutManager launcher = activity.getSystemService(ShortcutManager.class);
    if (launcher == null || !launcher.isRequestPinShortcutSupported()) return "unsupported";
    String asset = "src_resources_images_applicationicons_icon_" +
      choice.toLowerCase(Locale.ROOT).replace('-', '_');
    int artwork = activity.getResources().getIdentifier(asset, "drawable", activity.getPackageName());
    if (artwork == 0) return "unavailable";
    // Reuse the real entry, including its current singleTask and regular navigation behavior.
    ComponentName entry = new ComponentName(activity, MainActivity.class);
    Intent open = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setComponent(entry);
    ShortcutInfo info = new ShortcutInfo.Builder(activity, SHORTCUT_ID)
      .setActivity(entry).setIntent(open).setIcon(Icon.createWithResource(activity, artwork))
      .setShortLabel(activity.getString(R.string.sonar_desktop_shortcut_label)).build();
    if (hasShortcut(launcher)) {
      return launcher.updateShortcuts(Collections.singletonList(info)) ? "updated" : "unavailable";
    }
    long now = SystemClock.elapsedRealtime();
    if (lastRequest > 0 && now - lastRequest < 1200) return "requested";
    // A true return is a request, not confirmation. The system may still cancel without a callback.
    if (!launcher.requestPinShortcut(info, null)) return "not_added";
    lastRequest = now;
    return "requested";
  }
}
