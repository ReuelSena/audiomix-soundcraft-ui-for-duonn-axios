import { useState } from 'react';
import { FX_PARAMS, FX_TYPES, fxParamText } from '@axm/shared';
import { store, useParam, useSpec } from '../state/store.ts';
import { Slider } from './Slider.tsx';

/** Parâmetro de efeito como fader (vertical) ou slider (horizontal), com LCD ciano no topo, como na UI24. */
function FxCtl({ path, type, k, orient }: { path: string; type: number; k: 0 | 1; orient: 'v' | 'h' }) {
  const raw = useParam<number>(path, 0);
  const has = !!useSpec(path);
  const def = FX_PARAMS[type - 1]?.[k];
  if (!def) return null;
  const set = (v: number) => store.set(path, Math.max(0, Math.min(def.max, Math.round(v))));
  const lcd = (
    <div className="fxp-lcd"><span>{def.label.replace(/^(REVERB|ECHO|GATE) /, '').replace('PREDELAY', 'PRE-DLY')}</span><b>{fxParamText(type, k, raw)}</b></div>
  );
  const sl = (
    <Slider
      orient={orient}
      cap={orient === 'v' ? 'FADER_UI_B.png' : 'SLIDER_SILVER_H.png'}
      pos={Math.min(1, raw / def.max)}
      onPos={has ? (p) => set(p * def.max) : undefined}
      disabled={!has}
      label={def.label}
      ariaMin={0}
      ariaMax={def.max}
      ariaNow={raw}
      className={'fxp-sl ' + orient}
      onKey={(e) => {
        const s = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') set(raw + s);
        else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') set(raw - s);
        else return false;
        return true;
      }}
    />
  );
  return orient === 'v' ? <div className="fxp-col">{lcd}{sl}</div> : <div className="fxp-row">{lcd}{sl}</div>;
}

/** Popup de tipos de efeito (equivale ao REVERB FX PRESETS da UI24): lista + LOAD. */
function TypePopup({ n, cur, onClose }: { n: number; cur: number; onClose: () => void }) {
  const [sel, setSel] = useState(cur > 0 ? cur : 1);
  return (
    <div className="fxp-pop" onClick={(e) => e.stopPropagation()}>
      <div className="fxp-pop-t">EFFECT TYPES — FX {n}</div>
      <div className="fxp-pop-b">
        <div className="fxp-list" role="listbox">
          {FX_TYPES.map((t, i) => (
            <button key={t} type="button" role="option" aria-selected={sel === i + 1} className={(sel === i + 1 ? 'sel ' : '') + (cur === i + 1 ? 'cur' : '')} onClick={() => setSel(i + 1)} onDoubleClick={() => { store.set(`fx.${n}.type`, t); onClose(); }}>
              {i + 1}. {t}
            </button>
          ))}
        </div>
        <div className="fxp-pop-btns">
          <button type="button" onClick={() => { store.set(`fx.${n}.type`, FX_TYPES[sel - 1]!); onClose(); }}>LOAD</button>
          <button type="button" onClick={onClose}>CLOSE</button>
        </div>
      </div>
    </div>
  );
}

/** Painel "FX n … PARAMETERS (GLOBAL)" do EDIT → FX SENDS: tipo (placa azul) e 2 parâmetros. */
export function FxPanel({ n }: { n: number }) {
  const typePath = `fx.${n}.type`;
  const name = useParam<string>(typePath, '');
  const type = FX_TYPES.indexOf(name) + 1;
  const [pop, setPop] = useState(false);
  const step = (d: number) => {
    if (!type) return;
    store.set(typePath, FX_TYPES[(type - 1 + d + FX_TYPES.length) % FX_TYPES.length]!);
  };
  const reverb = type >= 1 && type <= 5;
  return (
    <div className="fxp">
      <h3 className="fxp-h"><span>FX {n}</span> {name || '…'} PARAMETERS (GLOBAL)</h3>
      <div className="fxp-plate">
        <div className="fxp-brand">AXIOS<small>FX{n}</small></div>
        <button type="button" className="fxp-name" disabled={!type} onClick={() => setPop(true)} title="Escolher o tipo de efeito">
          <i>EFFECT</i>{name || '—'}
        </button>
        <div className="fxp-pre">
          <i>TYPE</i>
          <button type="button" aria-label="Tipo anterior" disabled={!type} onClick={() => step(-1)}>▲</button>
          <button type="button" aria-label="Próximo tipo" disabled={!type} onClick={() => step(1)}>▼</button>
        </div>
      </div>
      {type > 0 && (
        <div className="fxp-ctls">
          {reverb ? (
            <>
              <FxCtl path={`fx.${n}.p2`} type={type} k={1} orient="v" />
              <FxCtl path={`fx.${n}.p1`} type={type} k={0} orient="h" />
            </>
          ) : (
            <>
              <FxCtl path={`fx.${n}.p1`} type={type} k={0} orient="v" />
              <FxCtl path={`fx.${n}.p2`} type={type} k={1} orient="v" />
            </>
          )}
        </div>
      )}
      {pop && <div className="fxp-back" onClick={() => setPop(false)}><TypePopup n={n} cur={type} onClose={() => setPop(false)} /></div>}
    </div>
  );
}
