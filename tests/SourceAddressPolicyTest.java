package cn.toside.music.mobile.userApi;

import java.net.InetAddress;

public final class SourceAddressPolicyTest {
  public static void main(String[] args) throws Exception {
    for (String host : new String[]{"files.example.org", "FILE.EXAMPLE.ORG", "cdn.example.co"}) {
      if (!SourceAddressPolicy.publicHostname(host)) throw new AssertionError(host);
    }
    for (String host : new String[]{"localhost", "checking.local", "site.internal", "public.onion",
        "127.0.0.1", "::1", "2130706433", "example.com.", "x-.com", "x.test..com"}) {
      if (SourceAddressPolicy.publicHostname(host)) throw new AssertionError(host);
    }
    // Numeric-only strings are parsed locally, not resolved through DNS.
    for (String address : new String[]{"0.0.0.0", "127.0.0.1","10.1.2.3", "192.168.3.4", "172.16.5.6",
        "169.254.169.254", "100.64.2.1", "198.18.0.1", "192.0.2.1", "224.0.0.1", "255.255.255.255", "::1",
        "::ffff:10.0.0.1", "fd12::1", "fe80::1", "2001:db8::1", "2002:a00:1::1", "ff02::1"}) {
      if (SourceAddressPolicy.publicAddress(InetAddress.getByName(address))) throw new AssertionError(address);
    }
    for (String address : new String[]{"8.8.8.8", "104.16.1.2", "2606:4700::1", "2a00:1450::1"}) {
      if (!SourceAddressPolicy.publicAddress(InetAddress.getByName(address))) throw new AssertionError(address);
    }
    System.out.println("Source address policy: 35 offline hostname/address checks passed");
  }
}
