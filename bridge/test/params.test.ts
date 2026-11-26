import { describe, expect, it } from 'vitest';
import { byId, byPath, capabilities, params } from '../src/drivers/axios/params.ts';

const get = (p: string) => byPath.get(p)!;

describe('conversores', () => {
  it('fader', () => {
    expect(get('ch.1.fader').toNeutral(983)).toBeCloseTo(-21.7);
    expect(get('ch.1.fader').toNeutral(0)).toBe(-Infinity);
    expect(get('ch.1.fader').toNeutral(1300)).toBe(10);
    expect(get('ch.1.fader').toRaw(-21.7)).toBe(983);
    expect(get('ch.1.fader').toRaw(-Infinity)).toBe(0);
    expect(get('ch.1.fader').toRaw(-79.95)).toBe(0);
    expect(get('ch.1.fader').toRaw(50)).toBe(1300);
    expect(get('ch.1.fader').toRaw(-100)).toBe(0);
  });
  it('mute/phase/pan/delay', () => {
    expect(get('ch.1.mute').toNeutral(0)).toBe(true);
    expect(get('ch.1.mute').toRaw(true)).toBe(0);
    expect(get('ch.1.phase').toNeutral(0)).toBe(true);
    expect(get('ch.1.pan').toNeutral(100)).toBe(0);
    expect(get('ch.1.pan').toRaw(-100)).toBe(0);
    expect(get('ch.1.delay').toNeutral(400)).toBe(40);
    expect(get('ch.1.delay').toRaw(40)).toBe(400);
  });
  it('send level/pre', () => {
    const lv = get('ch.1.send.aux1.level'), pr = get('ch.1.send.aux1.pre');
    expect(lv.id).toBe(pr.id);
    expect(pr.toNeutral(33968)).toBe(true);
    expect(lv.toNeutral(33968)).toBe(0);
    expect(pr.toRaw(false, 33968)).toBe(1200);
    expect(lv.toRaw(-10, 33968)).toBe(0x8000 | 1100);
    expect(lv.toRaw(-10, 1200)).toBe(1100);
    expect(pr.toRaw(true, 1100)).toBe(0x8000 | 1100);
  });
  it('tentative', () => {
    expect(get('ch.1.send.aux1.level').tentative).toBeUndefined();
    expect(get('ch.1.send.aux2.level').tentative).toBe(true);
    expect(get('ch.1.send.aux2.level').id).toBe(0x4e);
    expect(get('ch.2.send.fx2.pre').id).toBe(0x5a + 62);
  });
});

describe('tabela', () => {
  it('16 canais com params básicos', () => {
    for (let n = 1; n <= 16; n++)
      for (const p of ['fader', 'mute', 'pan', 'gain', 'phantom', 'hiz', 'phase', 'delay'])
        expect(byPath.has(`ch.${n}.${p}`), `ch.${n}.${p}`).toBe(true);
  });
  it('IDs não-send únicos', () => {
    const ids = params.filter((e) => !e.path.includes('.send.')).map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of params) if (!e.path.includes('.send.')) expect(byId.get(e.id)).toEqual([e]);
  });
  it('48V confirm + capabilities', () => {
    expect(get('ch.1.phantom').spec.confirm).toBe(true);
    const c = capabilities();
    expect(c.channels).toBe(16);
    expect(c.params.length).toBe(params.length);
  });
});
