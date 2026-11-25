// Curva do fader: posição 0..1 <-> dB (interpolação linear por trechos).
// Pontos medidos na tela da UI24 (posição do centro da capa em relação ao curso): 0 dB a ~77% do curso.
const PTS: Array<[db: number, pos: number]> = [
  [-90, 0.012], [-60, 0.04], [-50, 0.075], [-40, 0.13], [-30, 0.2],
  [-20, 0.38], [-10, 0.53], [-5, 0.635], [0, 0.77], [5, 0.895], [10, 1],
];
export const FADER_MAX_DB = 10;
/** Marcas da escala do fader (traços à direita do curso). */
export const TICKS = [10, 5, 0, -5, -10, -20, -30, -40, -50];

export function dbToPos(db: number): number {
  if (db === Infinity || db >= 10) return 1;
  if (!Number.isFinite(db) || db <= PTS[0][0]) return 0;
  for (let i = 1; i < PTS.length; i++) {
    const [d1, p1] = PTS[i];
    if (db <= d1) {
      const [d0, p0] = PTS[i - 1];
      return p0 + ((db - d0) / (d1 - d0)) * (p1 - p0);
    }
  }
  return 1;
}

export function posToDb(pos: number): number {
  if (pos >= 1) return 10;
  if (pos < PTS[0][1]) return -Infinity;
  for (let i = 1; i < PTS.length; i++) {
    const [d1, p1] = PTS[i];
    if (pos <= p1) {
      const [d0, p0] = PTS[i - 1];
      return d0 + ((pos - p0) / (p1 - p0)) * (d1 - d0);
    }
  }
  return 10;
}

export function fmtDb(db: number | undefined, digits = 1): string {
  if (db === undefined || Number.isNaN(db)) return '--';
  if (!Number.isFinite(db)) return '-∞';
  const s = db.toFixed(digits);
  return db > 0 ? `+${s}` : s;
}

/** Formato do LCD da UI24: "-0.6 dB", "-21 dB", "-∞". */
export function fmtLcd(db: number | undefined): string {
  if (db === undefined || Number.isNaN(db)) return '--';
  // a fonte LED não tem o glifo ∞; "oo" nela fica igual ao "-∞" do LCD da UI24
  if (!Number.isFinite(db)) return '-oo';
  const a = Math.abs(db);
  const s = a >= 10 ? Math.round(db).toString() : db.toFixed(1);
  return `${s} dB`;
}
