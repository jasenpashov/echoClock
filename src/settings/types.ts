export type FontKey =
  | 'robotoMono'
  | 'robotoCondensed'
  | 'sourceCodePro'
  | 'dmMono'
  | 'robotoThin'
  | 'tiny5';

export type FontDef = {
  label: string;
  family: string;
  /** Approximate width of one digit as a fraction of the font size. Used for auto-fit. */
  digitWidth: number;
};

// Only fonts that are already bundled in assets/fonts.
export const FONTS: Record<FontKey, FontDef> = {
  robotoMono: {
    label: 'Roboto Mono',
    family: 'RobotoMono-Bold',
    digitWidth: 0.6,
  },
  robotoCondensed: {
    label: 'Roboto Condensed',
    family: 'RobotoCondensed-Bold',
    digitWidth: 0.52,
  },
  sourceCodePro: {
    label: 'Source Code Pro',
    family: 'SourceCodePro-Bold',
    digitWidth: 0.6,
  },
  dmMono: { label: 'DM Mono', family: 'DMMono-Medium', digitWidth: 0.6 },
  robotoThin: { label: 'Roboto Thin', family: 'Roboto-Thin', digitWidth: 0.56 },
  tiny5: { label: 'Tiny5 (pixel)', family: 'Tiny5-Regular', digitWidth: 0.62 },
};

export type Facing = 'front' | 'back';

export type HaSettings = {
  /** Home Assistant base URL, e.g. http://192.168.1.10:8123 */
  url: string;
  /** Long-lived access token from the HA user profile. */
  token: string;
  /** go2rtc API base URL, e.g. http://192.168.1.10:1984 */
  go2rtcUrl: string;
  /** go2rtc stream name the phone publishes to. */
  streamName: string;
  /** Entity that turns streaming on/off (input_boolean, switch, ...). */
  switchEntity: string;
  /** Optional entity (input_select / select) whose state says "front" or "back". */
  facingEntity: string;
  /**
   * Helpers that control the clock look are named `<domain>.<lookPrefix>_<name>`,
   * e.g. input_select.echoclock_color_mode. Empty = look is not controlled from HA.
   */
  lookPrefix: string;
};

/** solid = one colour; liquid = flowing colours refracted through glass digits. */
export type ColorMode = 'solid' | 'liquid';

export type PaletteKey = 'rainbow' | 'ocean' | 'fire' | 'aurora' | 'candy';

type Vec3 = [number, number, number];

/** Cosine palette: colour(t) = a + b·cos(2π(c·t + d)), per RGB channel. */
export type PaletteDef = { label: string; a: Vec3; b: Vec3; c: Vec3; d: Vec3 };

export const PALETTES: Record<PaletteKey, PaletteDef> = {
  rainbow: {
    label: 'Rainbow',
    a: [0.5, 0.5, 0.5],
    b: [0.5, 0.5, 0.5],
    c: [1, 1, 1],
    d: [0, 0.33, 0.67],
  },
  ocean: {
    label: 'Ocean',
    a: [0.15, 0.45, 0.7],
    b: [0.15, 0.35, 0.3],
    c: [1, 1, 1],
    d: [0, 0.1, 0.25],
  },
  fire: {
    label: 'Fire',
    a: [0.8, 0.4, 0.12],
    b: [0.2, 0.35, 0.12],
    c: [1, 1, 1],
    d: [0, 0.08, 0.15],
  },
  aurora: {
    label: 'Aurora',
    a: [0.35, 0.6, 0.55],
    b: [0.35, 0.4, 0.35],
    c: [1, 1, 1],
    d: [0.55, 0.05, 0.3],
  },
  candy: {
    label: 'Candy',
    a: [0.85, 0.65, 0.85],
    b: [0.15, 0.3, 0.15],
    c: [1, 1, 1],
    d: [0, 0.33, 0.67],
  },
};

/** Sample a palette at t (0..1) as #rrggbb, for swatches in the settings. */
export function paletteColor(p: PaletteDef, t: number): string {
  const ch = (i: number) => {
    const v = p.a[i] + p.b[i] * Math.cos(2 * Math.PI * (p.c[i] * t + p.d[i]));
    return Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

export const LIQUID_RANGES = {
  speed: { min: 0.2, max: 6 },
  refraction: { min: 0, max: 3 },
  brightness: { min: 0.5, max: 2 },
};

/** Built-in viewer: the phone serves a page, browsers on the LAN watch with a PIN. */
export type LocalViewerSettings = {
  enabled: boolean;
  /** 4–8 digits; the server doesn't start without one. */
  pin: string;
  port: number;
};

export function isValidPin(pin: string): boolean {
  return /^\d{4,8}$/.test(pin);
}

export function isValidPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1024 && port <= 65535;
}

export type Settings = {
  localViewer: LocalViewerSettings;
  colorMode: ColorMode;
  /** Solid mode only: the digit colour slowly cycles through the palette. */
  colorCycle: boolean;
  liquidPalette: PaletteKey;
  liquidSpeed: number;
  liquidRefraction: number;
  liquidBrightness: number;
  color: string;
  background: string;
  font: FontKey;
  autoSize: boolean;
  fontSize: number;
  use24h: boolean;
  showSeconds: boolean;
  showDate: boolean;
  ha: HaSettings;
  defaultFacing: Facing;
  showStreamIndicator: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  localViewer: { enabled: false, pin: '', port: 8080 },
  colorMode: 'solid',
  colorCycle: false,
  liquidPalette: 'rainbow',
  liquidSpeed: 2.5,
  liquidRefraction: 1.8,
  liquidBrightness: 1.25,
  color: '#00ff00',
  background: '#000000',
  font: 'robotoMono',
  autoSize: true,
  fontSize: 300,
  use24h: true,
  showSeconds: false,
  showDate: false,
  ha: {
    url: '',
    token: '',
    go2rtcUrl: '',
    streamName: 'echoclock',
    switchEntity: 'input_boolean.echoclock_camera',
    facingEntity: '',
    lookPrefix: '',
  },
  defaultFacing: 'back',
  showStreamIndicator: true,
};

export const MIN_FONT_SIZE = 40;
export const MAX_FONT_SIZE = 600;

export const COLOR_PRESETS = [
  '#00ff00',
  '#ffffff',
  '#ff3b30',
  '#ffb000',
  '#00d0ff',
  '#7f5cff',
  '#ff4fd8',
  '#000000',
];

export const BACKGROUND_PRESETS = [
  '#000000',
  '#101418',
  '#1c1c1e',
  '#0b2545',
  '#2b0b0b',
  '#ffffff',
];

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isValidHexColor(value: string): boolean {
  return HEX.test(value.trim());
}

export function clampFontSize(n: number): number {
  if (!Number.isFinite(n)) {
    return DEFAULT_SETTINGS.fontSize;
  }
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(n)));
}

