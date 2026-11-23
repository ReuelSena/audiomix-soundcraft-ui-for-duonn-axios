import { useSpec } from '../state/store.ts';

/** Selo "?" para parâmetros cujo mapeamento ainda não foi confirmado (spec.tentative). */
export function Tent({ path }: { path: string }) {
  const spec = useSpec(path);
  if (!spec?.tentative) return null;
  return <span className="tent" title="Mapeamento ainda não confirmado na mesa real">?</span>;
}
