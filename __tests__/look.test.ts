import {
  cameraSideEntity,
  cameraSideOption,
  lookEntityIds,
  lookPatchFromHa,
  lookServiceCalls,
  suggestLookPrefix,
} from '../src/ha/lookEntities';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../src/settings/types';

const P = 'living_room_echoclock';

test('suggests the prefix from the camera switch', () => {
  expect(suggestLookPrefix('input_boolean.living_room_echoclock_camera')).toBe(
    P,
  );
  expect(suggestLookPrefix('input_boolean.clock')).toBe('clock');
  expect(suggestLookPrefix('')).toBe('');
});

test('entity ids', () => {
  const ids = lookEntityIds(P);
  expect(ids).toContain(`input_select.${P}_color_mode`);
  expect(ids).toContain(`input_number.${P}_speed`);
  expect(ids).toContain(`input_text.${P}_color`);
  expect(ids).toContain(`input_boolean.${P}_show_seconds`);
  expect(lookEntityIds('')).toEqual([]);
  expect(lookEntityIds('Bad Prefix')).toEqual([]);
});

test('HA states become settings, only when changed', () => {
  const states = {
    [`input_select.${P}_color_mode`]: 'Flowing colours',
    [`input_select.${P}_palette`]: 'Aurora',
    [`input_number.${P}_speed`]: '9.0', // clamped
    [`input_select.${P}_font`]: 'Tiny5 (pixel)',
    [`input_text.${P}_color`]: '#FF0000',
    [`input_boolean.${P}_show_date`]: 'on',
    [`input_number.${P}_brightness`]: 'unavailable',
  };
  expect(lookPatchFromHa(P, {}, states)).toEqual({
    colorMode: 'solid',
    colorCycle: true,
    liquidPalette: 'aurora',
    liquidSpeed: 6,
    font: 'tiny5',
    color: '#ff0000',
    showDate: true,
  });
  expect(lookPatchFromHa(P, states, states)).toBeNull();
  const next = { ...states, [`input_select.${P}_color_mode`]: 'Liquid glass' };
  expect(lookPatchFromHa(P, states, next)).toEqual({ colorMode: 'liquid' });
  expect(
    lookPatchFromHa(P, {}, { [`input_select.${P}_palette`]: 'nonsense' }),
  ).toBeNull();
});

test('settings are written only to helpers that exist and differ', () => {
  const s = {
    ...DEFAULT_SETTINGS,
    colorMode: 'liquid' as const,
    liquidSpeed: 3.5,
    showSeconds: true,
  };
  const states = {
    [`input_select.${P}_color_mode`]: 'Solid',
    [`input_number.${P}_speed`]: '3.5',
    [`input_boolean.${P}_show_seconds`]: 'off',
  };
  expect(lookServiceCalls(P, s, states)).toEqual([
    {
      domain: 'input_select',
      service: 'select_option',
      data: {
        entity_id: `input_select.${P}_color_mode`,
        option: 'Liquid glass',
      },
    },
    {
      domain: 'input_boolean',
      service: 'turn_on',
      data: { entity_id: `input_boolean.${P}_show_seconds` },
    },
  ]);
  expect(lookServiceCalls('', s, states)).toEqual([]);
});

test('lookPrefix is sanitized', () => {
  expect(
    sanitizeSettings({ ha: { lookPrefix: ' Echo_1 ' } }).ha.lookPrefix,
  ).toBe('echo_1');
  expect(sanitizeSettings({ ha: { lookPrefix: 'a.b' } }).ha.lookPrefix).toBe(
    '',
  );
  expect(sanitizeSettings({}).ha.lookPrefix).toBe('');
});

test('camera side entity and option wording', () => {
  expect(cameraSideEntity({ facingEntity: '', lookPrefix: P })).toBe(
    `input_select.${P}_camera_side`,
  );
  expect(cameraSideEntity({ facingEntity: 'select.cam', lookPrefix: P })).toBe(
    'select.cam',
  );
  expect(cameraSideEntity({ facingEntity: '', lookPrefix: '' })).toBe('');
  expect(cameraSideOption('front', 'back')).toBe('front');
  expect(cameraSideOption('front', 'Back')).toBe('Front');
  expect(cameraSideOption('back', 'user')).toBe('environment');
  expect(cameraSideOption('front', 'задна')).toBe('предна');
  expect(cameraSideOption('back', 'whatever')).toBe('back');
});
