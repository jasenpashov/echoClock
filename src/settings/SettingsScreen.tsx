import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ClockFace } from '../clock/ClockFace';
import { QrCode } from '../local/QrCode';
import { LocalViewerState } from '../local/useLocalViewer';
import { HaStatus } from '../ha/HaClient';
import { isValidLookPrefix, suggestLookPrefix } from '../ha/lookEntities';
import { PublisherState } from '../stream/WhipPublisher';
import {
  BACKGROUND_PRESETS,
  COLOR_PRESETS,
  FONTS,
  FontKey,
  HaSettings,
  LIQUID_RANGES,
  LocalViewerSettings,
  isValidPin,
  isValidPort,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  PALETTES,
  PaletteDef,
  PaletteKey,
  Settings,
  clampFontSize,
  isValidHexColor,
  paletteColor,
} from './types';

type Props = {
  settings: Settings;
  now: Date;
  onSave: (next: Settings) => void;
  onCancel: () => void;
  haStatus: HaStatus;
  haError?: string;
  streamState: PublisherState;
  streamError?: string;
  testStream: boolean;
  onTestStream: (on: boolean) => void;
  localViewer: LocalViewerState;
};

const UI = {
  bg: '#111214',
  card: '#1d1f23',
  text: '#f2f2f2',
  dim: '#9aa0a6',
  accent: '#4da3ff',
  input: '#2a2d32',
  ok: '#34c759',
  warn: '#ffb000',
  bad: '#ff453a',
};

