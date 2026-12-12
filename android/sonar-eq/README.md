# SonarHub Android playback equalizer

Before invoking Gradle directly, from the app root run:

    node android/sonar-eq/patch.cjs --ensure

The Android packaging command already includes this step. The patch accepts the exact locked TrackPlayer revision or one complete known V1/V2/V3 patch set. `--check` only inspects and verifies. An unknown or mixed set fails before writing. Reinstall the locked dependency to restore the original input. No new runtime permission is required.

## Signal path

Both the playback sheet and Settings use the same native selection. A choice made before the player starts is saved locally without starting a service. The effect only attaches to a ready, positive app-owned ExoPlayer audio session. Original bypasses the effect. Unsupported hardware, lost control or enabled hardware offload leave the original playback path alone. Turning off audio offload requires restarting the app. The status is the Android API result, not proof of audible output.

The 14 original mobile profiles and the user's saved curve share the same processor. The 10 target points at 31/62/125/250/500/1k/2k/4k/8k/16k Hz are **not** a claim of 10 independent hardware bands. The Android [Equalizer API](https://developer.android.com/reference/android/media/audiofx/Equalizer) returns each device's center frequencies in milliHertz and its gain range in milliBels. The implementation interpolates in log frequency, offsets positive boosts to preserve headroom, then limits requested hardware levels to the device's attenuation range. A positive control value is relative to the other frequencies, not an amplifier. This may make a preset quieter. No spatial audio, convolution, hearing correction or automatic headphone calibration is implied.

Open **Playback effects → Custom equalizer**. Select a frequency, use − / + (or accessibility increment/decrement) within ±6 dB, tap the numeric readout to reset one band, or Flat to reset all ten. Only Save & apply writes the custom curve. Choosing another preset or Original does not erase that curve; My curve restores it. The choice is local to this app installation, not part of the playlist export.

## Verification

After `--ensure`, run:

    node --test tests/sonar-player.cjs tests/sonar-sound-v3.cjs
    node android/sonar-eq/lifecycle.test.cjs
    node android/sonar-eq/profiles.test.cjs

The two Java fixtures accept full paths to JDK 17 javac and java as arguments 1 and 2. The profiles test optionally takes an Android SDK android.jar as argument 3. Its Android and React bridge fixtures are simulated; it runs the real patched profile and bridge bodies. On an authorized handset check first-play selection, track and output-route changes, process recreation, Original, wired and Bluetooth playback, system offload, and isolation from another app. Do not infer sound quality or device coverage from fixture results.
