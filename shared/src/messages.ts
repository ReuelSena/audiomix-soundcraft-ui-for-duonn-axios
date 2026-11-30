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
  /** Resposta a um 'set' recusado (somente-leitura, fora de faixa, sem confirmação...). */
  | { type: 'error'; code: 'read_only' | 'invalid' | 'unknown_param' | 'not_connected' | 'rate_limited' | 'unsupported'; message: string; path?: string };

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
  | { type: 'scene'; action: 'recall' | 'save' | 'rename'; index: number; name?: string; confirmed?: boolean };