export function SettingsScreen(props: Props) {
  const [draft, setDraft] = useState<Settings>(props.settings);
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    setDraft(d => ({ ...d, [key]: value }));
  const setHa = <K extends keyof HaSettings>(key: K, value: HaSettings[K]) =>
    setDraft(d => ({ ...d, ha: { ...d.ha, [key]: value } }));
  const suggestedPrefix = suggestLookPrefix(draft.ha.switchEntity);
  const setLv = <K extends keyof LocalViewerSettings>(
    key: K,
    value: LocalViewerSettings[K],
  ) =>
    setDraft(d => ({ ...d, localViewer: { ...d.localViewer, [key]: value } }));
  const [portText, setPortText] = useState(
    String(props.settings.localViewer.port),
  );

  // Android back button = Save and return to the clock (old version closed the app).
  const { onSave } = props;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onSave(draft);
      return true;
    });
    return () => sub.remove();
  }, [draft, onSave]);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.topBar}>
        <Pressable onPress={props.onCancel} hitSlop={12}>
          <Text style={styles.topBtn}>Cancel</Text>
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <Pressable onPress={() => props.onSave(draft)} hitSlop={12}>
          <Text style={[styles.topBtn, styles.bold]}>Save</Text>
        </Pressable>
      </View>

      {/* fixed preview: stays visible while the options below scroll */}
      <View style={styles.previewBox}>
        <View style={[styles.preview, { backgroundColor: draft.background }]}>
          <ClockFace settings={{ ...draft, autoSize: true }} now={props.now} />
        </View>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <Section title="Look">
          <Text style={styles.label}>Colour mode</Text>
          <View style={styles.wrap}>
            <Chip
              selected={draft.colorMode === 'solid'}
              onPress={() => set('colorMode', 'solid')}
            >
              Solid
            </Chip>
            <Chip
              selected={draft.colorMode === 'liquid'}
              onPress={() => set('colorMode', 'liquid')}
            >
              Liquid glass
            </Chip>
          </View>
          {draft.colorMode === 'solid' && (
            <>
              <ToggleRow
                label="Flowing colours"
                value={draft.colorCycle}
                onChange={v => set('colorCycle', v)}
              />
              {draft.colorCycle && (
                <Text style={styles.hint}>
                  A band of the palette below slides through the digits. Seconds
                  and date slowly fade through the same colours.
                </Text>
              )}
            </>
          )}
          {draft.colorMode === 'liquid' && (
            <Text style={styles.hint}>
              Flowing colours refracted through glass digits. The digit colour
              below is used for seconds and date. Uses more battery.
            </Text>
          )}
          {(draft.colorMode === 'liquid' || draft.colorCycle) && (
            <>
              <Text style={styles.label}>Palette</Text>
              <View style={styles.wrap}>
                {(Object.keys(PALETTES) as PaletteKey[]).map(key => (
                  <Chip
                    key={key}
                    selected={draft.liquidPalette === key}
                    onPress={() => set('liquidPalette', key)}
                  >
                    <PaletteSwatch palette={PALETTES[key]} />
                    {`  ${PALETTES[key].label}`}
                  </Chip>
                ))}
              </View>
              <SliderRow
                label="Speed"
                value={draft.liquidSpeed}
                range={LIQUID_RANGES.speed}
                onChange={v => set('liquidSpeed', v)}
              />
            </>
          )}
          {draft.colorMode === 'liquid' && (
            <>
              <SliderRow
                label="Refraction"
                value={draft.liquidRefraction}
                range={LIQUID_RANGES.refraction}
                onChange={v => set('liquidRefraction', v)}
              />
              <SliderRow
                label="Brightness"
                value={draft.liquidBrightness}
                range={LIQUID_RANGES.brightness}
                onChange={v => set('liquidBrightness', v)}
              />
            </>
          )}
          <ColorField
            label="Digits"
            value={draft.color}
            presets={COLOR_PRESETS}
            onChange={v => set('color', v)}
          />
          <ColorField
            label="Background"
            value={draft.background}
            presets={BACKGROUND_PRESETS}
            onChange={v => set('background', v)}
          />
          <Text style={styles.label}>Font</Text>
          <View style={styles.wrap}>
            {(Object.keys(FONTS) as FontKey[]).map(key => (
              <Chip
                key={key}
                selected={draft.font === key}
                onPress={() => set('font', key)}
                textStyle={{ fontFamily: FONTS[key].family }}
              >
                {`12:34  ${FONTS[key].label}`}
              </Chip>
            ))}
          </View>
          <ToggleRow
            label="Auto size (fill screen)"
            value={draft.autoSize}
            onChange={v => set('autoSize', v)}
          />
          {!draft.autoSize && (
            <Stepper
              label="Font size"
              value={draft.fontSize}
              min={MIN_FONT_SIZE}
              max={MAX_FONT_SIZE}
              step={10}
              onChange={v => set('fontSize', v)}
            />
          )}
          <ToggleRow
            label="24-hour"
            value={draft.use24h}
            onChange={v => set('use24h', v)}
          />
          <ToggleRow
            label="Show seconds"
            value={draft.showSeconds}
            onChange={v => set('showSeconds', v)}
          />
          <ToggleRow
            label="Show date"
            value={draft.showDate}
            onChange={v => set('showDate', v)}
          />
        </Section>

        <Section title="Local viewer (no Home Assistant)">
          <StatusLine
            label="Viewer"
            text={localStatusText(props.localViewer)}
            color={localStatusColor(props.localViewer)}
          />
          <Text style={styles.hint}>
            Watch the camera in any browser on the same Wi-Fi, protected by a
            PIN. Changes apply after Save.
          </Text>
          <ToggleRow
            label="Enable local viewer"
            value={draft.localViewer.enabled}
            onChange={v => setLv('enabled', v)}
          />
          <Field
            label="PIN (4–8 digits)"
            placeholder="e.g. 4821"
            value={draft.localViewer.pin}
            onChange={v => setLv('pin', v.replace(/\D/g, '').slice(0, 8))}
            keyboardType="number-pad"
          />
          {draft.localViewer.enabled && !isValidPin(draft.localViewer.pin) && (
            <Text style={styles.warn}>A PIN of 4–8 digits is required.</Text>
          )}
          <Field
            label="Port"
            placeholder="8080"
            value={portText}
            onChange={v => {
              const digits = v.replace(/\D/g, '').slice(0, 5);
              setPortText(digits);
              const n = Number(digits);
              if (isValidPort(n)) {
                setLv('port', n);
              }
            }}
            keyboardType="number-pad"
          />
          {props.localViewer.url && (
            <View style={styles.qrBox}>
              <QrCode value={props.localViewer.url} size={180} />
              <Text style={[styles.text, styles.url]} selectable>
                {props.localViewer.url}
              </Text>
              <Text style={styles.hint}>
                Scan or open this address on a phone or computer on the same
                Wi-Fi. From outside the home, install Tailscale on both devices
                and use this phone's Tailscale IP with the same port.
              </Text>
            </View>
          )}
        </Section>

        <Section title="Home Assistant camera">
          <StatusLine
            label="Home Assistant"
            text={haStatusText(props.haStatus, props.haError)}
            color={haStatusColor(props.haStatus)}
          />
          <StatusLine
            label="Stream"
            text={streamStatusText(props.streamState, props.streamError)}
            color={streamStatusColor(props.streamState)}
          />
          <Text style={styles.hint}>Changes below apply after Save.</Text>
          <Field
            label="Home Assistant URL"
            placeholder="http://192.168.1.10:8123"
            value={draft.ha.url}
            onChange={v => setHa('url', v)}
            keyboardType="url"
          />
          <Field
            label="Long-lived access token"
            placeholder="Profile → Security → Long-lived tokens"
            value={draft.ha.token}
            onChange={v => setHa('token', v)}
            secure
          />
          <Field
            label="go2rtc URL"
            placeholder="http://192.168.1.10:1984"
            value={draft.ha.go2rtcUrl}
            onChange={v => setHa('go2rtcUrl', v)}
            keyboardType="url"
          />
          <Field
            label="go2rtc stream name"
            placeholder="echoclock"
            value={draft.ha.streamName}
            onChange={v => setHa('streamName', v)}
          />
          <Field
            label="On/off entity"
            placeholder="input_boolean.echoclock_camera"
            value={draft.ha.switchEntity}
            onChange={v => setHa('switchEntity', v)}
          />
          <Field
            label="Camera side entity (optional)"
            placeholder={
              isValidLookPrefix(draft.ha.lookPrefix)
                ? `input_select.${draft.ha.lookPrefix}_camera_side`
                : 'input_select.echoclock_camera_side'
            }
            value={draft.ha.facingEntity}
            onChange={v => setHa('facingEntity', v)}
          />
          <Text style={styles.label}>Default camera</Text>
          <View style={styles.wrap}>
            <Chip
              selected={draft.defaultFacing === 'back'}
              onPress={() => set('defaultFacing', 'back')}
            >
              Back
            </Chip>
            <Chip
              selected={draft.defaultFacing === 'front'}
              onPress={() => set('defaultFacing', 'front')}
            >
              Front
            </Chip>
          </View>
          <ToggleRow
            label="Show red dot while streaming"
            value={draft.showStreamIndicator}
            onChange={v => set('showStreamIndicator', v)}
          />
          <ToggleRow
            label="Test stream now (saved settings)"
            value={props.testStream}
            onChange={props.onTestStream}
          />
        </Section>

        <Section title="Home Assistant: clock look">
          <Text style={styles.hint}>
            Control colours, palette, sliders, font and the camera side from HA
            helpers named with this prefix (see README). Helpers you don't
            create are ignored. Changes in HA apply at once; Save here updates
            the helpers.
          </Text>
          <Field
            label="Helper prefix (empty = off)"
            placeholder={suggestedPrefix || 'echoclock'}
            value={draft.ha.lookPrefix}
            onChange={v => setHa('lookPrefix', v.trim().toLowerCase())}
          />
          {!!draft.ha.lookPrefix && !isValidLookPrefix(draft.ha.lookPrefix) && (
            <Text style={styles.warn}>
              Use only a–z, 0–9 and _ (like an entity id).
            </Text>
          )}
          {!draft.ha.lookPrefix && !!suggestedPrefix && (
            <View style={styles.wrap}>
              <Chip
                selected={false}
                onPress={() => setHa('lookPrefix', suggestedPrefix)}
              >
                Use {suggestedPrefix}
              </Chip>
            </View>
          )}
          {isValidLookPrefix(draft.ha.lookPrefix) && (
            <Text style={styles.hint}>
              e.g. input_select.{draft.ha.lookPrefix}_color_mode, input_number.
              {draft.ha.lookPrefix}_speed
            </Text>
          )}
        </Section>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function localStatusText(s: LocalViewerState) {
  switch (s.status) {
    case 'off':
      return 'off';
    case 'starting':
      return 'starting…';
    case 'error':
      return s.error ?? 'error';
    case 'running':
      if (!s.url) {
        return 'running, waiting for Wi-Fi address';
      }
      return s.viewers > 0 ? `${s.viewers} watching` : 'ready, nobody watching';
  }
}
function localStatusColor(s: LocalViewerState) {
  if (s.status === 'error') {
    return UI.bad;
  }
  if (s.status === 'running') {
    return s.viewers > 0 ? UI.bad : UI.ok;
  }
  return s.status === 'starting' ? UI.warn : UI.dim;
}

