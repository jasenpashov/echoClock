# echoClock

A full-screen wall clock for an old phone (iPhone or Android) that doubles as a **camera on demand**. Two ways to watch,
use either or both:

- **Local viewer, no Home Assistant needed**: open the phone's address in any browser on your Wi-Fi, enter a PIN, watch.
- **Home Assistant**: turn a switch on in HA and the phone streams to go2rtc; turn it off and it's just a clock again.

<p align="center">
  <img src="docs/images/flow.gif" width="240" alt="Flowing colours: a palette gradient sliding through the digits">
  &nbsp;&nbsp;
  <img src="docs/images/liquid.gif" width="240" alt="Liquid glass: colours refracted through glass-like digits">
</p>
<p align="center"><sub>Flowing colours (sped up 3×) and Liquid glass, recorded on a Xiaomi 11T Pro</sub></p>

Features:

- Big-digit clock: two lines in portrait, `HH:MM` in landscape, auto-sized to fill the screen
- **Solid** colour, optionally with **Flowing colours**: a palette gradient that slides through the digits
- **Liquid glass**: flowing colours refracted through glass-like digits (GPU shader, Skia),
  adjustable speed, refraction and brightness
- 5 colour palettes (Rainbow, Ocean, Fire, Aurora, Candy) shared by both effects
- 6 bundled fonts, 12/24 h, seconds, date, all saved on the device
- Screen never sleeps while the app is open
- Camera + microphone over WebRTC, H264 preferred
- Red dot on the clock while anyone is watching

Tap the clock to open settings. The Android back button saves and returns.

## Clock look

Settings → **Look**. The preview clock at the top updates live while you change options.

<p align="center">
  <img src="docs/images/flow.png" width="220" alt="Solid with Flowing colours">
  &nbsp;
  <img src="docs/images/liquid.png" width="220" alt="Liquid glass">
  &nbsp;
  <img src="docs/images/settings-flow.png" width="220" alt="Settings, Look section">
</p>

| Colour mode | What you get | Options |
|---|---|---|
| **Solid** | One colour you pick | Digit colour |
| **Solid** + **Flowing colours** | A band of the palette slides through the digits; seconds and date fade through the same colours | Palette, Speed |
| **Liquid glass** | Colours flow and refract through glass-like digits with highlights | Palette, Speed, Refraction, Brightness |

