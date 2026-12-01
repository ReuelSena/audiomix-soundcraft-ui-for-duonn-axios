import { useRef } from 'react';
import { FX_PARAMS, FX_TYPES, fxParamText } from '@axm/shared';
import { store, useParam, useSpec } from '../state/store.ts';

/** Tile de parâmetro de efeito: arraste na vertical (ou use ↑/↓ e a roda) para mudar; duplo toque não faz nada. */
function Tile({ path, type, k }: { path: string; type: number; k: 0 | 1 }) {
  const raw = useParam<number>(path, 0);
  const has = !!useSpec(path);
  const def = FX_PARAMS[type - 1]?.[k];
  const drag = useRef<{ y: number; v: number } | null>(null);
  if (!def) return <div className="fxe-tile off" />;
  const set = (v: number) => store.set(path, Math.max(0, Math.min(def.max, Math.round(v))));
  return (
    <div
      className={'fxe-tile' + (has ? '' : ' off')}
      tabIndex={0}
      role="spinbutton"
      aria-label={def.label}
      aria-valuenow={raw}
      onPointerDown={(e) => { if (!has) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { y: e.clientY, v: raw }; }}
      onPointerMove={(e) => { if (drag.current) set(drag.current.v + (drag.current.y - e.clientY) / 3); }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onWheel={(e) => { if (has) set(raw + (e.deltaY < 0 ? 1 : -1)); }}
      onKeyDown={(e) => {
        if (!has) return;
        const s = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { set(raw + s); e.preventDefault(); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { set(raw - s); e.preventDefault(); }
      }}
    >
      <div className="fxe-th">{def.label}</div>
      <div className="fxe-tv">{fxParamText(type, k, raw)}</div>
    </div>
  );
}

/** Editor do efeito (FX1/FX2): 2 parâmetros do tipo atual + grade dos 16 tipos, como no app da Duonn. */
export function FxEditor({ dest }: { dest: string }) {
  const n = Number(dest.replace(/\D/g, '')) || 1;
  const typePath = `fx.${n}.type`;
  const cur = useParam<string>(typePath, '');
  const type = FX_TYPES.indexOf(cur) + 1; // 0 = desconhecido
  const hasType = !!useSpec(typePath);
  return (
    <div className="fxe">
      <div className="fxe-top">
        <div className="fxe-name">FX{n}</div>
        {type > 0 ? (
          <>
            <Tile path={`fx.${n}.p1`} type={type} k={0} />
            <Tile path={`fx.${n}.p2`} type={type} k={1} />
            {type >= 6 && type <= 10 && <button type="button" className="fxe-tap" disabled title="TAP (em breve)">TAP</button>}
          </>
        ) : (
          <div className="fxe-wait">aguardando a mesa…</div>
        )}
      </div>
      <div className="fxe-grid">
        {FX_TYPES.map((t, i) => (
          <button
            key={t}
            type="button"
            className={'fxe-type' + (type === i + 1 ? ' on' : '')}
            disabled={!hasType}
            onClick={() => store.set(typePath, t)}
          >
            {i + 1}. {t}
          </button>
        ))}
      </div>
    </div>
  );
}
