// Protocolo JSON sobre WebSocket entre ponte e app (ws://<pc>:<porta>/ws).
//
// CODIFICAÇÃO (obrigatória nos dois lados):
// - JSON não representa -Infinity: nível em −∞ (fader/send em -inf) trafega como `null`.
//   Use encodeValue/decodeValue abaixo ao montar/ler `changes`/`state`.
// - Cores (`*.color`): string CSS hex "#rrggbb".
// - Meters: chaves 'ch.<n>', 'main.l', 'main.r' (e 'aux.<n>', 'fx.<n>' quando existirem); valores dBFS, piso −75.
// - Porta padrão da ponte: 8000.
import type { ParamValue as PV } from './model.ts';
export type WireValue = PV | null;
export const encodeValue = (v: PV): WireValue => (typeof v === 'number' && v === -Infinity ? null : v);
export const decodeValue = (v: WireValue): PV => (v === null ? -Infinity : v);
export const encodeChanges = (c: Record<string, PV>): Record<string, WireValue> =>
  Object.fromEntries(Object.entries(c).map(([k, v]) => [k, encodeValue(v)]));
export const decodeChanges = (c: Record<string, WireValue>): Record<string, PV> =>
  Object.fromEntries(Object.entries(c).map(([k, v]) => [k, decodeValue(v)]));
export const DEFAULT_BRIDGE_PORT = 8000;
import type { ConnectionState, MeterFrame, MixerCapabilities, MixerState, ParamValue } from './model.ts';

// ---------- Ponte → App ----------
export type ServerMsg =
  /** Enviado ao conectar e após reconexão com a mesa. Estado completo. */
  | { type: 'hello'; caps: MixerCapabilities; state: MixerState; status: BridgeStatus }
  /** Mudanças incrementais (vindas da mesa ou de outro cliente). */
  | { type: 'patch'; changes: MixerState; source: 'mixer' | 'client' }
  /** Meters (~20 fps), apenas das fontes assinadas pelo cliente. */
  | { type: 'meters'; frame: MeterFrame }
  | { type: 'status'; status: BridgeStatus }
  /** Biblioteca de shows/snapshots/cues (guardada na ponte). Enviada ao conectar e a cada mudança. */
  | { type: 'library'; library: LibraryView }
  /** Resposta a lib 'show.export': o app baixa como arquivo. */
  | { type: 'export'; name: string; data: unknown }
  /** Resposta a um 'set' recusado (somente-leitura, fora de faixa, sem confirmação...). */
  | { type: 'error'; code: 'read_only' | 'invalid' | 'unknown_param' | 'not_connected' | 'rate_limited' | 'unsupported'; message: string; path?: string };

/** Visão leve da biblioteca (sem os estados). Snapshots/cues são do show ativo; índices -1 = nenhum. */
export interface LibraryView {
  shows: { name: string }[];
  snapshots: { name: string; saved: boolean }[];
  cues: string[];
  show: number;
  snapshot: number;
  cue: number;
}
export type LibOp =
  | 'show.new' | 'show.load' | 'show.rename' | 'show.delete' | 'show.export' | 'show.import'
  | 'snap.load' | 'snap.save' | 'snap.rename' | 'snap.delete'
  | 'cue.load' | 'cue.save' | 'cue.rename' | 'cue.delete';

export interface BridgeStatus {
  mixer: ConnectionState;
  driver: string;               // "axios" | "mock"
  writeEnabled: boolean;        // modo somente-leitura quando false (padrão)
  clients: number;
  lastError?: string;
}

// ---------- App → Ponte ----------
export type ClientMsg =
  /** Altera parâmetros (valores normalizados). 'confirmed' é obrigatório para params com confirm=true. */
  | { type: 'set'; changes: Record<string, ParamValue>; confirmed?: boolean }
  /** Fontes de meter que a tela atual precisa (ex.: ["ch.*", "main.*"]). */
  | { type: 'subscribeMeters'; sources: string[] }
  /** Liga/desliga escrita. */
  | { type: 'setWriteEnabled'; enabled: boolean }
  /** Pânico: muta o MAIN. Permitido mesmo em somente-leitura (mutar é a ação segura). */
  | { type: 'panic' }
  /** Cenas: index 1-based. recall/save exigem confirmed:true (mudam a mesa inteira / sobrescrevem). rename leva name. */
  /** Biblioteca. index = alvo; snap = snapshot pai (cues). load/save de snapshot/cue exigem confirmed (load também exige ESCRITA). */
  | { type: 'lib'; op: LibOp; index?: number; snap?: number; name?: string; data?: unknown; confirmed?: boolean }
  | { type: 'scene'; action: 'recall' | 'save' | 'rename'; index: number; name?: string; confirmed?: boolean };
