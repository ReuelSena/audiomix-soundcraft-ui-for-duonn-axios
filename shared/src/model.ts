// Modelo neutro de mesa — caminhos de parâmetro estilo "ch.1.fader".
// Unidades SEMPRE em grandezas de áudio (dB, ms, Hz, bool), nunca valores crus da mesa.

/** Tipos de barramento endereçáveis. */
export type BusKind = 'ch' | 'aux' | 'fx' | 'dca' | 'main';

/** Valor de parâmetro já normalizado. */
export type ParamValue = number | boolean | string;

/** Descreve como a UI deve exibir/editar um parâmetro. */
export interface ParamSpec {
  path: string;                 // ex.: "ch.1.fader"
  kind: 'level' | 'gain' | 'pan' | 'bool' | 'time' | 'freq' | 'q' | 'ratio' | 'enum' | 'text' | 'percent';
  min?: number;
  max?: number;
  step?: number;
  unit?: 'dB' | 'ms' | 'Hz' | '%' | ':1' | '';
  options?: string[];           // para kind 'enum'
  /** -Infinity é permitido para 'level' (fader em −∞). */
  allowNegInf?: boolean;
  /** Exige confirmação antes de escrever (ex.: 48V). */
  confirm?: boolean;
  readOnly?: boolean;
  /** Mapeamento ainda não confirmado na mesa real — a UI deve sinalizar. */
  tentative?: boolean;
  /** Agrupamento para montar telas (ex.: 'input', 'send', 'eq', 'gate', 'comp'). */
  group?: string;
}

/** Capacidades declaradas pelo driver (o app adapta as telas). */
export interface MixerCapabilities {
  model: string;                // "Duonn Axios 16E", "Mock", ...
  channels: number;             // 16
  aux: number;                  // 8
  fx: number;                   // 2
  dca: number;                  // 4
  muteGroups: number;           // 4
  eqBands: number;              // a mapear (F1)
  hasGate: boolean;
  hasComp: boolean;
  scenes: number;
  /** Lista de parâmetros suportados. O app só mostra controles presentes aqui. */
  params: ParamSpec[];
}

/** Estado inteiro como mapa plano path→valor. Simples de sincronizar e de diferenciar. */
export type MixerState = Record<string, ParamValue>;

/** Meters: nível em dBFS por fonte. Piso típico −75 (Axios). */
export interface MeterFrame {
  t: number;                    // timestamp ms
  levels: Record<string, number>; // ex.: { "ch.1": -23, "main.l": -10 }
}

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

// ---------- Convenções de caminho (todas as camadas usam estas funções) ----------
// ch.<n>.name | color | fader | mute | solo | pan | gain | phantom | hiz | phase | delay
// ch.<n>.send.<aux1..aux8|fx1|fx2>.level | .pre
// ch.<n>.eq.<band>.{on,freq,gain,q,type} | ch.<n>.eq.on
// ch.<n>.gate.{on,threshold,attack,hold,release,range}
// ch.<n>.comp.{on,threshold,ratio,attack,release,gain}
// ch.<n>.dca.<1..4> (bool) | ch.<n>.mgrp.<1..4> (bool)
// aux.<n>.{name,fader,mute} | fx.<n>.{fader,mute,type,...} | dca.<n>.{name,fader,mute}
// main.{fader,mute,link} | main.l.fader | main.r.fader
// scene.current (number)
export const P = {
  ch: (n: number, p: string) => `ch.${n}.${p}`,
  send: (n: number, dest: string, p: 'level' | 'pre') => `ch.${n}.send.${dest}.${p}`,
  aux: (n: number, p: string) => `aux.${n}.${p}`,
  fx: (n: number, p: string) => `fx.${n}.${p}`,
  dca: (n: number, p: string) => `dca.${n}.${p}`,
  main: (p: string) => `main.${p}`,
} as const;

