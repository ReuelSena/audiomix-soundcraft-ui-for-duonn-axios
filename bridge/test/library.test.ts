import { describe, expect, it } from 'vitest';
import { Library } from '../src/library.ts';

const cap = (s: Record<string, number | boolean | string>) => () => ({ ...s });

describe('Library (shows/snapshots/cues)', () => {
  it('começa com 1 show e 26 snapshots vazios', () => {
    const v = new Library().view();
    expect(v.shows).toEqual([{ name: 'SHOW A' }]);
    expect(v.snapshots).toHaveLength(26);
    expect(v.snapshots[0]).toEqual({ name: 'SNAPSHOT A', saved: false });
    expect(v.snapshot).toBe(-1);
  });

  it('snap.save captura, snap.load devolve o estado; vazio é recusado', () => {
    const l = new Library();
    expect(() => l.run('snap.load', { index: 0 }, cap({}))).toThrow('vazio');
    l.run('snap.save', { index: 2 }, cap({ 'ch.1.fader': -Infinity, 'ch.1.mute': true }));
    expect(l.view().snapshot).toBe(2);
    expect(l.view().snapshots[2]!.saved).toBe(true);
    const r = l.run('snap.load', { index: 2 }, cap({}));
    expect(r.apply).toEqual({ 'ch.1.fader': -Infinity, 'ch.1.mute': true });
  });

  it('cue guarda só o diff e aplica por cima do snapshot', () => {
    const l = new Library();
    l.run('snap.save', { index: 0 }, cap({ a: 1, b: 2, c: 3 }));
    l.run('cue.save', {}, cap({ a: 1, b: 9, c: 3 }));
    expect(l.view().cues).toEqual(['CUE 1']);
    const r = l.run('cue.load', { index: 0 }, cap({}));
    expect(r.apply).toEqual({ a: 1, b: 9, c: 3 });
    expect(() => l.run('cue.save', {}, cap({ a: 1, b: 2, c: 3 }))).toThrow('nenhuma diferença');
    l.run('cue.rename', { index: 0, name: 'Refrão' }, cap({}));
    expect(l.view().cues).toEqual(['Refrão']);
    l.run('cue.delete', { index: 0 }, cap({}));
    expect(l.view().cues).toEqual([]);
  });

  it('shows: novo, renomear, excluir (mantém ao menos 1), export/import e persistência com -∞', () => {
    const l = new Library();
    l.run('show.new', {}, cap({}));
    expect(l.view().shows.map((s) => s.name)).toEqual(['SHOW A', 'SHOW B']);
    l.run('show.rename', { index: 1, name: 'Igreja' }, cap({}));
    l.run('show.load', { index: 1 }, cap({}));
    l.run('snap.save', { index: 0 }, cap({ f: -Infinity }));
    const ex = l.run('show.export', { index: 1 }, cap({}));
    expect(ex.exported!.name).toBe('Igreja');
    const l2 = Library.fromJSON(JSON.parse(JSON.stringify(l.toJSON())));
    expect(l2.run('snap.load', { index: 0 }, cap({})).apply).toEqual({ f: -Infinity });
    l2.run('show.import', { data: ex.exported!.data }, cap({}));
    expect(l2.view().shows).toHaveLength(3);
    l2.run('show.delete', { index: 2 }, cap({}));
    l2.run('show.delete', { index: 1 }, cap({}));
    expect(() => l2.run('show.delete', { index: 0 }, cap({}))).toThrow('ao menos um');
    expect(() => l2.run('show.import', { data: {} }, cap({}))).toThrow('inválido');
  });
});
