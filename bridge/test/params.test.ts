import { describe, expect, it } from 'vitest';
import { byId, byPath, capabilities, params } from '../src/drivers/axios/params.ts';
import { fxParamText } from '@axm/shared';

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
  it('paths únicos; IDs só compartilhados por sends, máscaras e aliases', () => {
    expect(new Set(params.map((e) => e.path)).size).toBe(params.length);
    const shared = /\.send\.|\.dca\.\d$|\.mgrp\.\d$|^link\.\d$|^main\.(fader|mute)$|^dca\.\d\.(on|mute)$/;
    const ids = params.filter((e) => !shared.test(e.path)).map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('48V confirm + capabilities', () => {
    expect(get('ch.1.phantom').spec.confirm).toBe(true);
    const c = capabilities();
    expect(c.channels).toBe(16);
    expect(c.params.length).toBe(params.length + 16 + 8); // + nomes virtuais (ch/aux)
  });
});

describe('F1: EQ/Gate/Comp/solo/AUX/Main/DCA/mute groups/FX', () => {
  it('EQ', () => {
    expect(get('ch.1.eq.on').id).toBe(0x64);
    expect(get('ch.1.eq.on').toNeutral(0)).toBe(false);
    expect(get('ch.1.eq.hp.freq').toNeutral(0x8161)).toBeCloseTo(35.3);
    expect(get('ch.1.eq.hp.freq').toRaw(35.3)).toBe(0x8161);
    expect(get('ch.1.eq.low.gain').toNeutral(506)).toBeCloseTo(0.6);
    expect(get('ch.1.eq.high.q').toNeutral(100)).toBe(1);
    expect(get('ch.1.eq.lmid.freq').toNeutral(427)).toBe(427);
    expect(get('ch.2.eq.high.gain').id).toBe(0x78 + 62);
    expect(get('ch.1.eq.hp.type').toNeutral(24)).toBe('LR24');
    expect(get('ch.1.eq.lp.type').toRaw('BESSEL24')).toBe(23);
    expect(get('ch.1.eq.lp.type').toNeutral(99)).toBe('#99');
  });
  it('Gate/Comp', () => {
    expect(get('ch.1.gate.threshold').toNeutral(60)).toBe(-60);
    expect(get('ch.1.gate.threshold').toRaw(-20)).toBe(20);
    expect(get('ch.1.gate.hold').id).toBe(0x47);
    expect(get('ch.1.comp.ratio').toNeutral(250)).toBe(2.5);
    expect(get('ch.1.comp.attack').toNeutral(2293)).toBeCloseTo(229.3);
    expect(get('ch.1.comp.threshold').toNeutral(0x8154)).toBeCloseTo(-34);
    expect(get('ch.1.comp.threshold').toRaw(-34)).toBe(0x8154);
    expect(get('ch.1.comp.threshold').toRaw(0)).toBe(0);
    expect(get('ch.1.comp.gain').toNeutral(1249)).toBeCloseTo(4.9);
    expect(get('ch.3.comp.on').id).toBe(0x5d + 124);
  });
  it('solo / AUX / Main / DCA / mute groups / FX', () => {
    expect(get('ch.1.solo').toRaw(true)).toBe(1200);
    expect(get('ch.1.solo').alsoWrite).toEqual([0x58]);
    expect(get('aux.2.fader').id).toBe(0x6f9);
    expect(get('aux.8.fader').id).toBe(0x987);
    expect(get('aux.1.mute').id).toBe(0x68e);
    expect(get('main.l.fader').toNeutral(1100)).toBe(-10);
    expect(get('main.fader').alsoWrite).toEqual([0xa61]);
    expect(get('main.r.mute').id).toBe(0xa63);
    expect(get('main.link').toNeutral(16)).toBe(true);
    expect(get('link.2').toRaw(true, 1)).toBe(3);
    expect(get('link.1').toRaw(false, 3)).toBe(2);
    expect(get('link.1').toNeutral(1)).toBe(true);
    expect(get('dca.2.fader').id).toBe(0xbd5);
    expect(get('dca.1.on').id).toBe(0xbcb);
    const m = get('ch.2.dca.1');
    expect(m.id).toBe(0xbcf);
    expect(m.toNeutral(3)).toBe(true);
    expect(m.toRaw(false, 3)).toBe(1);
    expect(m.toRaw(true, 1)).toBe(3);
    expect(get('mgrp.2.mute').id).toBe(0xbf6);
    expect(get('ch.1.mgrp.2').id).toBe(0xbf7);
    expect(get('fx.1.fader').id).toBe(0xb53);
    expect(get('fx.1.mute').id).toBe(0xb54);
    expect(get('fx.2.fader').id).toBe(0xb80);
    expect(get('fx.1.type').toNeutral(2)).toBe('REVERB ROOM');
    expect(get('fx.2.type').toNeutral(17)).toBe('REVERB HALL');
    expect(get('fx.2.type').toRaw('REVERB PLATE')).toBe(19);
    expect(get('fx.1.p1').id).toBe(0xb7c);
    expect(get('fx.2.p2').id).toBe(0xba8 + 2);
    expect(fxParamText(1, 1, 78)).toBe('7.8s');
    expect(fxParamText(6, 0, 30)).toBe('150ms');
    expect(fxParamText(14, 0, 35)).toBe('35Hz');
    expect(get('fx.2.type').id).toBe(0xba8);
  });
});

import { colorToRaw, CH_COLORS } from '../src/drivers/axios/params.ts';
describe('cor do canal', () => {
  it('ID 0x0c96+(n-1) e conversões', () => {
    expect(byPath.get('ch.1.color')!.id).toBe(0x0c96);
    expect(byPath.get('ch.2.color')!.id).toBe(0x0c97);
    expect(byPath.get('ch.1.color')!.toNeutral(6)).toBe(CH_COLORS[6]);
    expect(colorToRaw(CH_COLORS[12]!)).toBe(12);
    expect(colorToRaw('#00a9fe')).toBe(6);
    expect(colorToRaw('')).toBe(0);
  });
});