function haStatusText(s: HaStatus, err?: string) {
  const base = {
    off: 'not configured',
    connecting: 'connecting…',
    connected: 'connected',
    auth_failed: 'token rejected',
    disconnected: 'disconnected, retrying',
  }[s];
  return err && s !== 'connected' ? `${base} (${err})` : base;
}
function haStatusColor(s: HaStatus) {
  return s === 'connected'
    ? UI.ok
    : s === 'off'
    ? UI.dim
    : s === 'auth_failed'
    ? UI.bad
    : UI.warn;
}
function streamStatusText(s: PublisherState, err?: string) {
  const base = {
    idle: 'off',
    starting: 'starting…',
    live: 'LIVE',
    error: 'error',
  }[s];
  return err ? `${base}: ${err}` : base;
}
function streamStatusColor(s: PublisherState) {
  return s === 'live'
    ? UI.ok
    : s === 'error'
    ? UI.bad
    : s === 'starting'
    ? UI.warn
    : UI.dim;
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function StatusLine({
  label,
  text,
  color,
}: {
  label: string;
  text: string;
  color: string;
}) {
  return (
    <View style={styles.statusLine}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.text}>
        {label}: <Text style={{ color }}>{text}</Text>
      </Text>
    </View>
  );
}

function ToggleRow(p: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <Text style={styles.text}>{p.label}</Text>
      <Switch value={p.value} onValueChange={p.onChange} />
    </View>
  );
}

