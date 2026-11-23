// Protocolo JSON sobre WebSocket entre ponte e app (ws://<pc>:<porta>/ws).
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
  | { type: 'error'; code: 'read_only' | 'invalid' | 'unknown_param' | 'not_connected' | 'rate_limited'; message: string; path?: string };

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
  | { type: 'scene'; action: 'recall' | 'save'; index: number };
