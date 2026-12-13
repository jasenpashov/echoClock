import { applyEntityEvent, toWebSocketUrl } from '../src/ha/HaClient';
import { formatTime } from '../src/clock/useClock';
import {
  buildWhipUrl,
  clampFontSize,
  DEFAULT_SETTINGS,
  isValidHexColor,
  paletteColor,
  PALETTES,
  resolveFacing,
  sanitizeSettings,
} from '../src/settings/types';
import { preferCodec } from '../src/stream/sdp';

test('hex colors', () => {
  expect(isValidHexColor('#00ff00')).toBe(true);
  expect(isValidHexColor('#0f0')).toBe(true);
  expect(isValidHexColor('#00ff0')).toBe(false);
  expect(isValidHexColor('')).toBe(false);
  expect(isValidHexColor('red')).toBe(false);
});

test('font size never becomes NaN', () => {
  expect(clampFontSize(NaN)).toBe(DEFAULT_SETTINGS.fontSize);
  expect(clampFontSize(5)).toBe(40);
  expect(clampFontSize(5000)).toBe(600);
});

test('sanitizeSettings fills defaults and drops bad values', () => {
  const s = sanitizeSettings({
    color: 'bad',
    fontSize: 'x',
    font: 'nope',
    ha: { url: ' http://a ' },
  });
  expect(s.color).toBe(DEFAULT_SETTINGS.color);
  expect(s.fontSize).toBe(DEFAULT_SETTINGS.fontSize);
  expect(s.font).toBe(DEFAULT_SETTINGS.font);
  expect(s.ha.url).toBe('http://a');
  expect(s.ha.switchEntity).toBe(DEFAULT_SETTINGS.ha.switchEntity);
});

test('12/24h formatting', () => {
  const d = new Date(2026, 0, 1, 0, 5, 9);
  expect(formatTime(d, true)).toEqual({
    hours: '00',
    minutes: '05',
    seconds: '09',
    suffix: '',
  });
  expect(formatTime(d, false).hours).toBe('12');
  expect(formatTime(new Date(2026, 0, 1, 13, 0), false)).toMatchObject({
    hours: '01',
    suffix: 'PM',
  });
});

test('facing from HA state', () => {
  expect(resolveFacing('Front', 'back')).toBe('front');
  expect(resolveFacing('rear', 'front')).toBe('back');
  expect(resolveFacing('unknown', 'front')).toBe('front');
  expect(resolveFacing(undefined, 'back')).toBe('back');
});

test('urls', () => {
  expect(toWebSocketUrl('http://192.168.1.10:8123/')).toBe(
    'ws://192.168.1.10:8123/api/websocket',
  );
  expect(toWebSocketUrl('https://ha.local')).toBe(
    'wss://ha.local/api/websocket',
  );
  expect(
    buildWhipUrl({ ...DEFAULT_SETTINGS.ha, go2rtcUrl: 'http://h:1984/' }),
  ).toBe('http://h:1984/api/webrtc?dst=echoclock');
  expect(buildWhipUrl(DEFAULT_SETTINGS.ha)).toBeNull();
});

test('subscribe_entities events', () => {
  let s = applyEntityEvent(
    {},
    { a: { 'input_boolean.cam': { s: 'off', a: {} } } },
  );
  expect(s['input_boolean.cam']).toBe('off');
  s = applyEntityEvent(s, {
    c: { 'input_boolean.cam': { '+': { s: 'on', lc: 1 } } },
  });
  expect(s['input_boolean.cam']).toBe('on');
  s = applyEntityEvent(s, { c: { 'input_boolean.cam': { '+': { lu: 2 } } } });
  expect(s['input_boolean.cam']).toBe('on');
  s = applyEntityEvent(s, { r: ['input_boolean.cam'] });
  expect(s['input_boolean.cam']).toBe('unavailable');
});

test('preferCodec moves H264 (and its rtx) first', () => {
  const sdp = [
    'v=0',
    'm=audio 9 UDP/TLS/RTP/SAVPF 111',
    'a=rtpmap:111 opus/48000/2',
    'm=video 9 UDP/TLS/RTP/SAVPF 96 97 102 103',
    'a=rtpmap:96 VP8/90000',
    'a=rtpmap:97 rtx/90000',
    'a=fmtp:97 apt=96',
    'a=rtpmap:102 H264/90000',
    'a=rtpmap:103 rtx/90000',
    'a=fmtp:103 apt=102',
    '',
  ].join('\r\n');
  const out = preferCodec(sdp, 'video', 'H264');
  expect(out).toContain('m=video 9 UDP/TLS/RTP/SAVPF 102 103 96 97');
  expect(out).toContain('m=audio 9 UDP/TLS/RTP/SAVPF 111');
  expect(preferCodec(sdp, 'video', 'AV1')).toBe(sdp);
});

test('liquid glass settings are sanitized', () => {
  const s = sanitizeSettings({
    colorMode: 'liquid',
    liquidPalette: 'nope',
    liquidSpeed: 99,
    liquidRefraction: -1,
    liquidBrightness: 'x',
  });
  expect(s.colorMode).toBe('liquid');
  expect(s.liquidPalette).toBe(DEFAULT_SETTINGS.liquidPalette);
  expect(s.liquidSpeed).toBe(6);
  expect(s.liquidRefraction).toBe(0);
  expect(s.liquidBrightness).toBe(DEFAULT_SETTINGS.liquidBrightness);
  expect(sanitizeSettings({}).colorMode).toBe('solid');
  expect(sanitizeSettings({}).colorCycle).toBe(false);
  expect(sanitizeSettings({ colorCycle: true }).colorCycle).toBe(true);
  expect(sanitizeSettings({ colorCycle: 'yes' }).colorCycle).toBe(false);
});

test('palette swatch colours', () => {
  expect(paletteColor(PALETTES.rainbow, 0)).toBe('#ff4242');
  for (const p of Object.values(PALETTES)) {
    expect(paletteColor(p, 0.5)).toMatch(/^#[0-9a-f]{6}$/);
  }
});
