import { P } from '@axm/shared';
import { store } from './store.ts';

/** 48V: confirmação só ao LIGAR (ParamSpec.confirm); envia confirmed:true. */
export function togglePhantom(n: number, name: string, current: boolean) {
  if (!store.canWrite()) return;
  if (!current && !window.confirm(`Ligar 48V no canal ${n} (${name})?\nPode danificar microfones dinâmicos/fitas.`)) return;
  store.set(P.ch(n, 'phantom'), !current, true);
}
