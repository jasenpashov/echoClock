import { Buffer } from 'buffer';
import { formatHttpResponse, parseHttpRequest } from '../src/local/http';
import { PinGuard } from '../src/local/PinGuard';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../src/settings/types';

const req = (s: string) => Buffer.from(s, 'utf8');

test('parses a GET request with query', () => {
  const r = parseHttpRequest(
    req('GET /a/b?x=1&y=hello%20world HTTP/1.1\r\nHost: x\r\n\r\n'),
  );
  expect(r.kind).toBe('request');
  if (r.kind === 'request') {
    expect(r.request.method).toBe('GET');
    expect(r.request.path).toBe('/a/b');
    expect(r.request.query).toEqual({ x: '1', y: 'hello world' });
    expect(r.request.headers.host).toBe('x');
  }
});

test('waits for the whole body, then parses it as utf8', () => {
  const body = JSON.stringify({ pin: '1234', sdp: 'v=0 ж' });
  const len = Buffer.byteLength(body);
  const full = `POST /api/offer HTTP/1.1\r\nContent-Length: ${len}\r\n\r\n${body}`;
  const bytes = req(full);
  expect(parseHttpRequest(bytes.slice(0, 20)).kind).toBe('incomplete');
  expect(parseHttpRequest(bytes.slice(0, bytes.length - 3)).kind).toBe(
    'incomplete',
  );
  const r = parseHttpRequest(bytes);
  expect(r.kind === 'request' && JSON.parse(r.request.body).sdp).toBe('v=0 ж');
});

test('rejects bad and oversized requests', () => {
  expect(parseHttpRequest(req('NONSENSE\r\n\r\n'))).toMatchObject({
    kind: 'error',
    status: 400,
  });
  expect(
    parseHttpRequest(req('POST / HTTP/1.1\r\nContent-Length: 999999\r\n\r\n')),
  ).toMatchObject({ kind: 'error', status: 413 });
  expect(parseHttpRequest(Buffer.alloc(9000, 65))).toMatchObject({
    kind: 'error',
    status: 431,
  });
});

test('formats a response with the byte length of the body', () => {
  const out = formatHttpResponse({ status: 200, body: 'ж' }).toString('utf8');
  expect(out.startsWith('HTTP/1.1 200 OK\r\n')).toBe(true);
  expect(out).toContain('Content-Length: 2\r\n');
  expect(out.endsWith('\r\n\r\nж')).toBe(true);
});

test('PIN guard locks an address after repeated failures', () => {
  let now = 0;
  const g = new PinGuard(3, 1000, () => now);
  expect(g.check('a', '0000', '1234')).toBe(false);
  expect(g.check('a', '1111', '1234')).toBe(false);
  expect(g.check('a', '2222', '1234')).toBe(false);
  expect(g.lockedFor('a')).toBe(1000);
  expect(g.check('a', '1234', '1234')).toBe(false); // locked, even if right
  expect(g.check('b', '1234', '1234')).toBe(true); // other address unaffected
  now = 1001;
  expect(g.check('a', '1234', '1234')).toBe(true);
  expect(g.check('a', undefined, '1234')).toBe(false);
  expect(new PinGuard().check('a', '', '')).toBe(false); // empty PIN never matches
});

test('local viewer settings are sanitized', () => {
  expect(sanitizeSettings({}).localViewer).toEqual(
    DEFAULT_SETTINGS.localViewer,
  );
  expect(
    sanitizeSettings({ localViewer: { enabled: true, pin: '12ab', port: 80 } })
      .localViewer,
  ).toEqual({ enabled: true, pin: '', port: 8080 });
  expect(
    sanitizeSettings({
      localViewer: { enabled: true, pin: '4821', port: 9000 },
    }).localViewer,
  ).toEqual({ enabled: true, pin: '4821', port: 9000 });
});