function Chip(p: {
  selected: boolean;
  onPress: () => void;
  children: React.ReactNode;
  textStyle?: object;
}) {
  return (
    <Pressable
      onPress={p.onPress}
      style={[styles.chip, p.selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, p.textStyle]}>{p.children}</Text>
    </Pressable>
  );
}

function PaletteSwatch({ palette }: { palette: PaletteDef }) {
  return (
    <View style={styles.paletteSwatch}>
      {[0, 0.2, 0.4, 0.6, 0.8].map(t => (
        <View
          key={t}
          style={[
            styles.paletteStep,
            { backgroundColor: paletteColor(palette, t) },
          ]}
        />
      ))}
    </View>
  );
}

/** Minimal JS slider (no native module): tap or drag along the track. */
function SliderRow(p: {
  label: string;
  value: number;
  range: { min: number; max: number };
  onChange: (v: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const { min, max } = p.range;
  const frac = Math.min(1, Math.max(0, (p.value - min) / (max - min)));

  // keep the latest values for the responder, which is created once
  const ref = React.useRef({ width, min, max, onChange: p.onChange });
  ref.current = { width, min, max, onChange: p.onChange };

  const responder = React.useMemo(() => {
    const update = (x: number) => {
      const r = ref.current;
      if (r.width <= 0) {
        return;
      }
      const f = Math.min(1, Math.max(0, x / r.width));
      r.onChange(Math.round((r.min + f * (r.max - r.min)) * 100) / 100);
    };
    // A vertical swipe that starts on the slider must scroll the page, not
    // change the value: the value only follows horizontal drags and short taps,
    // and the ScrollView may take the gesture over at any time.
    let dragging = false;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => !dragging,
      onPanResponderGrant: () => {
        dragging = false;
      },
      onPanResponderMove: (e, g) => {
        if (
          !dragging &&
          Math.abs(g.dx) > 6 &&
          Math.abs(g.dx) > Math.abs(g.dy) * 1.5
        ) {
          dragging = true;
        }
        if (dragging) {
          update(e.nativeEvent.locationX);
        }
      },
      onPanResponderRelease: (e, g) => {
        if (!dragging && Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6) {
          update(e.nativeEvent.locationX); // tap
        }
        dragging = false;
      },
      onPanResponderTerminate: () => {
        dragging = false;
      },
    });
  }, []);

  return (
    <View style={styles.sliderRow}>
      <View style={styles.sliderHeader}>
        <Text style={styles.text}>{p.label}</Text>
        <Text style={styles.sliderValue}>{p.value.toFixed(2)}</Text>
      </View>
      <View
        style={styles.sliderHit}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        {...responder.panHandlers}
      >
        <View pointerEvents="none" style={styles.sliderTrack}>
          <View style={[styles.sliderFill, { width: `${frac * 100}%` }]} />
        </View>
        <View
          pointerEvents="none"
          style={[styles.sliderThumb, { left: frac * width - 12 }]}
        />
      </View>
    </View>
  );
}

