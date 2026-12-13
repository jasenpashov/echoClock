import { Buffer } from 'buffer';

/**
 * Just enough HTTP/1.1 for the local viewer: one request per connection,
 * `Connection: close`, bodies by Content-Length. Pure functions, no sockets,
 * so they can be unit tested.
 */

export const MAX_HEADER_BYTES = 8 * 1024;
export const MAX_BODY_BYTES = 64 * 1024;

export type HttpRequest = {
  method: string;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  body: string;
};

export type ParseResult =
  | { kind: 'incomplete' }
  | { kind: 'error'; status: number; message: string }
  | { kind: 'request'; request: HttpRequest };

const HEADER_END = Buffer.from('\r\n\r\n');

export function parseHttpRequest(data: Buffer): ParseResult {
  const end = data.indexOf(HEADER_END);
  if (end < 0) {
    return data.length > MAX_HEADER_BYTES
      ? { kind: 'error', status: 431, message: 'Headers too large' }
      : { kind: 'incomplete' };
  }
  const head = data.slice(0, end).toString('latin1');
  const [requestLine, ...headerLines] = head.split('\r\n');
  const m = requestLine.match(/^([A-Z]+) (\S+) HTTP\/1\.[01]$/);
  if (!m) {
    return { kind: 'error', status: 400, message: 'Bad request line' };
  }
  const headers: Record<string, string> = {};
  for (const line of headerLines) {
    const i = line.indexOf(':');
    if (i > 0) {
      headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
    }
  }
  const length = Number(headers['content-length'] ?? 0);
  if (!Number.isInteger(length) || length < 0) {
    return { kind: 'error', status: 400, message: 'Bad Content-Length' };
  }
  if (length > MAX_BODY_BYTES) {
    return { kind: 'error', status: 413, message: 'Body too large' };
  }
  const bodyStart = end + HEADER_END.length;
  if (data.length < bodyStart + length) {
    return { kind: 'incomplete' };
  }
  const body = data.slice(bodyStart, bodyStart + length).toString('utf8');

  const [rawPath, rawQuery = ''] = m[2].split('?', 2);
  const query: Record<string, string> = {};
  for (const pair of rawQuery.split('&')) {
    if (!pair) {
      continue;
    }
    const [k, v = ''] = pair.split('=', 2);
    try {
      query[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
    } catch {
      // ignore malformed escapes
    }
  }
  return {
    kind: 'request',
    request: { method: m[1], path: rawPath, query, headers, body },
  };
}

export type HttpResponse = {
  status: number;
  body: string;
  contentType?: string;
  headers?: Record<string, string>;
};

const REASONS: Record<number, string> = {
  200: 'OK',
  204: 'No Content',
  400: 'Bad Request',
  401: 'Unauthorized',
  404: 'Not Found',
  405: 'Method Not Allowed',
  413: 'Payload Too Large',
  429: 'Too Many Requests',
  431: 'Request Header Fields Too Large',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
};

export function formatHttpResponse(r: HttpResponse): Buffer {
  const body = Buffer.from(r.body, 'utf8');
  const lines = [
    `HTTP/1.1 ${r.status} ${REASONS[r.status] ?? 'Status'}`,
    `Content-Type: ${r.contentType ?? 'text/plain; charset=utf-8'}`,
    `Content-Length: ${body.length}`,
    'Cache-Control: no-store',
    'Connection: close',
    ...Object.entries(r.headers ?? {}).map(([k, v]) => `${k}: ${v}`),
    '',
    '',
  ];
  return Buffer.concat([Buffer.from(lines.join('\r\n'), 'latin1'), body]);
}

export function json(status: number, value: unknown): HttpResponse {
  return {
    status,
    body: JSON.stringify(value),
    contentType: 'application/json; charset=utf-8',
  };
}
