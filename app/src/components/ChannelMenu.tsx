import { useEffect, useState } from 'react';
import { CH_COLORS, NAME_MAX, P } from '@axm/shared';
import { chMenu, useChMenu } from '../state/chmenu.ts';
import { store, useCaps, useChName, useParam, useSpec } from '../state/store.ts';

/** Menu de canal estilo UI24: pressão longa na etiqueta → RENAME / COLOR (demais itens: em breve). */
export function ChannelMenu() {
  const m = useChMenu();
  if (!m) return null;
  return (
    <div className="cm-back" onClick={() => chMenu.close()} onContextMenu={(e) => { e.preventDefault(); chMenu.close(); }}>
      <div onClick={(e) => e.stopPropagation()}>
        {m.kind === 'menu' && <Menu n={m.n} x={m.x} y={m.y} />}
        {m.kind === 'rename' && <Rename n={m.n} />}
        {m.kind === 'color' && <Color n={m.n} />}
      </div>
    </div>
  );
}

function Menu({ n, x, y }: { n: number; x: number; y: number }) {
  const name = useChName(n);
  const hasName = !!useSpec(P.ch(n, 'name'));
  const hasColor = !!useSpec(P.ch(n, 'color'));
  const left = Math.max(8, Math.min(x - 100, window.innerWidth - 208));
  const top = Math.max(8, Math.min(y - 260, window.innerHeight - 270));
  const soon = ['CHANNEL PRESETS', 'COPY SETTINGS', 'PASTE SETTINGS', 'ASSIGN SG & VCA', 'RESET CHANNEL'];
  return (
    <div className="cm-menu" style={{ left, top }}>
      <div className="cm-t">{name}</div>
      <button type="button" disabled={!hasName} onClick={() => chMenu.go('rename')}>RENAME</button>
      <button type="button" disabled={!hasColor} onClick={() => chMenu.go('color')}>COLOR</button>
      {soon.map((s) => <button key={s} type="button" disabled title="Em breve">{s}</button>)}
    </div>
  );
}

function Rename({ n }: { n: number }) {
  const total = useCaps()?.channels ?? 16;
  const saved = useParam<string>(P.ch(n, 'name'), '');
  const [draft, setDraft] = useState(saved);
  useEffect(() => setDraft(saved), [n, saved]);
  const move = (d: number) => chMenu.go('rename', ((n - 1 + d + total) % total) + 1);
  const ok = () => {
    if (!store.canWrite()) return;
    if (draft !== saved) store.set(P.ch(n, 'name'), draft.slice(0, NAME_MAX));
    chMenu.close();
  };
  return (
    <div className="cm-dlg">
      <div className="cm-nav">
        <button type="button" onClick={() => move(-1)}>&lt;</button>
        <button type="button" onClick={() => move(1)}>&gt;</button>
      </div>
      <input autoFocus type="text" maxLength={NAME_MAX} value={draft} placeholder={`CH ${n}`}
        onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') chMenu.close(); }} />
      <div className="cm-title">RENAME CHANNEL (CH {n})</div>
      <div className="cm-act">
        <button type="button" className="ok" onClick={ok}>OK</button>
        <button type="button" className="cancel" onClick={() => chMenu.close()}>CANCEL</button>
      </div>
    </div>
  );
}

function Color({ n }: { n: number }) {
  const cur = useParam(P.ch(n, 'color'), CH_COLORS[0] as string);
  const pick = (c: string) => { if (store.canWrite()) { store.set(P.ch(n, 'color'), c); chMenu.close(); } };
  return (
    <div className="cm-dlg">
      <div className="cm-title top">COLOR (CH {n})</div>
      <div className="cm-pal">
        {CH_COLORS.map((c, i) => (
          <button key={i} type="button" className={c === cur ? 'on' : ''} style={i === 0 ? undefined : { background: c }} title={i === 0 ? 'Sem cor' : `Cor ${i}`} onClick={() => pick(c)}>
            {i === 0 ? 'OFF' : ''}
          </button>
        ))}
      </div>
    </div>
  );
}
