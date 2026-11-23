// Curva perceptual do fader: posição 0..1 <-> dB (interpolação linear por trechos).
// Mais resolução em torno de 0 dB (onde se trabalha), compressão nos níveis muito baixos.
const PTS: Array<[db: number, pos: number]> = [
  [-90, 0.02], [-60, 0.05], [-50, 0.11], [-40, 0.19], [-30, 0.29],
  [-20, 0.43], [-10, 0.63], [-5, 0.75], [0, 0.85], [5, 0.93], [10, 1],
];
export const FADER_MAX_DB = 10;
export const TICKS = [10, 5, 0, -5, -10, -20, -30, -40, -50, -Infinity];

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
