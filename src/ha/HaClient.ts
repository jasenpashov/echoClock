import { trimSlash } from '../settings/types';

export type HaStatus =
  | 'off' // not configured
  | 'connecting'
  | 'connected'
  | 'auth_failed'
  | 'disconnected';

export type EntityStates = Record<string, string>;

type Listener = {
  onStatus: (status: HaStatus, error?: string) => void;
  onStates: (states: EntityStates) => void;
};

/**
 * Applies one `subscribe_entities` event (compressed format) to the current states.
 * a = added (full), c = changed ("+" diff), r = removed.
 */
export function applyEntityEvent(prev: EntityStates, event: any): EntityStates {
  const next = { ...prev };
  if (event?.a) {
    for (const [id, st] of Object.entries<any>(event.a)) {
      next[id] = String(st?.s ?? '');
    }
  }
  if (event?.c) {
    for (const [id, diff] of Object.entries<any>(event.c)) {
      if (diff?.['+'] && 's' in diff['+']) {
        next[id] = String(diff['+'].s);
      }
    }
  }
  if (Array.isArray(event?.r)) {
    for (const id of event.r) {
      next[id] = 'unavailable';
    }
  }
  return next;
}

export function toWebSocketUrl(httpUrl: string): string {
  const base = trimSlash(httpUrl).replace(
    /^http(s?):\/\//i,
    (_m, s) => `ws${s}://`,
  );
  return `${base}/api/websocket`;
}

const BACKOFF_MS = [1000, 2000, 5000, 10000, 30000];
const PING_EVERY_MS = 30000;
const PONG_TIMEOUT_MS = 10000;

/**
 * Minimal Home Assistant WebSocket client:
 * authenticates with a long-lived token, follows the given entities and can call services.
 * Reconnects automatically (except when the token is rejected).
 */
export class HaClient {
  private ws?: WebSocket;
  private nextId = 1;
  private states: EntityStates = {};
  private stopped = false;
  private attempt = 0;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private pingTimer?: ReturnType<typeof setInterval>;
  private pongTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly entities: string[],
    private readonly listener: Listener,
  ) {}

  start() {
    this.stopped = false;
    this.connect();
  }

  stop() {
    this.stopped = true;
    this.clearTimers();
    const ws = this.ws;
    this.ws = undefined;
    if (ws) {
      ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
      try {
        ws.close();
      } catch {}
    }
  }

  /** e.g. callService('homeassistant', 'turn_off', { entity_id: 'input_boolean.x' }) */
  callService(domain: string, service: string, data: Record<string, unknown>) {
    this.send({ type: 'call_service', domain, service, service_data: data });
  }

  private send(msg: Record<string, unknown>): number | undefined {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return undefined;
    }
    const withId = msg.type === 'auth' ? msg : { id: this.nextId++, ...msg };
    this.ws.send(JSON.stringify(withId));
    return withId.id as number | undefined;
  }

  private connect() {
    if (this.stopped) {
      return;
    }
    this.clearTimers();
    this.listener.onStatus('connecting');
    this.nextId = 1;

    let ws: WebSocket;
    try {
      ws = new WebSocket(toWebSocketUrl(this.url));
    } catch (e: any) {
      this.listener.onStatus('disconnected', String(e?.message ?? e));
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onmessage = ev => {
      let msg: any;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      this.handle(msg);
    };
    ws.onerror = (ev: any) => {
      this.listener.onStatus('disconnected', ev?.message ?? 'connection error');
    };
    ws.onclose = () => {
      if (this.ws !== ws) {
        return;
      }
      this.ws = undefined;
      this.clearTimers();
      if (!this.stopped) {
        this.listener.onStatus('disconnected');
        this.scheduleReconnect();
      }
    };
  }

  private handle(msg: any) {
    switch (msg.type) {
      case 'auth_required':
        this.send({ type: 'auth', access_token: this.token });
        break;
      case 'auth_ok':
        this.attempt = 0;
        this.listener.onStatus('connected');
        this.states = {};
        this.send({ type: 'subscribe_entities', entity_ids: this.entities });
        this.startPing();
        break;
      case 'auth_invalid':
        // Wrong token: do not hammer HA (it may ban the IP), wait for new settings.
        this.stopped = true;
        this.listener.onStatus('auth_failed', msg.message);
        this.ws?.close();
        break;
      case 'event':
        if (msg.event) {
          this.states = applyEntityEvent(this.states, msg.event);
          this.listener.onStates(this.states);
        }
        break;
      case 'pong':
        if (this.pongTimer) {
          clearTimeout(this.pongTimer);
          this.pongTimer = undefined;
        }
        break;
      case 'result':
        if (!msg.success) {
          console.warn('[ha] command failed', msg.error);
        }
        break;
    }
  }

  private startPing() {
    this.pingTimer = setInterval(() => {
      this.send({ type: 'ping' });
      if (!this.pongTimer) {
        this.pongTimer = setTimeout(() => {
          // Connection is dead (Wi-Fi drop etc.) – force a reconnect.
          this.pongTimer = undefined;
          this.ws?.close();
        }, PONG_TIMEOUT_MS);
      }
    }, PING_EVERY_MS);
  }

  private scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) {
      return;
    }
    const delay = BACKOFF_MS[Math.min(this.attempt, BACKOFF_MS.length - 1)];
    this.attempt++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.connect();
    }, delay);
  }

  private clearTimers() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = undefined;
    }
    if (this.pongTimer) {
      clearTimeout(this.pongTimer);
      this.pongTimer = undefined;
    }
  }
}