function cleanPrefix(v: string): string {
  const p = v.trim().toLowerCase();
  return /^[a-z0-9_]*$/.test(p) ? p : '';
}

/** Merge stored (possibly old or partial) settings with defaults and drop bad values. */
export function sanitizeSettings(raw: unknown): Settings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>;
  const ha = (
    s.ha && typeof s.ha === 'object' ? s.ha : {}
  ) as Partial<HaSettings>;
  const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  const num = (v: unknown, d: number, r: { min: number; max: number }) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.min(r.max, Math.max(r.min, v))
      : d;
  const D = DEFAULT_SETTINGS;
  const lv = (
    s.localViewer && typeof s.localViewer === 'object' ? s.localViewer : {}
  ) as Partial<LocalViewerSettings>;
  const pin = str(lv.pin, '').trim();
  return {
    localViewer: {
      enabled: bool(lv.enabled, D.localViewer.enabled),
      pin: /^\d{0,8}$/.test(pin) ? pin : D.localViewer.pin,
      port:
        typeof lv.port === 'number' && isValidPort(lv.port)
          ? lv.port
          : D.localViewer.port,
    },
    colorMode: s.colorMode === 'liquid' ? 'liquid' : 'solid',
    colorCycle: bool(s.colorCycle, D.colorCycle),
    liquidPalette:
      s.liquidPalette && s.liquidPalette in PALETTES
        ? s.liquidPalette
        : D.liquidPalette,
    liquidSpeed: num(s.liquidSpeed, D.liquidSpeed, LIQUID_RANGES.speed),
    liquidRefraction: num(
      s.liquidRefraction,
      D.liquidRefraction,
      LIQUID_RANGES.refraction,
    ),
    liquidBrightness: num(
      s.liquidBrightness,
      D.liquidBrightness,
      LIQUID_RANGES.brightness,
    ),
    color: isValidHexColor(str(s.color, '')) ? s.color! : D.color,
    background: isValidHexColor(str(s.background, ''))
      ? s.background!
      : D.background,
    font: s.font && s.font in FONTS ? s.font : D.font,
    autoSize: bool(s.autoSize, D.autoSize),
    fontSize: clampFontSize(
      typeof s.fontSize === 'number' ? s.fontSize : D.fontSize,
    ),
    use24h: bool(s.use24h, D.use24h),
    showSeconds: bool(s.showSeconds, D.showSeconds),
    showDate: bool(s.showDate, D.showDate),
    ha: {
      url: str(ha.url, D.ha.url).trim(),
      token: str(ha.token, D.ha.token).trim(),
      go2rtcUrl: str(ha.go2rtcUrl, D.ha.go2rtcUrl).trim(),
      streamName: str(ha.streamName, D.ha.streamName).trim(),
      switchEntity: str(ha.switchEntity, D.ha.switchEntity).trim(),
      facingEntity: str(ha.facingEntity, D.ha.facingEntity).trim(),
      lookPrefix: cleanPrefix(str(ha.lookPrefix, D.ha.lookPrefix)),
    },
    defaultFacing: s.defaultFacing === 'front' ? 'front' : 'back',
    showStreamIndicator: bool(s.showStreamIndicator, D.showStreamIndicator),
  };
}

/** Accepts "front", "back", "rear", "user", "environment" (any case) from an HA entity state. */
export function resolveFacing(
  state: string | undefined,
  fallback: Facing,
): Facing {
  if (!state) {
    return fallback;
  }
  const v = state.toLowerCase();
  if (v.includes('front') || v === 'user' || v.includes('предна')) {
    return 'front';
  }
  if (
    v.includes('back') ||
    v.includes('rear') ||
    v === 'environment' ||
    v.includes('задна')
  ) {
    return 'back';
  }
  return fallback;
}

export function trimSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function buildWhipUrl(ha: HaSettings): string | null {
  if (!ha.go2rtcUrl || !ha.streamName) {
    return null;
  }
  return `${trimSlash(ha.go2rtcUrl)}/api/webrtc?dst=${encodeURIComponent(
    ha.streamName,
  )}`;
}
