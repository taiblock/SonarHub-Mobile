package cn.toside.music.mobile.utils;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;

import com.facebook.react.bridge.BaseActivityEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.UiThreadUtil;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.Map;
import java.util.UUID;

/** One document grant, one private, bounded still. No media-library permission. */
public final class PlayerBackdropModule extends ReactContextBaseJavaModule {
  private static final int REQUEST = 0x59B4;
  private final File directory;
  private Promise pending;
  private boolean processing;

  private final BaseActivityEventListener listener = new BaseActivityEventListener() {
    @Override public void onActivityResult(Activity activity, int request, int result, Intent data) {
      if (request != REQUEST) return;
      synchronized (PlayerBackdropModule.this) {
        if (pending == null || processing) return;
        processing = true;
      }
      if (result == Activity.RESULT_CANCELED) {
        finish(null, null);
        return;
      }
      Uri uri = data == null ? null : data.getData();
      if (result != Activity.RESULT_OK || uri == null || !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) {
        finish(null, "E_IMAGE");
        return;
      }
      new Thread(() -> {
        try {
          finish(importStill(uri), null);
        } catch (Exception | OutOfMemoryError error) {
          finish(null, "E_IMAGE");
        }
      }, "SonarArtwork").start();
    }
  };

  PlayerBackdropModule(ReactApplicationContext context) {
    super(context);
    directory = new File(context.getNoBackupFilesDir(), "sonar-player");
    context.addActivityEventListener(listener);
  }

  @Override public String getName() { return "SonarPlayerBackdrop"; }

  @Override public Map<String, Object> getConstants() {
    return Collections.singletonMap("directory", directory.getAbsolutePath());
  }

  @ReactMethod public void pick(Promise promise) {
    UiThreadUtil.runOnUiThread(() -> {
      Activity activity = getCurrentActivity();
      synchronized (this) {
        if (activity == null || activity.isFinishing() || pending != null) {
          promise.reject("E_UNAVAILABLE", "Player image picker unavailable");
          return;
        }
        pending = promise;
        processing = false;
      }
      try {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            .setType("image/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/jpeg", "image/png", "image/webp"});
        activity.startActivityForResult(intent, REQUEST);
      } catch (RuntimeException error) {
        finish(null, "E_UNAVAILABLE");
      }
    });
  }

  private synchronized void finish(String name, String error) {
    Promise promise = pending;
    pending = null;
    processing = false;
    if (promise == null) {
      if (name != null) release(name);
    } else if (error != null) promise.reject(error, "Cannot import player image");
    else promise.resolve(name);
  }

  @ReactMethod public void release(String name) {
    // Only tokens created by this picker can ever refer to app-owned artwork.
    if (PlayerImagePolicy.owns(name)) new File(directory, name).delete();
  }

  @Override public void invalidate() {
    getReactApplicationContext().removeActivityEventListener(listener);
    finish(null, "E_UNAVAILABLE");
    super.invalidate();
  }

  private String importStill(Uri uri) throws IOException {
    if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException();
    File temp = File.createTempFile("incoming-", ".tmp", directory);
    File output = new File(directory, "art-" + UUID.randomUUID() + ".jpg");
    Bitmap image = null;
    boolean success = false;
    try {
      try (InputStream input = getReactApplicationContext().getContentResolver().openInputStream(uri);
           FileOutputStream spool = new FileOutputStream(temp)) {
        PlayerImagePolicy.copy(input, spool);
      }
      BitmapFactory.Options opts = new BitmapFactory.Options();
      opts.inJustDecodeBounds = true;
      BitmapFactory.decodeFile(temp.getPath(), opts);
      opts.inSampleSize = PlayerImagePolicy.sample(opts.outMimeType, opts.outWidth, opts.outHeight);
      opts.inJustDecodeBounds = false;
      image = BitmapFactory.decodeFile(temp.getPath(), opts);
      if (image == null) throw new IOException();
      int orientation = 1;
      try {
        orientation = new ExifInterface(temp.getPath()).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
      } catch (IOException ignored) { /* No EXIF on some PNG/WebP files. */ }
      Matrix m = orientationMatrix(orientation);
      if (!m.isIdentity()) {
        Bitmap oriented = Bitmap.createBitmap(image, 0, 0, image.getWidth(), image.getHeight(), m, true);
        if (oriented != image) image.recycle();
        image = oriented;
      }
      // Strip metadata (including GPS), flatten animations and avoid loading full originals in JS.
      try (FileOutputStream stream = new FileOutputStream(output)) {
        if (!image.compress(Bitmap.CompressFormat.JPEG, 90, stream)) throw new IOException();
      }
      success = true;
      return output.getName();
    } finally {
      if (image != null) image.recycle();
      temp.delete();
      if (!success) output.delete();
    }
  }

  private static Matrix orientationMatrix(int orientation) {
    Matrix m = new Matrix();
    switch (orientation) {
      case 2: m.setScale(-1, 1); break;
      case 3: m.setRotate(180); break;
      case 4: m.setScale(1, -1); break;
      case 5: m.setRotate(90); m.postScale(-1, 1); break;
      case 6: m.setRotate(90); break;
      case 7: m.setRotate(-90); m.postScale(-1, 1); break;
      case 8: m.setRotate(-90); break;
      default: break;
    }
    return m;
  }
}
