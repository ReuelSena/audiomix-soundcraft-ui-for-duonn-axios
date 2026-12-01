import { useSyncExternalStore } from 'react';
import type { LibOp, LibraryView, ParamSpec, BridgeStatus, ConnectionState, MixerCapabilities, MixerState, ParamValue, ServerMsg, WireValue } from '@axm/shared';
import { decodeValue } from '@axm/shared';
import { LocalSimTransport } from './sim.ts';
import { WsTransport, type Transport } from './transport.ts';

type Listener = () => void;
const THROTTLE_MS = 30;
const ECHO_GUARD_MS = 250; // ignora ecos do servidor logo após edição local (evita "pulo" do fader)
const FALLBACK_MS = 3000;

export type MetaKey = '@caps' | '@status' | '@conn' | '@source' | '@selected' | '@error' | '@detail' | '@library';

/**
 * Store sem dependências. Cada caminho (ex.: "ch.1.fader") tem seus próprios assinantes,
 * então um strip só re-renderiza quando SEUS parâmetros mudam. Meters seguem por via separada
 * (objeto mutável + callbacks), sem passar pelo React.
 */
export class MixerStore {
  state: MixerState = {};
  caps: MixerCapabilities | null = null;
  status: BridgeStatus | null = null;
  conn: ConnectionState = 'connecting';
  source: 'ws' | 'sim' = 'ws';
  fellBack = false;
  selected: number | null = null;
  detail: number | null = null;
  private specs = new Map<string, ParamSpec>();
  error: string | null = null;
  meters: Record<string, number> = {};
  library: LibraryView | null = null;

  private subs = new Map<string, Set<Listener>>();
  private meterSubs = new Set<Listener>();
  private transport: Transport | null = null;
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private errorTimer: ReturnType<typeof setTimeout> | null = null;
  private pending = new Map<string, { value: ParamValue; confirmed: boolean }>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private lastSent = new Map<string, number>();
  private lastLocal = new Map<string, number>();

  // ---------- assinatura ----------
  sub = (key: string, cb: Listener): (() => void) => {
    let set = this.subs.get(key);
    if (!set) this.subs.set(key, (set = new Set()));
    set.add(cb);
    return () => { set!.delete(cb); };
  };
  private notify(key: string) { this.subs.get(key)?.forEach((cb) => cb()); }
  private notifyAll() { for (const set of this.subs.values()) set.forEach((cb) => cb()); }

  subMeters = (cb: Listener): (() => void) => {
    this.meterSubs.add(cb);
    return () => { this.meterSubs.delete(cb); };
  };

  // ---------- conexão ----------
  /** Conecta pela fonte pedida. Se 'ws' não responder (hello) em 3 s, cai para o simulador. */
  connect(kind: 'ws' | 'sim', allowFallback = true) {
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    this.transport?.stop();
    this.state = {};
    this.caps = null;
    this.specs.clear();
    this.status = null;
    this.library = null;
    this.meters = {};
    this.fellBack = false;
    this.pending.clear();
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    const t: Transport = kind === 'sim' ? new LocalSimTransport() : new WsTransport();
    this.transport = t;
    this.source = kind;
    this.conn = 'connecting';
    this.notifyAll();
    t.start({
      onMessage: (m) => { if (this.transport === t) this.ingest(m); },
      onStatus: (s) => { if (this.transport === t) { this.conn = s; this.notify('@conn'); } },
    });
    if (kind === 'ws' && allowFallback) {
      this.fallbackTimer = setTimeout(() => {
        if (!this.caps) { this.connect('sim', false); this.fellBack = true; this.notify('@source'); }
      }, FALLBACK_MS);
    }
  }

  /** Alterna entre ponte real e simulador (clique no selo da fonte). */
  toggleSource() { this.connect(this.source === 'sim' ? 'ws' : 'sim'); }

  private ingest(m: ServerMsg) {
    switch (m.type) {
      case 'hello':
        this.caps = m.caps;
        this.specs = new Map(m.caps.params.map((p) => [p.path, p]));
        this.state = {};
        this.applyChanges(m.state, true);
        this.status = m.status;
        this.notifyAll();
        this.transport?.send({ type: 'subscribeMeters', sources: ['ch.*', 'main.*'] });
        break;
      case 'patch': this.applyChanges(m.changes, false); break;
      case 'meters':
        for (const k in m.frame.levels) this.meters[k] = m.frame.levels[k] ?? -Infinity;
        this.meterSubs.forEach((cb) => cb());
        break;
      case 'status': this.status = m.status; this.notify('@status'); break;
      case 'library': this.library = m.library; this.notify('@library'); break;
      case 'export': downloadJson(m.name, m.data); break;
      case 'error': this.setError(m.message); break;
    }
  }

