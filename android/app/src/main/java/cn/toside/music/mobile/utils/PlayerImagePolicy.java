package cn.toside.music.mobile.utils;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

final class PlayerImagePolicy {
  private PlayerImagePolicy() {}
  static final int LIMIT = 12 * 1024 * 1024;

  static boolean owns(String name) {
    return name != null && name.matches("art-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}[.]jpg");
  }

  static void copy(InputStream input, OutputStream output) throws IOException {
    if (input == null) throw new IOException();
    byte[] buffer = new byte[32768];
    int length = 0, count;
    while ((count = input.read(buffer)) != -1) {
      length += count;
      if (count == 0 || length > LIMIT) throw new IOException();
      output.write(buffer, 0, count);
    }
    if (length == 0) throw new IOException();
  }

  static int sample(String type, int width, int height) throws IOException {
    if (!"image/jpeg".equals(type) && !"image/png".equals(type) && !"image/webp".equals(type)) throw new IOException();
    int edge = Math.max(width, height);
    if (width < 1 || height < 1 || edge > 16384 || (long) width * height > 64000000L) throw new IOException();
    int scale = 1;
    while (edge > 1920 * scale) scale *= 2;
    return scale;
  }
}
