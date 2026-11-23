import { describe, expect, it } from 'vitest';
import { MockDriver } from '../src/drivers/mock/driver.ts';
import type { MeterFrame, MixerState } from '@axm/shared';

describe('MockDriver', () => {
  it('estado inicial e caps', () => {
    const d = new MockDriver();
    const s = d.snapshot();
    expect(d.capabilities().model).toBe('Mock (Axios 16E)');
    expect(s['ch.1.name']).toBe('KICK');
    expect(s['ch.11.mute']).toBe(true);
    expect(s['main.fader']).toBeTypeOf('number');
    const specs = new Set(d.capabilities().params.map((p) => p.path));
    for (const k of ['main.fader', 'main.mute', 'ch.1.name', 'ch.1.color', 'ch.1.fader']) expect(specs.has(k)).toBe(true);
  });

  it('set ecoa via onPatch; meters só com fontes', async () => {
    const d = new MockDriver();
    const patches: MixerState[] = [];
    const frames: MeterFrame[] = [];
    await d.connect({ onPatch: (c) => patches.push(c), onMeters: (f) => frames.push(f), onStatus: () => {} });
    await d.set({ 'ch.2.fader': -3 });
    await new Promise((r) => setTimeout(r, 60));
    expect(patches[0]).toEqual({ 'ch.2.fader': -3 });
    expect(d.snapshot()['ch.2.fader']).toBe(-3);
    expect(frames).toHaveLength(0);
    d.setMeterSources(['ch.*']);
    await new Promise((r) => setTimeout(r, 250));
    d.setMeterSources([]);
    expect(frames.length).toBeGreaterThan(2);
    expect(Object.keys(frames[0].levels)).toContain('main.l');
    const n = frames.length;
    await new Promise((r) => setTimeout(r, 120));
    expect(frames.length).toBe(n);
    await d.disconnect();
  });

  it('simulateDrop muda status e reconecta', async () => {
    const d = new MockDriver();
    const st: string[] = [];
    await d.connect({ onPatch: () => {}, onMeters: () => {}, onStatus: (s) => st.push(s) });
    d.simulateDrop(30);
    await new Promise((r) => setTimeout(r, 80));
    expect(st.slice(-2)).toEqual(['error', 'connected']);
    await d.disconnect();
  });
});