/** Destinos de send na ordem da mesa. */
export const SEND_DESTS = ['aux1', 'aux2', 'aux3', 'aux4', 'aux5', 'aux6', 'aux7', 'aux8', 'fx1', 'fx2'] as const;
export type SendDest = (typeof SEND_DESTS)[number];

/** Paleta de cores de canal (índice cru da mesa Axios 1..12 = ordem do seletor; 0 = sem cor). */
export const CH_COLORS = ['#888888', '#4577c9', '#5a1af0', '#00d4d4', '#8a9a30', '#00c050', '#00a8ff', '#a010f0', '#f0d840', '#ff0048', '#ff6060', '#ff10ff', '#c86428'] as const;
export const NAME_MAX = 16;

/** Cenas da mesa (cmd 01 chamar / 11 salvar / 10 renomear). Nº máximo ainda não medido na mesa real: ajuste aqui. */
export const SCENE_COUNT = 32;
export const SCENE_NAME_MAX = 16;
// scene.current (number, 0 = nenhuma/desconhecida) | scene.<n>.name (string) — guardados na PONTE (a mesa não permite ler).
export const sceneNamePath = (n: number) => `scene.${n}.name`;
export const sceneDefaultName = (n: number) => `SCENE ${n}`;

/**
 * Parâmetros dos efeitos FX (tipos 1..16): cada tipo usa 2 registradores crus (fx.N.p1/p2) com rótulo, unidade e fator
 * de exibição (exibido = cru × mult / div). Rótulos e padrões vistos na tela do app Duonn; faixas máximas NÃO medidas.
 */
export interface FxParamDef { label: string; unit: string; mult: number; div: number; /** Cru máximo (CHUTE conservador; não medido). */ max: number; }
export const FX_TYPES = ['REVERB HALL', 'REVERB ROOM', 'REVERB PLATE', 'REVERB VOCAL1', 'REVERB VOCAL2', 'VOCAL ECHO1',
  'VOCAL ECHO2', 'DELAY1', 'DELAY2', 'MOD.DELAY', 'REVERB GATE', 'PITCH CHANGE', 'CHORUS', 'PHASER', 'FLANGE', 'TREMOLO'];
const REV: FxParamDef[] = [{ label: 'REVERB PREDELAY', unit: 'ms', mult: 1, div: 1, max: 100 }, { label: 'REVERB DURATION', unit: 's', mult: 1, div: 10, max: 100 }];
const ECHO: FxParamDef[] = [{ label: 'ECHO DELAY', unit: 'ms', mult: 5, div: 1, max: 200 }, { label: 'ECHO REPEAT', unit: '%', mult: 1, div: 1, max: 100 }];
const MOD: FxParamDef[] = [{ label: 'FREQUENCY', unit: 'Hz', mult: 1, div: 1, max: 100 }, { label: 'DEPTH', unit: '%', mult: 1, div: 1, max: 100 }];
export const FX_PARAMS: readonly (readonly FxParamDef[])[] = [
  REV, REV, REV, REV, REV, // 1-5 reverbs
  ECHO, ECHO, ECHO, ECHO, ECHO, // 6-10 (TAP é botão da UI)
  [{ label: 'GATE TIME', unit: 's', mult: 1, div: 10, max: 100 }, { label: 'GATE DEPTH', unit: '%', mult: 1, div: 1, max: 100 }], // 11 (a tela do Duonn rotula ambos "ECHO DELAY")
  [{ label: 'SLOPE', unit: '', mult: 1, div: 1, max: 100 }, { label: 'DEPTH', unit: '%', mult: 1, div: 1, max: 100 }], // 12 PITCH CHANGE
  MOD, MOD, MOD, MOD, // 13-16
];
/** Valor mostrado de um parâmetro de efeito (tipo 1..16, índice 0/1). */
export function fxParamText(type: number, k: 0 | 1, raw: number): string {
  const d = FX_PARAMS[type - 1]?.[k];
  if (!d) return String(raw);
  const v = (raw * d.mult) / d.div;
  return `${Number.isInteger(v) ? v : v.toFixed(1)}${d.unit}`;
}
