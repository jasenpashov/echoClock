/**
 * Moves the payload types of `codec` to the front of the m=<kind> line so the
 * remote side picks it. go2rtc / Home Assistant work best with H264 video.
 * Returns the SDP unchanged if the codec is not offered.
 */
export function preferCodec(
  sdp: string,
  kind: 'audio' | 'video',
  codec: string,
): string {
  const eol = sdp.includes('\r\n') ? '\r\n' : '\n';
  const lines = sdp.split(eol);
  const mIdx = lines.findIndex(l => l.startsWith(`m=${kind} `));
  if (mIdx < 0) {
    return sdp;
  }
  let end = lines.findIndex((l, i) => i > mIdx && l.startsWith('m='));
  if (end < 0) {
    end = lines.length;
  }

  const wanted = new Set<string>();
  const rtpmap = new RegExp(`^a=rtpmap:(\\d+) ${codec}/`, 'i');
  for (let i = mIdx + 1; i < end; i++) {
    const m = lines[i].match(rtpmap);
    if (m) {
      wanted.add(m[1]);
    }
  }
  if (wanted.size === 0) {
    return sdp;
  }
  // keep the matching RTX payloads (a=fmtp:<rtx> apt=<pt>) right after them
  for (let i = mIdx + 1; i < end; i++) {
    const m = lines[i].match(/^a=fmtp:(\d+) apt=(\d+)/);
    if (m && wanted.has(m[2])) {
      wanted.add(m[1]);
    }
  }

  const parts = lines[mIdx].split(' ');
  const header = parts.slice(0, 3);
  const payloads = parts.slice(3);
  const first = payloads.filter(p => wanted.has(p));
  const rest = payloads.filter(p => !wanted.has(p));
  lines[mIdx] = [...header, ...first, ...rest].join(' ');
  return lines.join(eol);
}
