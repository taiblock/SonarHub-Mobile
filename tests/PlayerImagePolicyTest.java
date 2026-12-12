package cn.toside.music.mobile.utils;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;

public final class PlayerImagePolicyTest {
  interface Attempt { void run() throws IOException; }
  static void denied(Attempt task) throws Exception {
    try { task.run(); } catch (IOException expected) { return; }
    throw new AssertionError("Invalid player image accepted");
  }
  public static void main(String[] args) throws Exception {
    for (String path : new String[]{null, "", "cover", "../cover.jpg", "/sdcard/x", "file:///x", "https://a.com", "art-x.jpg", "art-00000000-0000-0000-0000-000000000000.jpg/.."})
      if (PlayerImagePolicy.owns(path)) throw new AssertionError(path);
    if (!PlayerImagePolicy.owns("art-00000000-0000-0000-0000-000000000000.jpg")) throw new AssertionError();
    denied(() -> PlayerImagePolicy.sample("image/gif", 1, 1));
    denied(() -> PlayerImagePolicy.sample("image/jpeg", Integer.MAX_VALUE, 2));
    denied(() -> PlayerImagePolicy.sample("image/png", 9000, 8000));
    denied(() -> PlayerImagePolicy.sample("image/png", -1, 1));
    denied(() -> PlayerImagePolicy.copy(null, new ByteArrayOutputStream()));
    denied(() -> PlayerImagePolicy.copy(new ByteArrayInputStream(new byte[0]), new ByteArrayOutputStream()));
    if (PlayerImagePolicy.sample("image/jpeg", 8000, 8000) != 8 ||
        PlayerImagePolicy.sample("image/png", 1920, 1080) != 1 ||
        PlayerImagePolicy.sample("image/webp", 1080, 1921) != 2) throw new AssertionError();
    byte[] bytes = new byte[PlayerImagePolicy.LIMIT + 1];
    OutputStream discard = OutputStream.nullOutputStream();
    PlayerImagePolicy.copy(new ByteArrayInputStream(bytes, 0, PlayerImagePolicy.LIMIT), discard);
    denied(() -> PlayerImagePolicy.copy(new ByteArrayInputStream(bytes), discard));
    System.out.println("Player image policy OK: bounds, type, private token, zero/null, exact 12MiB and overflow");
  }
}
