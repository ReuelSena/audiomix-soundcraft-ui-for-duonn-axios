import type { ClientMsg, ConnectionState, ServerMsg } from '@axm/shared';

export interface TransportEvents {
  onMessage(msg: ServerMsg): void;
  onStatus(state: ConnectionState): void;
}

export interface Transport {
  readonly kind: 'ws' | 'sim';
  start(ev: TransportEvents): void;
  stop(): void;
  send(msg: ClientMsg): void;
}

// JSON não tem -Infinity: JSON.stringify(-Infinity) === "null". Enviamos null para "-∞".
export function encode(msg: ClientMsg): string {
  return JSON.stringify(msg, (_k, v) => (v === -Infinity ? null : v));
}

export class WsTransport implements Transport {
  readonly kind = 'ws' as const;
  private ws: WebSocket | null = null;
  private ev: TransportEvents | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private stopped = false;

  start(ev: TransportEvents) {
    this.ev = ev;
    this.stopped = false;
    this.open();
  }

  private open() {
    if (this.stopped) return;
    this.ev?.onStatus('connecting');
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${proto}://${location.host}/ws`);
    } catch {
      this.ev?.onStatus('error');
      this.retry();
      return;
    }
    this.ws = ws;
    ws.onopen = () => { this.attempt = 0; this.ev?.onStatus('connected'); };
    ws.onmessage = (e) => {
      try { this.ev?.onMessage(JSON.parse(String(e.data)) as ServerMsg); } catch { /* ignora */ }
    };
    ws.onerror = () => this.ev?.onStatus('error');
    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      this.ev?.onStatus('disconnected');
      this.retry();
    };
  }

  private retry() {
    if (this.stopped || this.timer) return;
    const delay = Math.min(5000, 500 * 2 ** this.attempt++);
    this.timer = setTimeout(() => { this.timer = null; this.open(); }, delay);
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const ws = this.ws;
    this.ws = null;
    if (ws) { ws.onclose = null; ws.onerror = null; ws.close(); }
  }

  send(msg: ClientMsg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(encode(msg));
  }
}
