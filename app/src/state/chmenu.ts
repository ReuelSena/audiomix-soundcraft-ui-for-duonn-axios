import { useSyncExternalStore } from 'react';

/** Estado do menu de canal (pressão longa na etiqueta): menu → rename / color. */
export type ChMenuKind = 'menu' | 'rename' | 'color';
export interface ChMenuState { n: number; kind: ChMenuKind; x: number; y: number }

let cur: ChMenuState | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const chMenu = {
  open(n: number, x: number, y: number) { cur = { n, kind: 'menu', x, y }; emit(); },
  go(kind: ChMenuKind, n?: number) { if (cur) { cur = { ...cur, kind, n: n ?? cur.n }; emit(); } },
  close() { cur = null; emit(); },
};
export const useChMenu = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => cur);