function Field(p: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (v: string) => void;
  secure?: boolean;
  keyboardType?: 'default' | 'url' | 'number-pad';
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{p.label}</Text>
      <TextInput
        style={styles.input}
        value={p.value}
        onChangeText={p.onChange}
        placeholder={p.placeholder}
        placeholderTextColor={UI.dim}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry={p.secure}
        keyboardType={p.keyboardType ?? 'default'}
      />
    </View>
  );
}

function ColorField(p: {
  label: string;
  value: string;
  presets: string[];
  onChange: (v: string) => void;
}) {
  // Local text so half-typed values ("#00f") never reach the clock.
  const [text, setText] = useState(p.value);
  const valid = isValidHexColor(text);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{p.label}</Text>
      <View style={styles.wrap}>
        {p.presets.map(c => (
          <Pressable
            key={c}
            onPress={() => {
              setText(c);
              p.onChange(c);
            }}
            style={[
              styles.swatch,
              { backgroundColor: c },
              p.value.toLowerCase() === c && styles.swatchSelected,
            ]}
          />
        ))}
      </View>
      <TextInput
        style={[styles.input, !valid && styles.inputInvalid]}
        value={text}
        onChangeText={t => {
          setText(t);
          if (isValidHexColor(t)) {
            p.onChange(t.trim());
          }
        }}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={7}
        placeholder="#rrggbb"
        placeholderTextColor={UI.dim}
      />
    </View>
  );
}

function Stepper(p: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const change = (d: number) => p.onChange(clampFontSize(p.value + d));
  return (
    <View style={styles.toggleRow}>
      <Text style={styles.text}>{p.label}</Text>
      <View style={styles.stepper}>
        <Pressable
          style={styles.stepBtn}
          onPress={() => change(-p.step)}
          disabled={p.value <= p.min}
        >
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <Text style={[styles.text, styles.stepValue]}>{p.value}</Text>
        <Pressable
          style={styles.stepBtn}
          onPress={() => change(p.step)}
          disabled={p.value >= p.max}
        >
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: UI.bg },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#333',
  },
  title: { color: UI.text, fontSize: 18, fontWeight: '600' },
  topBtn: { color: UI.accent, fontSize: 17 },
  bold: { fontWeight: '700' },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingBottom: 48 },
  previewBox: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#333',
  },
  preview: {
    height: 180,
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#333',
  },
  section: { marginTop: 20 },
  sectionTitle: {
    color: UI.dim,
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: { backgroundColor: UI.card, borderRadius: 14, padding: 14 },
  text: { color: UI.text, fontSize: 16, flexShrink: 1 },
  label: { color: UI.dim, fontSize: 13, marginBottom: 6, marginTop: 6 },
  hint: { color: UI.dim, fontSize: 12, marginTop: 4, marginBottom: 4 },
  warn: { color: UI.bad, fontSize: 13, marginBottom: 6 },
  qrBox: { alignItems: 'center', marginTop: 8, gap: 6 },
  url: { fontSize: 18, fontWeight: '600' },
  field: { marginBottom: 8 },
  input: {
    backgroundColor: UI.input,
    color: UI.text,
    fontSize: 16,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  inputInvalid: { borderColor: UI.bad },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: '#444',
  },
  swatchSelected: { borderColor: UI.accent, borderWidth: 3 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: UI.input,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  chipSelected: { borderColor: UI.accent },
  chipText: { color: UI.text, fontSize: 15 },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  statusLine: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: {
    width: 40,
    height: 36,
    borderRadius: 8,
    backgroundColor: UI.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { color: UI.text, fontSize: 22 },
  paletteSwatch: {
    flexDirection: 'row',
    width: 50,
    height: 14,
    borderRadius: 4,
    overflow: 'hidden',
  },
  paletteStep: { flex: 1 },
  sliderRow: { paddingVertical: 6 },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sliderValue: { color: UI.dim, fontSize: 14 },
  sliderHit: { height: 40, justifyContent: 'center' },
  sliderTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: UI.input,
    overflow: 'hidden',
  },
  sliderFill: { height: 6, backgroundColor: UI.accent },
  sliderThumb: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: UI.text,
    top: 8,
  },
  stepValue: { minWidth: 56, textAlign: 'center' },
});
