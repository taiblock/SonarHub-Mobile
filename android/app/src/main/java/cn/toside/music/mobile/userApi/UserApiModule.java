// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
package cn.toside.music.mobile.userApi;

import android.os.Bundle;
import android.os.Handler;
import android.os.Message;
import android.util.Log;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableMap;
import java.lang.Thread;
import com.facebook.react.bridge.Promise;
import java.io.IOException;
import java.net.InetAddress;
import java.net.Proxy;
import java.net.UnknownHostException;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.Dns;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

public class UserApiModule extends ReactContextBaseJavaModule {
  private JavaScriptThread javaScriptThread;
  private final ReactApplicationContext reactContext;
  private UtilsEvent utilsEvent;

  private int listenerCount = 0;

  UserApiModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.javaScriptThread = null;
    this.utilsEvent = null;
    this.reactContext = reactContext;
  }

  @Override
  public String getName() {
    return "UserApiModule";
  }

  @ReactMethod
  public void addListener(String eventName) {
    if (listenerCount == 0) {
      // Set up any upstream listeners or background tasks as necessary
    }

    listenerCount += 1;
  }

  @ReactMethod
  public void removeListeners(Integer count) {
    listenerCount -= count;
    if (listenerCount == 0) {
      // Remove upstream listeners, stop unnecessary background tasks
    }
  }

  // Isolate explicitly requested imports from app cookies, request logging, and redirects.
  // Do not expose signed query strings in exceptions crossing the React Native bridge.
  private static final class DownloadClient {
    static final OkHttpClient INSTANCE = new OkHttpClient.Builder()
        .proxy(Proxy.NO_PROXY)
        .dns(hostname -> {
          if (!SourceAddressPolicy.publicHostname(hostname)) throw new UnknownHostException("Not a public source hostname");
          List<InetAddress> addresses = Dns.SYSTEM.lookup(hostname);
          if (addresses.isEmpty()) throw new UnknownHostException("No public address for source");
          for (InetAddress address : addresses) {
            if (!SourceAddressPolicy.publicAddress(address)) throw new UnknownHostException("Not a public source address");
          }
          return addresses;
        })
        .followRedirects(false)
        .followSslRedirects(false)
        .retryOnConnectionFailure(false)
        .callTimeout(12, TimeUnit.SECONDS)
        .build();
  }

  private static final long MAX_SCRIPT_BYTES = 9_000_000L;
  private final AtomicReference<Call> importCall = new AtomicReference<>();

  @ReactMethod
  public void cancelSourceDownload() {
    Call call = importCall.getAndSet(null);
    if (call != null) call.cancel();
  }

  // Low-priority, bounded work independent of both UI and the enabled source's runtime.
  private final java.util.concurrent.ThreadPoolExecutor syntaxWorker =
    new java.util.concurrent.ThreadPoolExecutor(0, 1, 10, TimeUnit.SECONDS,
      new java.util.concurrent.ArrayBlockingQueue<Runnable>(4),
      r -> { Thread t = new Thread(r, "sonar-source-parse"); t.setPriority(Thread.NORM_PRIORITY - 1); return t; });

  @ReactMethod
  public void checkSourceSyntax(String source, Promise promise) {
    if (source == null || source.length() > 1024 * 1024) { promise.resolve("unknown"); return; }
    try {
      syntaxWorker.execute(() -> {
        String status = "unknown";
        try {
          com.whl.quickjs.android.QuickJSLoader.init();
          try (com.whl.quickjs.wrapper.QuickJSContext c = com.whl.quickjs.wrapper.QuickJSContext.create()) {
            c.setMemoryLimit(32 * 1024 * 1024);
            c.setMaxStackSize(256 * 1024);
            byte[] bytecode = c.compile(source, "source-check.js");
            if (bytecode != null && bytecode.length > 0) status = "ok";
          }
        } catch (com.whl.quickjs.wrapper.QuickJSException e) {
          // QuickJS reports JS errors without the "SyntaxError" prefix. During
          // compile-only the expected JS errors are parser errors, except engine limits.
          String firstLine = String.valueOf(e.getMessage()).split("\n", 2)[0]
              .trim().toLowerCase(java.util.Locale.ROOT);
          if (firstLine.startsWith("internalerror:")) firstLine = firstLine.substring(14).trim();
          boolean resourceLimit = firstLine.equals("out of memory") || firstLine.equals("stack overflow")
              || firstLine.equals("too much recursion") || firstLine.equals("interrupted");
          if (e.isJSError() && e.getMessage() != null && !firstLine.isEmpty() && !resourceLimit) status = "invalid";
        } catch (Exception | LinkageError e) { /* parser unavailable */ }
        promise.resolve(status);
      });
    } catch (java.util.concurrent.RejectedExecutionException e) { promise.resolve("unknown"); }
  }

  @Override
  public void invalidate() {
    cancelSourceDownload();
    syntaxWorker.shutdown();
    super.invalidate();
  }

  @ReactMethod
  public void downloadSource(String address, Promise promise) {
    final Request request;
    try {
      request = new Request.Builder().url(address).get().build();
      if (!request.isHttps() || !request.url().username().isEmpty() || !request.url().password().isEmpty()
          || request.url().fragment() != null || !SourceAddressPolicy.publicHostname(request.url().host())) throw new IllegalArgumentException();
    } catch (IllegalArgumentException error) {
      promise.reject("INVALID_URL", "Invalid HTTPS link");
      return;
    }
    Call call = DownloadClient.INSTANCE.newCall(request);
    Call old = importCall.getAndSet(call);
    if (old != null) old.cancel();
    call.enqueue(new Callback() {
      @Override
      public void onFailure(Call task, IOException ignored) {
        importCall.compareAndSet(task, null);
        promise.reject("DOWNLOAD_FAILED", "Could not download script");
      }

      @Override
      public void onResponse(Call task, Response response) {
        try (Response result = response) {
          ResponseBody body = result.body();
          if (result.code() == 404 || result.code() == 410) {
            promise.reject("SOURCE_GONE", "Source file is unavailable");
          } else if (result.code() == 401 || result.code() == 403) {
            promise.reject("SOURCE_ACCESS_REQUIRED", "Source file requires access");
          } else if (result.code() != 200 || body == null) {
            promise.reject("INVALID_RESPONSE", "Expected direct HTTP 200 response");
          } else if (body.contentLength() > MAX_SCRIPT_BYTES || body.source().request(MAX_SCRIPT_BYTES + 1)) {
            promise.reject("SCRIPT_LIMIT", "Script exceeds size limit");
          } else {
            promise.resolve(body.string());
          }
        } catch (IOException ignored) {
          promise.reject("DOWNLOAD_FAILED", "Could not read script");
        } finally {
          importCall.compareAndSet(task, null);
        }
      }
    });
  }

  @ReactMethod
  public void loadScript(ReadableMap data) {
    if (this.utilsEvent == null) this.utilsEvent = new UtilsEvent(this.reactContext);
    if (this.javaScriptThread != null) destroy();
    Bundle info = Arguments.toBundle(data);
    this.javaScriptThread = new JavaScriptThread(this.reactContext, info);
    this.javaScriptThread.prepareHandler(new JsHandler(this.reactContext.getMainLooper(), this.utilsEvent));
    this.javaScriptThread.getHandler().sendEmptyMessage(HandlerWhat.INIT);
    this.javaScriptThread.setUncaughtExceptionHandler((thread, ex) -> {
      Handler jsHandler = javaScriptThread.getHandler();
      Message message = jsHandler.obtainMessage();
      message.what = HandlerWhat.LOG;
      message.obj = new Object[]{"error", "Uncaught exception in JavaScriptThread: " + ex.getMessage()};
      jsHandler.sendMessage(message);
      Log.e("JavaScriptThread", "Uncaught exception in JavaScriptThread: " + ex.getMessage());
    });
    Log.d("UserApi", "Module Thread id: " + Thread.currentThread().getId());
  }

  @ReactMethod
  public boolean sendAction(String action, String info) {
    JavaScriptThread javaScriptThread = this.javaScriptThread;
    if (javaScriptThread == null) return false;
    Handler jsHandler = javaScriptThread.getHandler();
    Message message = jsHandler.obtainMessage();
    message.what = HandlerWhat.ACTION;
    message.obj = new Object[]{action, info};
    jsHandler.sendMessage(message);
    return true;
  }

  @ReactMethod
  public void destroy() {
    JavaScriptThread javaScriptThread = this.javaScriptThread;
    if (javaScriptThread == null) return;
    javaScriptThread.getHandler().sendEmptyMessage(HandlerWhat.DESTROY);
    javaScriptThread.stopThread();
    this.javaScriptThread = null;
  }
}
