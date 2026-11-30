// Biblioteca de SHOWS → SNAPSHOTS → CUES (estilo UI24), guardada na ponte (PC).
// A Axios só tem cenas planas; aqui o snapshot é uma captura de TODO o estado da mesa e carregar = escrever as diferenças.
// Cue = mudanças parciais (diff) em relação ao snapshot, aplicadas por cima dele.
import { decodeChanges, encodeChanges } from '@axm/shared';
import type { LibOp, LibraryView, MixerState, WireValue } from '@axm/shared';

export interface Cue { name: string; changes: MixerState }
export interface Snapshot { name: string; state: MixerState | null; cues: Cue[] }
export interface Show { name: string; snapshots: Snapshot[] }
interface Current { show: number; snapshot: number; cue: number }

const SLOTS = 26;
const letter = (i: number) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : '');
const newShow = (i: number): Show => ({
  name: `SHOW ${letter(i)}`,
  snapshots: Array.from({ length: SLOTS }, (_, k) => ({ name: `SNAPSHOT ${letter(k)}`, state: null, cues: [] })),
});
const NAME_MAX = 24;
const clean = (s: unknown, fallback: string) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, NAME_MAX) : fallback);

export interface LibResult {
  /** Estado-alvo a escrever na mesa (já filtrado); o servidor calcula o diff contra o estado atual. */
  apply?: MixerState;
  /** Para show.export. */
  exported?: { name: string; data: unknown };
}

export class Library {
  shows: Show[] = [newShow(0)];
  cur: Current = { show: 0, snapshot: -1, cue: -1 };

  /** Serialização (-∞ vira null, como no fio). */
  toJSON() {
    const enc = (s: MixerState | null) => (s ? encodeChanges(s) : null);
    return {
      cur: this.cur,
      shows: this.shows.map((sh) => ({
        name: sh.name,
        snapshots: sh.snapshots.map((sn) => ({ name: sn.name, state: enc(sn.state), cues: sn.cues.map((c) => ({ name: c.name, changes: encodeChanges(c.changes) })) })),
      })),
    };
  }

  static fromJSON(raw: unknown): Library {
    const lib = new Library();
    const r = raw as { cur?: Current; shows?: { name: string; snapshots: { name: string; state: Record<string, WireValue> | null; cues: { name: string; changes: Record<string, WireValue> }[] }[] }[] };
    if (!r?.shows?.length) return lib;
    lib.shows = r.shows.map((sh) => ({
      name: clean(sh.name, 'SHOW'),
      snapshots: (sh.snapshots ?? []).map((sn) => ({
        name: clean(sn.name, 'SNAPSHOT'),
        state: sn.state ? decodeChanges(sn.state) : null,
        cues: (sn.cues ?? []).map((c) => ({ name: clean(c.name, 'CUE'), changes: decodeChanges(c.changes ?? {}) })),
      })),
    }));
    if (r.cur) lib.cur = { show: Math.min(Math.max(0, r.cur.show | 0), lib.shows.length - 1), snapshot: r.cur.snapshot | 0, cue: r.cur.cue | 0 };
    return lib;
  }

  view(): LibraryView {
    return {
      shows: this.shows.map((sh) => ({ name: sh.name })),
      snapshots: this.active.snapshots.map((sn) => ({ name: sn.name, saved: !!sn.state })),
      cues: (this.active.snapshots[this.cur.snapshot]?.cues ?? []).map((c) => c.name),
      show: this.cur.show, snapshot: this.cur.snapshot, cue: this.cur.cue,
    };
  }

  private showJSON(sh: Show) {
    const l = new Library();
    l.shows = [sh];
    return l.toJSON().shows[0];
  }

  private get active(): Show { return this.shows[this.cur.show]!; }