  private applyChanges(changes: MixerState, force: boolean) {
    const now = performance.now();
    for (const path in changes) {
      if (!force && now - (this.lastLocal.get(path) ?? -1e9) < ECHO_GUARD_MS) continue;
      // Contrato (shared/messages.ts): null no fio = −∞ (faders, sends)
      const v = decodeValue(changes[path] as WireValue);
      if (this.state[path] === v) continue;
      this.state[path] = v;
      if (!force) this.notify(path);
    }
  }

  private setError(msg: string) {
    this.error = msg;
    this.notify('@error');
    if (this.errorTimer) clearTimeout(this.errorTimer);
    this.errorTimer = setTimeout(() => { this.error = null; this.notify('@error'); }, 3500);
  }

  // ---------- escrita ----------
  /** Atualização otimista + envio com throttle de ~30 ms por caminho (último valor vence). */
  set(path: string, value: ParamValue, confirmed = false) {
    if (!this.canWrite()) return; // modo somente-leitura: nada muda, nem local, nem na mesa
    this.state[path] = value;
    this.lastLocal.set(path, performance.now());
    this.notify(path);
    this.pending.set(path, { value, confirmed });
    if (this.timers.has(path)) return;
    const wait = Math.max(0, THROTTLE_MS - (performance.now() - (this.lastSent.get(path) ?? -1e9)));
    this.timers.set(path, setTimeout(() => this.flush(path), wait));
  }

  private flush(path: string) {
    this.timers.delete(path);
    const p = this.pending.get(path);
    if (!p) return;
    this.pending.delete(path);
    this.lastSent.set(path, performance.now());
    this.lastLocal.set(path, performance.now());
    this.transport?.send({ type: 'set', changes: { [path]: p.value }, ...(p.confirmed ? { confirmed: true } : {}) });
  }

  /** Único ponto de verificação do modo somente-leitura. Avisa com toast quando bloqueado. */
  canWrite(): boolean {
    if (this.status && this.status.writeEnabled === false) {
      this.setError('Modo somente-leitura — toque em ESCRITA');
      return false;
    }
    return true;
  }
  spec(path: string): ParamSpec | undefined { return this.specs.get(path); }
  openDetail(n: number | null) { this.detail = n; if (n !== null) this.selected = n; this.notify('@detail'); this.notify('@selected'); }

  /** Biblioteca (shows/snapshots/cues). Carregar exige ESCRITA; a UI já confirmou com o usuário. */
  lib(op: LibOp, a: { index?: number; snap?: number; name?: string; data?: unknown; confirmed?: boolean } = {}) {
    if ((op === 'snap.load' || op === 'cue.load') && !this.canWrite()) return;
    this.transport?.send({ type: 'lib', op, ...a });
  }
  toast(msg: string) { this.setError(msg); }

  /** Cenas: recall/save pedem confirmed (a UI já confirmou com o usuário). */
  scene(action: 'recall' | 'save' | 'rename', index: number, name?: string, confirmed = false) {
    if (!this.canWrite()) return;
    this.transport?.send({ type: 'scene', action, index, ...(name !== undefined ? { name } : {}), ...(confirmed ? { confirmed: true } : {}) });
  }

  panic() { this.transport?.send({ type: 'panic' }); }
  setWriteEnabled(enabled: boolean) { this.transport?.send({ type: 'setWriteEnabled', enabled }); }
  select(n: number | null) { this.selected = n; this.notify('@selected'); }
}

export const store = new MixerStore();

// ---------- hooks ----------
export function useParam<T extends ParamValue>(path: string, fallback: T): T {
  const v = useSyncExternalStore(
    (cb) => store.sub(path, cb),
    () => store.state[path],
  );
  return (v === undefined ? fallback : (v as T));
}

function useMeta<T>(key: MetaKey, get: () => T): T {
  return useSyncExternalStore((cb) => store.sub(key, cb), get);
}
export const useCaps = () => useMeta('@caps', () => store.caps);
export const useStatus = () => useMeta('@status', () => store.status);
export const useConn = () => useMeta('@conn', () => store.conn);
export const useSource = () => useMeta('@source', () => (store.source === 'sim' ? (store.fellBack ? 'SIM (sem ponte)' : 'SIM') : 'PONTE'));
export const useSelected = () => useMeta('@selected', () => store.selected);
export const useError = () => useMeta('@error', () => store.error);
export const useDetail = () => useMeta('@detail', () => store.detail);
export const useReadOnly = () => useMeta('@status', () => store.status?.writeEnabled === false);
/** Spec do parâmetro (undefined = a mesa/bridge não expõe → não mostrar o controle). */
export function useSpec(path: string): ParamSpec | undefined {
  useCaps();
  return store.spec(path);
}

/** Nome do canal; vazio (não definido na mesa) vira "CH n". */
export function useChName(n: number): string {
  return useParam(`ch.${n}.name`, '') || `CH ${n}`;
}

export const useLibrary = () => useMeta('@library', () => store.library);

function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[^\w.-]+/g, '_')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Nome do efeito ativo do canal de FX n (ex.: 'REVERB HALL'); vazio se ainda desconhecido. */
export const useFxType = (n: number) => useParam<string>(`fx.${n}.type`, '');
