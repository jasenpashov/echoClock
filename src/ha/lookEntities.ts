import {
  FONTS,
  FontKey,
  LIQUID_RANGES,
  PALETTES,
  PaletteKey,
  Settings,
  isValidHexColor,
} from '../settings/types';
import { EntityStates } from './HaClient';

/**
 * Clock look controlled from Home Assistant helpers.
 * All entity ids are `<domain>.<prefix>_<name>`; any of them may be missing.
 * HA is the source of truth: a changed helper updates the clock, and saving the
 * settings on the phone writes the values back to the helpers that exist.
 */

export const COLOR_MODE_OPTIONS = ['Solid', 'Flowing colours', 'Liquid glass'];

type Kind = 'select' | 'number' | 'text' | 'boolean';

type LookField = {
  name: string;
  kind: Kind;
  /** HA state → settings patch, or null when the state can't be used. */
  read: (state: string) => Partial<Settings> | null;
  /** Current settings → HA state, in the form HA reports it. */
  write: (s: Settings) => string;
};

const DOMAIN: Record<Kind, string> = {
  select: 'input_select',
  number: 'input_number',
  text: 'input_text',
  boolean: 'input_boolean',
};

const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');

function byLabel<K extends string>(
  table: Record<K, { label: string }>,
  state: string,
): K | null {
  const n = norm(state);
  for (const key of Object.keys(table) as K[]) {
    if (norm(key) === n || norm(table[key].label) === n) {
      return key;
    }
  }
  return null;
}

function numberField(
  name: string,
  key: 'liquidSpeed' | 'liquidRefraction' | 'liquidBrightness',
  range: { min: number; max: number },
): LookField {
  return {
    name,
    kind: 'number',
    read: state => {
      const v = parseFloat(state);
      if (!Number.isFinite(v)) {
        return null;
      }
      return { [key]: Math.min(range.max, Math.max(range.min, v)) };
    },
    write: s => String(s[key]),
  };
}

function booleanField(
  name: string,
  key: 'showSeconds' | 'showDate' | 'use24h',
): LookField {
  return {
    name,
    kind: 'boolean',
    read: state =>
      state === 'on' || state === 'off' ? { [key]: state === 'on' } : null,
    write: s => (s[key] ? 'on' : 'off'),
  };
}

export const LOOK_FIELDS: LookField[] = [
  {
    name: 'color_mode',
    kind: 'select',
    read: state => {
      const n = norm(state);
      if (n.includes('liquid') || n.includes('glass')) {
        return { colorMode: 'liquid' };
      }
      if (n.includes('flow')) {
        return { colorMode: 'solid', colorCycle: true };
      }
      if (n.includes('solid')) {
        return { colorMode: 'solid', colorCycle: false };
      }
      return null;
    },
    write: s =>
      s.colorMode === 'liquid'
        ? COLOR_MODE_OPTIONS[2]
        : s.colorCycle
        ? COLOR_MODE_OPTIONS[1]
        : COLOR_MODE_OPTIONS[0],
  },
  {
    name: 'palette',
    kind: 'select',
    read: state => {
      const key = byLabel<PaletteKey>(PALETTES, state);
      return key ? { liquidPalette: key } : null;
    },
    write: s => PALETTES[s.liquidPalette].label,
  },
  numberField('speed', 'liquidSpeed', LIQUID_RANGES.speed),
  numberField('refraction', 'liquidRefraction', LIQUID_RANGES.refraction),
  numberField('brightness', 'liquidBrightness', LIQUID_RANGES.brightness),
  {
    name: 'font',
    kind: 'select',
    read: state => {
      const key = byLabel<FontKey>(FONTS, state);
      return key ? { font: key } : null;
    },
    write: s => FONTS[s.font].label,
  },
  {
    name: 'color',
    kind: 'text',
    read: state => {
      const v = state.trim();
      return isValidHexColor(v) ? { color: v.toLowerCase() } : null;
    },
    write: s => s.color.toLowerCase(),
  },
  booleanField('show_seconds', 'showSeconds'),
  booleanField('show_date', 'showDate'),
];

