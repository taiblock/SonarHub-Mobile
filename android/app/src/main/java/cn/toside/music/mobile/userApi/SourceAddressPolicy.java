package cn.toside.music.mobile.userApi;

import java.net.InetAddress;
import java.util.Locale;

/** Only explicit public HTTPS links can be read by the source inspector. */
final class SourceAddressPolicy {
  static boolean publicHostname(String host) {
    if (host == null || host.length() > 253) return false;
    String[] labels = host.toLowerCase(Locale.ROOT).split("\\.", -1);
    if (labels.length < 2) return false;
    for (String label : labels) {
      if (!label.matches("[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")) return false;
    }
    String tld = labels[labels.length - 1];
    return tld.matches("[a-z][a-z0-9-]*")
        && !tld.matches("localhost|local|internal|lan|home|arpa|onion");
  }

  static boolean publicAddress(InetAddress address) {
    if (address.isAnyLocalAddress() || address.isLoopbackAddress() || address.isLinkLocalAddress()
        || address.isSiteLocalAddress() || address.isMulticastAddress()) return false;
    byte[] bytes = address.getAddress();
    if (bytes.length == 4) {
      int a = bytes[0] & 255, b = bytes[1] & 255, c = bytes[2] & 255;
      return a != 0 && a < 224
          && !(a == 100 && b >= 64 && b <= 127)
          && !(a == 192 && b == 0 && (c == 0 || c == 2))
          && !(a == 198 && (b == 18 || b == 19 || b == 51 && c == 100))
          && !(a == 203 && b == 0 && c == 113);
    }
    // Require global unicast. Exclude embedded addressing, site/unique-local and
    // documentation ranges instead of treating a special route as public.
    if (bytes.length != 16 || (bytes[0] & 224) != 32) return false;
    int a = bytes[0] & 255, b = bytes[1] & 255, c = bytes[2] & 255, d = bytes[3] & 255;
    return !(a == 0x20 && b == 0x01 && c == 0x0d && d == 0xb8)
        && !(a == 0x20 && b == 0x01 && c == 0 && d == 0)
        && !(a == 0x20 && b == 0x02)
        && !(a == 0x3f && b == 0xff);
  }

  private SourceAddressPolicy() { }
}
