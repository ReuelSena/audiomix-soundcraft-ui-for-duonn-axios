// Skin UI24: sprites servidos de /ui24/img (copiados por ferramentas/preparar-skin-ui24.js).
// Sempre escreva o nome completo com extensão literal no código: o script de preparo procura esses nomes.
export const img = (name: string) => `/ui24/img/${name}`;
export const bg = (name: string) => `url("${img(name)}")`;

/** Sprites de estado "ON" e de telas não iniciais: pré-carregados para não piscar no primeiro toque. */
const PRELOAD = [
  'MUTE-SC-ON.png', 'SOLO-SC-ON.png', 'PRE.png', 'M-MUTE-ON.png', 'M-SOLO-ON.png', 'SO-S-RED.png',
  'MIX_B100.png', 'EDT-ON.png', 'AUX-BTN_Y1.png', 'FXS-ON.png', 'SETTINGS-ON.png', 'TV-ON.png',
  'C-AUX-TOP-UPD.png', 'FADER_YELLOW.png', 'FADER_BLUE.png', 'FADER-RED2.png', 'SO-M-BTN-OFF.png',
  '48V-ON.png', 'PI-ON.png', 'HIZ-ON2.png', 'SLIDER_SILVER_H.png', 'PP-ONW.png', 'PEAK-ON.png',
];
export function preloadSkin() {
  for (const n of PRELOAD) { const i = new Image(); i.src = img(n); }
}

/** Cores de cada modo/aba (linha sob as abas, rótulo selecionado, botão EDIT tingido). */
export const TAB_COLORS: Record<string, string> = {
  mix: '#d8742e',
  aux: '#c9a425',
  fx: '#2f7fd6',
  input: '#d8742e',
  eq: '#c4363a',
  gate: '#5fae37',
  comp: '#3daa3f',
  fxs: '#2f7fd6',
  auxs: '#c9a425',
  patch: '#a93cc0',
  settings: '#3daa3f',
};
