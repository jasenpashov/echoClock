import {
  MediaStream,
  RTCPeerConnection,
  RTCSessionDescription,
  mediaDevices,
} from 'react-native-webrtc';
import { Facing } from '../settings/types';
import { preferCodec } from './sdp';

export type PublisherState = 'idle' | 'starting' | 'live' | 'error';

const ICE_GATHER_TIMEOUT_MS = 2000;
const HTTP_TIMEOUT_MS = 10000;

export type PublishOptions = {
  whipUrl: string;
  facing: Facing;
  width?: number;
  height?: number;
  fps?: number;
};

/**
 * Captures camera + microphone and publishes them to a WHIP endpoint
 * (go2rtc: POST http://<go2rtc>:1984/api/webrtc?dst=<stream>).
 * LAN only: no STUN/TURN, go2rtc answers with its own host candidates.
 */
export class WhipPublisher {
  private pc?: RTCPeerConnection;
  private stream?: MediaStream;
  private resourceUrl?: string;
  private closed = false;

  constructor(
    private readonly onState: (s: PublisherState, error?: string) => void,
  ) {}

  async start(opts: PublishOptions): Promise<void> {
    this.closed = false;
    this.onState('starting');

    const stream = await mediaDevices.getUserMedia({
      audio: true,
      video: {
        facingMode: opts.facing === 'front' ? 'user' : 'environment',
        width: opts.width ?? 1280,
        height: opts.height ?? 720,
        frameRate: opts.fps ?? 15,
      },
    });
    this.stream = stream;
    this.assertOpen();

    const pc = new RTCPeerConnection({ iceServers: [] });
    this.pc = pc;
    for (const track of stream.getTracks()) {
      pc.addTransceiver(track, { direction: 'sendonly', streams: [stream] });
    }

    pc.addEventListener('connectionstatechange', () => {
      if (this.pc !== pc) {
        return;
      }
      switch (pc.connectionState) {
        case 'connected':
          this.onState('live');
          break;
        case 'failed':
        case 'closed':
          this.onState('error', `WebRTC ${pc.connectionState}`);
          break;
      }
    });

    const offer = await pc.createOffer({});
    const sdp = preferCodec(offer.sdp, 'video', 'H264');
    await pc.setLocalDescription(
      new RTCSessionDescription({ type: 'offer', sdp }),
    );
    await waitForIceGathering(pc);
    this.assertOpen();

    const localSdp = pc.localDescription?.sdp ?? sdp;
    const res = await fetchWithTimeout(opts.whipUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/sdp' },
      body: localSdp,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`go2rtc HTTP ${res.status} ${body}`.trim());
    }
    const location = res.headers.get('Location');
    if (location) {
      this.resourceUrl = resolveUrl(opts.whipUrl, location);
    }
    const answer = await res.text();
    this.assertOpen();
    await pc.setRemoteDescription(
      new RTCSessionDescription({ type: 'answer', sdp: answer }),
    );
  }

  async stop(): Promise<void> {
    this.closed = true;
    const pc = this.pc;
    const stream = this.stream;
    const resource = this.resourceUrl;
    this.pc = undefined;
    this.stream = undefined;
    this.resourceUrl = undefined;

    try {
      pc?.close();
    } catch {}
    try {
      stream?.getTracks().forEach(t => t.stop());
      stream?.release();
    } catch {}
    if (resource) {
      fetchWithTimeout(resource, { method: 'DELETE' }).catch(() => {});
    }
    this.onState('idle');
  }

  private assertOpen() {
    if (this.closed) {
      throw new Error('stopped');
    }
  }
}

function waitForIceGathering(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') {
    return Promise.resolve();
  }
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => {
      if (pc.iceGatheringState === 'complete') {
        done();
      }
    };
    // On a LAN host candidates arrive almost instantly; don't wait forever.
    const timer = setTimeout(done, ICE_GATHER_TIMEOUT_MS);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), HTTP_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function resolveUrl(base: string, location: string): string {
  if (/^https?:\/\//i.test(location)) {
    return location;
  }
  const origin = base.match(/^https?:\/\/[^/]+/i)?.[0] ?? '';
  return location.startsWith('/') ? origin + location : `${origin}/${location}`;
}