  /** Executa uma operação. `capture()` devolve o estado restaurável atual da mesa. Lança Error com mensagem para o cliente. */
  run(op: LibOp, a: { index?: number; snap?: number; name?: string; data?: unknown }, capture: () => MixerState): LibResult {
    const idx = a.index ?? -1;
    switch (op) {
      case 'show.new': {
        this.shows.push(newShow(this.shows.length));
        if (a.name) this.shows[this.shows.length - 1]!.name = clean(a.name, this.shows[this.shows.length - 1]!.name);
        return {};
      }
      case 'show.load': {
        if (!this.shows[idx]) throw new Error('show inválido');
        this.cur = { show: idx, snapshot: -1, cue: -1 };
        return {};
      }
      case 'show.rename': {
        const sh = this.shows[idx]; if (!sh) throw new Error('show inválido');
        sh.name = clean(a.name, sh.name); return {};
      }
      case 'show.delete': {
        if (!this.shows[idx]) throw new Error('show inválido');
        if (this.shows.length === 1) throw new Error('mantenha ao menos um show');
        this.shows.splice(idx, 1);
        if (this.cur.show === idx) this.cur = { show: 0, snapshot: -1, cue: -1 };
        else if (this.cur.show > idx) this.cur.show--;
        return {};
      }
      case 'show.export': {
        const sh = this.shows[idx]; if (!sh) throw new Error('show inválido');
        return { exported: { name: sh.name, data: { show: this.showJSON(sh) } } };
      }
      case 'show.import': {
        const d = a.data as { show?: { snapshots?: unknown } } | undefined;
        if (!d?.show || typeof d.show !== 'object' || !Array.isArray(d.show.snapshots)) throw new Error('arquivo de show inválido');
        const tmp = Library.fromJSON({ shows: [d.show] });
        this.shows.push(tmp.shows[0]!);
        return {};
      }
      case 'snap.save': {
        const sn = this.active.snapshots[idx]; if (!sn) throw new Error('snapshot inválido');
        sn.state = capture(); sn.cues = [];
        this.cur.snapshot = idx; this.cur.cue = -1;
        return {};
      }
      case 'snap.load': {
        const sn = this.active.snapshots[idx]; if (!sn) throw new Error('snapshot inválido');
        if (!sn.state) throw new Error('snapshot vazio — salve antes');
        this.cur.snapshot = idx; this.cur.cue = -1;
        return { apply: sn.state };
      }
      case 'snap.rename': {
        const sn = this.active.snapshots[idx]; if (!sn) throw new Error('snapshot inválido');
        sn.name = clean(a.name, sn.name); return {};
      }
      case 'snap.delete': {
        const sn = this.active.snapshots[idx]; if (!sn) throw new Error('snapshot inválido');
        sn.state = null; sn.cues = [];
        if (this.cur.snapshot === idx) { this.cur.snapshot = -1; this.cur.cue = -1; }
        return {};
      }
      default:
        return this.runCue(op, idx, a, capture);
    }
  }

  private runCue(op: LibOp, idx: number, a: { snap?: number; name?: string }, capture: () => MixerState): LibResult {
    const si = a.snap ?? this.cur.snapshot;
    const sn = this.active.snapshots[si];
    if (!sn?.state) throw new Error('selecione um snapshot salvo');
    if (op === 'cue.save') {
      const now = capture();
      const changes: MixerState = {};
      for (const [k, v] of Object.entries(now)) if (sn.state[k] !== v) changes[k] = v;
      if (Object.keys(changes).length === 0) throw new Error('nenhuma diferença em relação ao snapshot');
      if (sn.cues[idx]) { sn.cues[idx]!.changes = changes; this.cur.cue = idx; }
      else { sn.cues.push({ name: `CUE ${sn.cues.length + 1}`, changes }); this.cur.cue = sn.cues.length - 1; }
      this.cur.snapshot = si;
      return {};
    }
    const cue = sn.cues[idx];
    if (!cue) throw new Error('cue inválido');
    if (op === 'cue.load') { this.cur.snapshot = si; this.cur.cue = idx; return { apply: { ...sn.state, ...cue.changes } }; }
    if (op === 'cue.rename') { cue.name = clean(a.name, cue.name); return {}; }
    if (op === 'cue.delete') { sn.cues.splice(idx, 1); if (this.cur.cue === idx) this.cur.cue = -1; return {}; }
    throw new Error('operação desconhecida');
  }
}