/** "input_boolean.living_room_echoclock_camera" → "living_room_echoclock" */
export function suggestLookPrefix(switchEntity: string): string {
  const m = /^[a-z_]+\.([a-z0-9_]+?)(_camera)?$/.exec(switchEntity.trim());
  return m ? m[1] : '';
}

export function isValidLookPrefix(prefix: string): boolean {
  return /^[a-z0-9_]+$/.test(prefix);
}

export function lookEntityId(prefix: string, f: LookField): string {
  return `${DOMAIN[f.kind]}.${prefix}_${f.name}`;
}

export function lookEntityIds(prefix: string): string[] {
  if (!isValidLookPrefix(prefix)) {
    return [];
  }
  return LOOK_FIELDS.map(f => lookEntityId(prefix, f));
}

const usable = (state: string | undefined): state is string =>
  state !== undefined && state !== 'unavailable' && state !== 'unknown';

/**
 * Settings patch for the helpers whose state changed since `prev`.
 * Only changes are applied, so a local edit isn't reverted by an old HA value.
 */
export function lookPatchFromHa(
  prefix: string,
  prev: EntityStates,
  next: EntityStates,
): Partial<Settings> | null {
  let patch: Partial<Settings> | null = null;
  for (const f of LOOK_FIELDS) {
    const id = lookEntityId(prefix, f);
    const state = next[id];
    if (!isValidLookPrefix(prefix) || !usable(state) || state === prev[id]) {
      continue;
    }
    const p = f.read(state);
    if (p) {
      patch = { ...(patch ?? {}), ...p };
    }
  }
  return patch;
}

export type ServiceCall = {
  domain: string;
  service: string;
  data: Record<string, unknown>;
};

/** Service calls that write the settings to the helpers that exist and differ. */
export function lookServiceCalls(
  prefix: string,
  s: Settings,
  states: EntityStates,
): ServiceCall[] {
  if (!isValidLookPrefix(prefix)) {
    return [];
  }
  const calls: ServiceCall[] = [];
  for (const f of LOOK_FIELDS) {
    const entity_id = lookEntityId(prefix, f);
    const state = states[entity_id];
    if (!usable(state)) {
      continue;
    }
    const want = f.write(s);
    const same =
      f.kind === 'number'
        ? Math.abs(parseFloat(state) - parseFloat(want)) < 0.005
        : norm(state) === norm(want);
    if (same) {
      continue;
    }
    const domain = DOMAIN[f.kind];
    if (f.kind === 'select') {
      calls.push({
        domain,
        service: 'select_option',
        data: { entity_id, option: want },
      });
    } else if (f.kind === 'boolean') {
      calls.push({
        domain,
        service: want === 'on' ? 'turn_on' : 'turn_off',
        data: { entity_id },
      });
    } else {
      calls.push({
        domain,
        service: 'set_value',
        data: { entity_id, value: f.kind === 'number' ? Number(want) : want },
      });
    }
  }
  return calls;
}

/**
 * Entity that picks the camera side: the one set explicitly in the settings,
 * else `input_select.<prefix>_camera_side` when a look prefix is set.
 */
export function cameraSideEntity(ha: {
  facingEntity: string;
  lookPrefix: string;
}): string {
  if (ha.facingEntity) {
    return ha.facingEntity;
  }
  return isValidLookPrefix(ha.lookPrefix)
    ? `input_select.${ha.lookPrefix}_camera_side`
    : '';
}

const SIDE_WORDS: Array<[string, string]> = [
  ['back', 'front'],
  ['Back', 'Front'],
  ['rear', 'front'],
  ['environment', 'user'],
  ['задна', 'предна'],
  ['Задна', 'Предна'],
];

/** The option to select for `want`, in the same wording the helper already uses. */
export function cameraSideOption(
  want: 'front' | 'back',
  currentState: string,
): string {
  const pair = SIDE_WORDS.find(p => p.includes(currentState)) ?? SIDE_WORDS[0];
  return want === 'back' ? pair[0] : pair[1];
}
