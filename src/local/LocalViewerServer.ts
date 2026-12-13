import { RTCPeerConnection, RTCSessionDescription } from 'react-native-webrtc';
import { Facing } from '../settings/types';
import {
  acquireCamera,
  currentFacing,
  releaseCamera,
  setCameraFacing,
} from '../stream/cameraSource';
import { ensureAvPermissions } from '../stream/permissions';
import { preferCodec } from '../stream/sdp';
import { waitForIceGathering } from '../stream/WhipPublisher';
import { HttpServer } from './HttpServer';
import { HttpRequest, HttpResponse, json } from './http';
import { PinGuard } from './PinGuard';
import { VIEWER_PAGE } from './viewerPage';

export const MAX_VIEWERS = 3;
/** A viewer that stops pinging (tab closed, Wi-Fi gone) is dropped after this. */
const SESSION_TIMEOUT_MS = 15000;

type Session = {
  id: string;
  pc: RTCPeerConnection;
  lastSeen: number;
};

export type LocalViewerOptions = {
  port: number;
  pin: string;
  /** Camera side for the first viewer (HA helper or the settings default). */
  defaultFacing: () => Facing;
  onViewers: (count: number) => void;
};

/**
 * Serves the viewer page and does WHIP-style signalling for it:
 * the browser POSTs its offer (+ PIN), the phone answers in the HTTP response.
 * Each viewer gets its own RTCPeerConnection; all share one camera capture.
 */
export class LocalViewerServer {
  private http = new HttpServer((req, addr) => this.handle(req, addr));
  private sessions = new Map<string, Session>();
  private guard = new PinGuard();
  private sweepTimer?: ReturnType<typeof setInterval>;

  constructor(private opts: LocalViewerOptions) {}

  async start(): Promise<void> {
    await this.http.start(this.opts.port);
    this.sweepTimer = setInterval(() => this.sweep(), 5000);
  }

  stop(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
    }
    this.http.stop();
    [...this.sessions.keys()].forEach(id => this.endSession(id));
  }

  private async handle(req: HttpRequest, addr: string): Promise<HttpResponse> {
    if (
      req.method === 'GET' &&
      (req.path === '/' || req.path === '/index.html')
    ) {
      return {
        status: 200,
        body: VIEWER_PAGE,
        contentType: 'text/html; charset=utf-8',
      };
    }
    if (req.method === 'GET' && req.path === '/favicon.ico') {
      return { status: 204, body: '' };
    }
    if (req.method !== 'POST' || !req.path.startsWith('/api/')) {
      return { status: 404, body: 'Not found' };
    }

    let body: any = {};
    try {
      body = req.body ? JSON.parse(req.body) : {};
    } catch {
      return json(400, { error: 'Bad JSON' });
    }

    switch (req.path) {
      case '/api/offer':
        return this.offer(body, addr);
      case '/api/ping': {
        const s = this.sessions.get(String(body.session));
        if (!s) {
          return json(404, { error: 'No such session' });
        }
        s.lastSeen = Date.now();
        return json(200, { ok: true });
      }
      case '/api/close':
        this.endSession(String(body.session));
        return json(200, { ok: true });
      case '/api/camera': {
        if (!this.sessions.has(String(body.session))) {
          return json(404, { error: 'No such session' });
        }
        const want: Facing = body.facing === 'front' ? 'front' : 'back';
        await setCameraFacing(want);
        return json(200, { facing: currentFacing() });
      }
      default:
        return json(404, { error: 'Not found' });
    }
  }

  private async offer(body: any, addr: string): Promise<HttpResponse> {
    const wait = this.guard.lockedFor(addr);
    if (wait > 0) {
      return json(429, {
        error: `Too many wrong PINs. Try again in ${Math.ceil(
          wait / 60000,
        )} min.`,
      });
    }
    if (!this.guard.check(addr, body.pin, this.opts.pin)) {
      return json(401, { error: 'Wrong PIN' });
    }
    if (typeof body.sdp !== 'string' || !body.sdp.startsWith('v=')) {
      return json(400, { error: 'Missing SDP offer' });
    }
    if (this.sessions.size >= MAX_VIEWERS) {
      return json(503, { error: `Already ${MAX_VIEWERS} viewers watching` });
    }
    const granted = await ensureAvPermissions().catch(() => false);
    if (!granted) {
      return json(503, { error: 'Camera permission not granted on the clock' });
    }

    let stream;
    try {
      stream = await acquireCamera(
        this.sessions.size > 0 ? currentFacing() : this.opts.defaultFacing(),
      );
    } catch (e: any) {
      return json(503, { error: `Camera unavailable: ${e?.message ?? e}` });
    }

    const id = randomId();
    const pc = new RTCPeerConnection({ iceServers: [] });
    const session: Session = { id, pc, lastSeen: Date.now() };
    this.sessions.set(id, session);
    this.opts.onViewers(this.sessions.size);

    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.endSession(id);
      }
    });

    try {
      // Hardware H264 is cheaper for an old phone than software VP8.
      const offer = preferCodec(body.sdp, 'video', 'H264');
      await pc.setRemoteDescription(
        new RTCSessionDescription({ type: 'offer', sdp: offer }),
      );
      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGathering(pc);
      return json(200, {
        session: id,
        sdp: pc.localDescription?.sdp ?? answer.sdp,
        facing: currentFacing(),
      });
    } catch (e: any) {
      this.endSession(id);
      return json(500, { error: `WebRTC: ${e?.message ?? e}` });
    }
  }

  private endSession(id: string) {
    const s = this.sessions.get(id);
    if (!s) {
      return;
    }
    this.sessions.delete(id);
    try {
      s.pc.close();
    } catch {}
    releaseCamera();
    this.opts.onViewers(this.sessions.size);
  }

  private sweep() {
    const now = Date.now();
    for (const s of [...this.sessions.values()]) {
      if (now - s.lastSeen > SESSION_TIMEOUT_MS) {
        this.endSession(s.id);
      }
    }
  }
}

function randomId(): string {
  let s = '';
  for (let i = 0; i < 4; i++) {
    s += Math.floor(Math.random() * 0x100000000)
      .toString(16)
      .padStart(8, '0');
  }
  return s;
}
