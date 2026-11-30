import { useSyncExternalStore } from 'react';
import { sceneDefaultName, sceneNamePath } from '@axm/shared';
import { store, useParam } from './store.ts';

/** Estado de UI: menu de shows (LCD do header) e diálogo de renomear (show/snapshot/cue/cena da mesa). */
export type RenameTarget =
  | { kind: 'show'; index: number; initial: string }
  | { kind: 'snap'; index: number; initial: string }
  | { kind: 'cue'; index: number; snap: number; initial: string }
  | { kind: 'scene'; index: number; initial: string };

let open = false;
let renaming: RenameTarget | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const sub = (cb: () => void) => { subs.add(cb); return () => subs.delete(cb); };

export const sceneUi = {
  toggle() { open = !open; emit(); },
  close() { open = false; emit(); },
  rename(t: RenameTarget | null) { renaming = t; emit(); },
};
export const useScenesOpen = () => useSyncExternalStore(sub, () => open);
export const useRenaming = () => useSyncExternalStore(sub, () => renaming);

/** Cenas NATIVAS da mesa: a ponte guarda nome/atual (a mesa não permite ler). */
export const useSceneCurrent = () => useParam<number>('scene.current', 0);
export function useSceneName(n: number): string {
  return useParam<string>(sceneNamePath(n), '') || sceneDefaultName(n);
}
export const sceneNameNow = (n: number) => (store.state[sceneNamePath(n)] as string) || sceneDefaultName(n);

export function loadScene(n: number, name: string) {
  if (!store.canWrite()) return;
  if (!window.confirm(`Carregar a cena ${n} (${name}) da mesa?\nIsso altera TODA a mesa.`)) return;
  store.scene('recall', n, undefined, true);
}
export function saveScene(n: number, name: string) {
  if (!store.canWrite()) return;
  if (!window.confirm(`Salvar o estado atual na cena ${n} (${name}) da mesa?\nA cena anterior será sobrescrita.`)) return;
  store.scene('save', n, undefined, true);
}