Flowing colours and Liquid glass redraw the clock continuously (GPU), so they use more battery than plain Solid.
Animation pauses while the app is in the background.
All of these can also be switched from Home Assistant, see [step 4](#4-control-the-clock-look-from-home-assistant-optional).

## Local viewer (no Home Assistant)

1. Settings → **Local viewer** → turn on, set a **PIN** (4–8 digits), keep port `8080` or pick another → *Save*.
2. Settings now shows the address, e.g. `http://192.168.1.43:8080`, and a QR code.
3. On a phone, tablet or computer **on the same Wi-Fi**, scan the QR code or open the address, enter the PIN.
   Video and sound start; buttons for sound, switching front/back camera, fullscreen and disconnect.

- The camera runs only while someone watches. Up to 3 viewers at a time.
- 5 wrong PINs from one device lock it out for 5 minutes.
- Nothing to install on the viewing device; any current browser works (Chrome, Safari, Firefox, Edge).
- The page is plain `http` on your LAN. Use a PIN you don't use elsewhere.
- On iPhone, allow **Local Network** when asked, otherwise other devices can't reach the clock.

### Watching from outside the home (Tailscale)

[Tailscale](https://tailscale.com) links your own devices into a private, encrypted network, free for personal use.
Install it on the clock phone and on the device you watch from, sign in to the same account on both, then open
`http://<clock's Tailscale IP>:8080` (the `100.x.y.z` address the Tailscale app shows for the clock).
No router ports are opened and the page is not public.

## How the Home Assistant mode fits together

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

## 4. Control the clock look from Home Assistant (optional)

Colour mode, palette, speed, refraction, brightness, font, digit colour, seconds, date and the
camera side can be changed from HA helpers, so you can switch them from a dashboard or an automation
(e.g. *Liquid glass* in the evening, plain *Solid* at night).

1. Add the helpers: paste [docs/home-assistant/echoclock-look.yaml](docs/home-assistant/echoclock-look.yaml)
   into `configuration.yaml` (File editor / Studio Code Server app) and restart HA.
   Leave out any helper you don't need.
2. In the app: Settings → **Home Assistant: clock look** → enter the prefix (`echoclock` for the file as is;
   the app suggests one from your camera switch, e.g. `living_room_echoclock`) → *Save*.
   On this first save the phone copies its current look into the helpers.
3. The camera side helper switches the camera in place, for the HA stream and for local viewers alike,
   and *Switch camera* on the viewer page updates the helper. (An entity typed into
   *Camera side entity* in the camera section takes precedence over the prefix.)
4. From then on HA leads: changing a helper updates the clock within a second, and *Save* on the phone
   writes its values back to the helpers.

| Helper (prefix `echoclock`) | Values |
|---|---|
| `input_select.echoclock_color_mode` | `Solid`, `Flowing colours`, `Liquid glass` |
| `input_select.echoclock_palette` | `Rainbow`, `Ocean`, `Fire`, `Aurora`, `Candy` |
| `input_number.echoclock_speed` | 0.2 – 6 |
| `input_number.echoclock_refraction` | 0 – 3 (Liquid glass) |
| `input_number.echoclock_brightness` | 0.5 – 2 (Liquid glass) |
| `input_select.echoclock_font` | `Roboto Mono`, `Roboto Condensed`, `Source Code Pro`, `DM Mono`, `Roboto Thin`, `Tiny5 (pixel)` |
| `input_text.echoclock_color` | digit colour as `#rrggbb` |
| `input_boolean.echoclock_show_seconds` / `_show_date` | on / off |
| `input_select.echoclock_camera_side` | `back`, `front` |

Dashboard card:

```yaml
type: entities
title: echoClock
entities:
  - input_select.echoclock_color_mode
  - input_select.echoclock_palette
  - input_number.echoclock_speed
  - input_number.echoclock_refraction
  - input_number.echoclock_brightness
  - input_select.echoclock_font
  - input_text.echoclock_color
  - input_boolean.echoclock_show_seconds
  - input_boolean.echoclock_show_date
  - input_select.echoclock_camera_side
```

Example automation:

```yaml
automation:
  - alias: echoClock calm at night
    triggers:
      - trigger: time
        at: "23:00:00"
    actions:
      - action: input_select.select_option
        target:
          entity_id: input_select.echoclock_color_mode
        data:
          option: Solid
      - action: input_text.set_value
        target:
          entity_id: input_text.echoclock_color
        data:
          value: "#7f0000"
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
                                LiquidText (Skia shaders: liquid glass and the flowing gradient)
src/settings/                   types + defaults + validation, useSettings (AsyncStorage), SettingsScreen
src/ha/HaClient.ts              Home Assistant WebSocket client (auth, subscribe_entities, ping, reconnect)
src/ha/lookEntities.ts          clock look <-> HA helpers (input_select/number/text/boolean)
src/stream/cameraSource.ts      one shared camera+mic capture for all viewers (ref-counted)
src/stream/WhipPublisher.ts     camera+mic → RTCPeerConnection → WHIP POST to go2rtc (prefers H264)
src/stream/useCameraStream.ts   start/stop/retry logic
src/local/                      local viewer: tiny HTTP server on a TCP socket, PIN guard,
                                WHIP-style signalling, the viewer web page, QR code
```

`npm test` runs the unit tests, `npm run lint` the linter.

## About

This project was written with the help of AI ([Claude](https://www.anthropic.com/claude) by Anthropic, via Claude Code):
the code, shaders and documentation were produced together with the AI, guided and tried out by the author.
