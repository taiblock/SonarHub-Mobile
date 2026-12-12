package com.guichaguri.trackplayer.service.player;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.audiofx.Equalizer;

/** App-session EQ. All methods that touch the effect run on LocalPlayback's application looper. */
final class SonarPlaybackEq {
    // User-facing dB controls, not the number of bands promised by Android hardware.
    private static final int[] CENTERS = {31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000};
    private static final String CUSTOM_PREFIX = "custom:";
    private final SharedPreferences preferences;
    private Equalizer equalizer;
    private int attachedSession;
    private int attachedBands;
    private String attachedMode = "";
    private String requested;
    private int[] curve;

    SonarPlaybackEq(Context context) {
        preferences = context.getSharedPreferences("sonar_playback_eq", Context.MODE_PRIVATE);
        restore();
    }

    private void restore() {
        String saved;
        try { saved = preferences.getString("mode", "off"); }
        catch (ClassCastException invalid) { saved = "off"; }
        if (requested != null && requested.equals(saved)) return;
        int[] parsed = parse(saved);
        requested = parsed != null ? saved : "off";
        curve = parsed != null ? parsed : new int[CENTERS.length];
    }

    // Original, deliberately modest mobile tone profiles. One EQ, no stacked boosts or fake spatial DSP.
    private static int[] parse(String mode) {
        if (mode == null || mode.length() > 36) return null;
        switch (mode) {
            case "off": return new int[10];
            case "bass": return new int[]{3, 3, 3, 1, 0, 0, 0, 0, 0, 0};
            case "voice": return new int[]{0, 0, 0, 1, 2, 3, 3, 1, 0, 0};
            case "pop": return new int[]{1, 2, 1, 0, 0, 1, 2, 1, 1, 0};
            case "rock": return new int[]{2, 3, 2, 0, -1, 0, 1, 2, 2, 1};
            case "electronic": return new int[]{3, 3, 1, 0, -1, -1, 0, 1, 2, 2};
            case "jazz": return new int[]{0, 1, 2, 1, 0, 0, 1, 1, 2, 1};
            case "classical": return new int[]{0, 1, 1, 0, 0, 0, -1, 0, 1, 1};
            case "acoustic": return new int[]{-2, -1, 0, 1, 1, 2, 1, 1, 0, 0};
            case "headphones": return new int[]{0, 0, 0, 0, 0, 0, -1, -2, -1, -1};
            case "commute": return new int[]{1, 2, 2, 0, 0, 1, 2, 1, 0, 0};
            case "night": return new int[]{2, 2, 1, 0, 0, 0, 0, 0, 1, 1};
            case "speaker": return new int[]{-3, -2, 0, 1, 0, 1, 2, 1, 0, -1};
            case "soft": return new int[]{0, 0, 1, 1, 1, 0, 0, -1, -2, -2};
            case "dance": return new int[]{2, 3, 2, 0, -1, -1, 1, 2, 1, 0};
            default:
                if (!mode.startsWith(CUSTOM_PREFIX)) return null;
                String[] values = mode.substring(CUSTOM_PREFIX.length()).split(",", -1);
                if (values.length != CENTERS.length) return null;
                int[] bands = new int[CENTERS.length];
                for (int i = 0; i < values.length; i++) {
                    String value = values[i];
                    if (!value.matches("0|-?[1-6]")) return null;
                    bands[i] = Integer.parseInt(value);
                }
                return bands;
        }
    }

    String requested() { return requested.startsWith(CUSTOM_PREFIX) ? "custom" : requested; }
    int attachedBands() { return attachedBands; }

    String curve() {
        StringBuilder out = new StringBuilder();
        for (int value : curve) {
            if (out.length() > 0) out.append(',');
            out.append(value);
        }
        return out.toString();
    }

    String savedCurve() {
        String saved;
        try { saved = preferences.getString("custom", ""); }
        catch (ClassCastException invalid) { return ""; }
        return saved != null && saved.startsWith(CUSTOM_PREFIX) && parse(saved) != null
                ? saved.substring(CUSTOM_PREFIX.length()) : "";
    }

    void request(String mode) {
        int[] parsed = parse(mode);
        if (parsed == null) throw new IllegalArgumentException("Unknown equalizer preset");
        restore();
        if (mode.equals(requested)) return;
        SharedPreferences.Editor editor = preferences.edit().putString("mode", mode);
        if (mode.startsWith(CUSTOM_PREFIX)) editor.putString("custom", mode);
        editor.apply();
        requested = mode;
        curve = parsed;
        release();
    }

    // Interpolate on the log-frequency axis using the device's actual center frequencies (mHz).
    // Subtract positive headroom before applying: no hardware band is ever requested above 0 dB.
    private int level(int milliHz, int headroom) {
        if (milliHz <= 0) throw new IllegalArgumentException("Invalid EQ center frequency");
        double hz = milliHz / 1000.0;
        int hi = 0;
        while (hi < CENTERS.length && CENTERS[hi] < hz) hi++;
        double db;
        if (hi == 0) db = curve[0];
        else if (hi == CENTERS.length) db = curve[hi - 1];
        else {
            int lo = hi - 1;
            double t = Math.log(hz / CENTERS[lo]) / Math.log((double) CENTERS[hi] / CENTERS[lo]);
            db = curve[lo] + t * (curve[hi] - curve[lo]);
        }
        return (int) Math.round((db - headroom) * 100);
    }

    String refresh(int session, boolean ready, boolean offloaded) {
        // A choice made before the binder connected must survive a concurrent player creation.
        restore();
        if ("off".equals(requested)) {
            release();
            return "off";
        }
        if (offloaded || session <= 0 || !ready) {
            release();
            return offloaded ? "offload" : "pending";
        }
        try {
            if (equalizer != null && attachedSession == session && attachedMode.equals(requested)
                    && equalizer.hasControl() && equalizer.getEnabled()) return "active";
            release();
            equalizer = new Equalizer(0, session);
            if (!equalizer.hasControl()) {
                release();
                return "unavailable";
            }
            short bands = equalizer.getNumberOfBands();
            short[] range = equalizer.getBandLevelRange();
            if (bands < 1 || bands > 256 || range == null || range.length < 2 || range[0] >= 0 || range[1] < 0) {
                release();
                return "unavailable";
            }
            int headroom = 0;
            for (int gain : curve) headroom = Math.max(headroom, gain);
            for (short i = 0; i < bands; i++) {
                int attenuation = level(equalizer.getCenterFreq(i), headroom);
                equalizer.setBandLevel(i, (short) Math.max(range[0], Math.min(0, attenuation)));
            }
            if (equalizer.setEnabled(true) != Equalizer.SUCCESS || !equalizer.getEnabled()) {
                release();
                return "unavailable";
            }
            attachedSession = session;
            attachedBands = bands;
            attachedMode = requested;
            return "active";
        } catch (RuntimeException unavailable) {
            release();
            return "unavailable";
        }
    }

    void release() {
        if (equalizer != null) {
            try { equalizer.release(); } catch (RuntimeException ignored) { }
            equalizer = null;
        }
        attachedSession = 0;
        attachedBands = 0;
        attachedMode = "";
    }
}
