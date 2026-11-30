// Interface comum dos drivers de mesa (padrão adapter, estilo Mixing Station).
// O servidor só conhece esta interface; cada marca implementa a sua.
import type { ConnectionState, MeterFrame, MixerCapabilities, MixerState, ParamValue } from '@axm/shared';

export interface DriverEvents {
  /** Mudanças vindas da mesa (NOTIFY, eco de escrita, leitura inicial). Já normalizadas e sem duplicatas. */
  onPatch(changes: MixerState): void;
  /** Meters normalizados (dBFS). */
  onMeters(frame: MeterFrame): void;
  onStatus(state: ConnectionState, error?: string): void;
}

export interface MixerDriver {
  readonly name: string;                 // 'axios' | 'mock'
  capabilities(): MixerCapabilities;
  /** Estado atual conhecido (cópia). */
  snapshot(): MixerState;
  connect(events: DriverEvents): Promise<void>;
  disconnect(): Promise<void>;
  /**
   * Aplica mudanças na mesa. O servidor já validou somente-leitura/confirmação.
   * Resolve quando os frames foram enviados (o eco chega via onPatch).
   * Rejeita com Error('unknown_param:<path>') ou Error('invalid:<path>').
   */
  set(changes: Record<string, ParamValue>): Promise<void>;
  /** Cenas (opcional). A mesa não permite ler nomes/cena atual: a PONTE guarda isso. Após recall, o driver relê o estado. */
  scene?(action: 'recall' | 'save' | 'rename', index: number, name?: string): Promise<void>;
  /** Fontes de meter desejadas (união das assinaturas dos clientes), ex.: ['ch.*','main.*']. */
  setMeterSources(sources: string[]): void;
}
