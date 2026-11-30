import { useSyncExternalStore } from 'react';
import { sceneDefaultName, sceneNamePath } from '@axm/shared';
import { store, useParam } from './store.ts';

/** Menu de cenas aberto pelo painel digital (LCD) do header. */
let open = false;
let renaming: number | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const sub = (cb: () => void) => { subs.add(cb); return () => subs.delete(cb); };

export const sceneUi = {
  toggle() { open = !open; emit(); },
  close() { open = false; emit(); },
  rename(n: number | null) { renaming = n; emit(); },
};
export const useScenesOpen = () => useSyncExternalStore(sub, () => open);
export const useSceneRenaming = () => useSyncExternalStore(sub, () => renaming);

/** Cena atual (0 = nenhuma/desconhecida) e nome (a ponte guarda; vazio → "SCENE n"). */
export const useSceneCurrent = () => useParam<number>('scene.current', 0);
export function useSceneName(n: number): string {
  return useParam<string>(sceneNamePath(n), '') || sceneDefaultName(n);
}

export function loadScene(n: number, name: string) {
  if (!store.canWrite()) return;
  if (!window.confirm(`Carregar a cena ${n} (${name})?\nIsso altera TODA a mesa.`)) return;
  store.scene('recall', n, undefined, true);
}
export function saveScene(n: number, name: string) {
  if (!store.canWrite()) return;
  if (!window.confirm(`Salvar o estado atual da mesa na cena ${n} (${name})?\nA cena anterior será sobrescrita.`)) return;
  store.scene('save', n, undefined, true);
}
