# echoClock

A full-screen wall clock for an old phone (iPhone or Android) that doubles as a **camera on demand for Home Assistant**.
Turn a switch on in HA and the phone streams its camera and microphone to go2rtc. Turn it off and it's just a clock again.

- Big-digit clock: two lines in portrait, `HH:MM` in landscape, auto-sized to fill the screen
- **Solid** colours or **Liquid glass**: flowing colours refracted through glass-like digits (GPU shader, Skia)
- 6 bundled fonts, 12/24 h, seconds, date, all saved on the device
- Screen never sleeps while the app is open
- Streams H264 + Opus over WebRTC (WHIP) to go2rtc, controlled from HA over the WebSocket API
- Optional red dot on the clock while the camera is live

Tap the clock to open settings. The Android back button saves and returns.

## How it fits together

```
 HA toggle ──(WebSocket + token)──▶ echoClock ──(WebRTC / WHIP)──▶ go2rtc ──▶ HA dashboard / browser
```

The phone only makes outgoing connections, so nothing has to be opened on the phone and it works on iOS too.
HA and browsers need **H264** video. Real phones encode H264 in hardware; the Android emulator does not (see Troubleshooting).

## 1. Home Assistant setup

Tested with Home Assistant OS, where add-ons are now called **apps**.

### go2rtc app

1. *Settings → Apps → App store* (older versions: *Add-ons → Add-on store*) → menu **⋮** → **Repositories** →
   add `https://github.com/AlexxIT/hassio-addons`.
   Do **not** add it under *Marketplace / Add from a GitHub link*; that only installs integrations and cards
   and will say "holds apps".
2. Install **go2rtc** from the AlexxIT section and start it. It runs with host networking, so it uses these ports directly:
   `1984` (API, the phone POSTs here), `8554` (RTSP for HA), `8555` TCP/UDP (WebRTC media).
3. *Open Web UI* → **Config** and add an empty stream, then *Save* and restart the app:

   ```yaml
   streams:
     echoclock:
   ```

4. Check from a PC on the same network: `http://<HA-IP>:1984/api/streams` should list `echoclock`.

HA's built-in go2rtc only listens inside HA, so the phone can't publish to it; the app is needed.

### Helpers

*Settings → Devices & services → Helpers → Create helper*:

- **Toggle**, e.g. "echoClock camera". Note the entity id HA gives it. If the helper is in an area, it may be
  prefixed, e.g. `input_boolean.living_room_echoclock_camera`.
- Optional **Dropdown** with options `back` and `front` to choose the camera from HA
  (`Front`/`Back`, `user`/`environment`, `предна`/`задна` also work).

Or in YAML:

```yaml
input_boolean:
  echoclock_camera:
    name: echoClock camera
    icon: mdi:cctv

input_select:            # optional
  echoclock_camera_side:
    name: echoClock camera side
    options: [back, front]
```

### Token

Your HA profile (bottom left) → **Security** → **Long-lived access tokens** → *Create token*. Copy it right away; HA shows it only once.

## 2. App settings

Tap the clock → **Home Assistant camera** section → *Save*.

| Field | Example |
|---|---|
| Home Assistant URL | `http://192.168.1.10:8123` |
| Long-lived access token | *(from the step above)* |
| go2rtc URL | `http://192.168.1.10:1984` (same IP as HA, port 1984) |
| go2rtc stream name | `echoclock` |
| On/off entity | the toggle's entity id, e.g. `input_boolean.echoclock_camera` |
| Camera side entity (optional) | the dropdown's entity id, or leave empty |

Use IP addresses, not `homeassistant.local` (mDNS often doesn't work on phones), and never `localhost`.

The status lines show whether HA is **connected** and whether the stream is **LIVE**.
*Test stream now* starts the stream without HA, handy for the first setup.
Accept the camera and microphone permission on the phone the first time, otherwise a remote start can't work.

The token is stored in the app's local storage on the phone. Use it only on a phone you control.

## 3. Check and watch the stream

1. Turn the toggle on in HA (or use *Test stream now*).
2. Open `http://<HA-IP>:1984/stream.html?src=echoclock` in a browser. You should see and hear the phone.
   `http://<HA-IP>:1984/api/streams` shows the producer; its video receiver should say `h264` with growing `bytes`.
3. On a dashboard, either:
   - **Generic Camera** integration with stream source `rtsp://<HA-IP>:8554/echoclock`
     (add it while the stream is running) and a *Picture entity* card, or
   - the [WebRTC Camera](https://github.com/AlexxIT/WebRTC) card (HACS), lower latency and with audio:

     ```yaml
     type: custom:webrtc-camera
     url: echoclock
     ```

   Put the toggle next to it.

Optional safety net, switch it off automatically:

```yaml
automation:
  - alias: echoClock camera auto-off
    triggers:
      - trigger: state
        entity_id: input_boolean.echoclock_camera
        to: "on"
        for: "00:15:00"
    actions:
      - action: input_boolean.turn_off
        target:
          entity_id: input_boolean.echoclock_camera
```

## Build and run

Requirements: Node 20+, JDK 17, Android SDK with platform 36, build-tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1
(`ANDROID_HOME` pointing to it). For iOS: a Mac with Xcode and CocoaPods.

```sh
npm install
npm start            # Metro, keep it running
npm run android      # emulator or USB device
cd ios && bundle exec pod install && cd .. && npm run ios
```

On a USB phone run `adb reverse tcp:8081 tcp:8081` if the app says *Unable to load script*.

### Troubleshooting

- **Black video, sound works, emulator**: the emulator has no H264 encoder and its VP8 path sends no frames.
  Test streaming on a real phone.
- **Xiaomi / HyperOS: `INSTALL_FAILED_USER_RESTRICTED`**: enable *Developer options → Install via USB* and
  *USB debugging (Security settings)*, keep the phone unlocked and tap *Install* on the prompt within a few seconds.
- **Stream: off** while HA is connected: the toggle in HA is off, or the *On/off entity* doesn't match its entity id.
- **Nothing in go2rtc**: check that `http://<HA-IP>:1984` opens from the phone's network and that the go2rtc URL has no typo.

### Release signing (Android)

Release builds use the debug key unless you add these to `~/.gradle/gradle.properties` (not to the repo):

```
ECHOCLOCK_UPLOAD_STORE_FILE=/path/to/echoclock-upload.keystore
ECHOCLOCK_UPLOAD_STORE_PASSWORD=...
ECHOCLOCK_UPLOAD_KEY_ALIAS=echoclock
ECHOCLOCK_UPLOAD_KEY_PASSWORD=...
```

## Code layout

```
App.tsx                         wires clock, settings, HA and stream together
src/clock/                      useClock (ticks on the minute/second boundary), ClockFace,
                                LiquidText (Skia shader for the liquid glass mode)
src/settings/                   types + defaults + validation, useSettings (AsyncStorage), SettingsScreen
src/ha/HaClient.ts              Home Assistant WebSocket client (auth, subscribe_entities, ping, reconnect)
src/stream/WhipPublisher.ts     camera+mic → RTCPeerConnection → WHIP POST to go2rtc (prefers H264)
src/stream/useCameraStream.ts   start/stop/retry logic
```

`npm test` runs the unit tests, `npm run lint` the linter.
