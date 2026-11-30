import { useEffect, useRef, useState } from 'react';
import { SCENE_NAME_MAX } from '@axm/shared';
import { loadScene, saveScene, sceneUi, useSceneCurrent, useSceneName, useSceneRenaming, useScenesOpen } from '../state/scenes.ts';
import { store, useCaps } from '../state/store.ts';

function Row({ n, sel, cur, onPick, onDouble }: { n: number; sel: boolean; cur: boolean; onPick: () => void; onDouble?: () => void }) {
  const name = useSceneName(n);
  return (
    <button type="button" className={'sc-row' + (sel ? ' sel' : '') + (cur ? ' cur' : '')} onClick={onPick} onDoubleClick={onDouble}>
      {name}
    </button>
  );
}

function List({ sel, onPick, onDouble }: { sel: number | null; onPick: (n: number) => void; onDouble?: (n: number) => void }) {
  const total = useCaps()?.scenes ?? 0;
  const cur = useSceneCurrent();
  const curRef = useRef<HTMLDivElement>(null);
  useEffect(() => { curRef.current?.querySelector('.cur')?.scrollIntoView({ block: 'nearest' }); }, [cur]);
  return (
    <div className="sc-list" ref={curRef}>
      {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
        <Row key={n} n={n} sel={sel === n} cur={cur === n} onPick={() => onPick(n)} onDouble={onDouble ? () => onDouble(n) : undefined} />
      ))}
    </div>
  );
}

/** Menu aberto ao clicar no painel digital do header (estilo UI24: toque na linha carrega). */
export function ScenesPopup() {
  const open = useScenesOpen();
  const total = useCaps()?.scenes ?? 0;
  const cur = useSceneCurrent();
  if (!open) return null;
  return (
    <div className="sc-back" onClick={() => sceneUi.close()}>
      <div className="sc-pop" onClick={(e) => e.stopPropagation()}>
        <div className="sc-head">SCENES</div>
        {total === 0 ? <div className="sc-empty">Esta mesa não expõe cenas</div> : (
          <List sel={cur || null} onPick={(n) => { sceneUi.close(); loadScene(n, store.state[`scene.${n}.name`] as string || `SCENE ${n}`); }} />
        )}
      </div>
    </div>
  );
}

/** Aba de cenas em Settings (layout da aba SHOWS da UI24: lista + LOAD / SAVE / RENAME). */
export function ScenesPanel() {
  const cur = useSceneCurrent();
  const [sel, setSel] = useState<number | null>(cur || 1);
  const nm = (n: number) => (store.state[`scene.${n}.name`] as string) || `SCENE ${n}`;
  const dis = sel === null;
  return (
    <div className="sc-panel">
      <div className="sc-col">
        <div className="sc-ttl">SCENES</div>
        <div className="sc-wrap">
          <List sel={sel} onPick={setSel} onDouble={(n) => loadScene(n, nm(n))} />
          <div className="sc-btns">
            <button type="button" disabled={dis} onClick={() => sel && loadScene(sel, nm(sel))}>LOAD</button>
            <button type="button" disabled={dis} onClick={() => sel && saveScene(sel, nm(sel))}>SAVE</button>
            <button type="button" disabled={dis} onClick={() => { if (sel && store.canWrite()) sceneUi.rename(sel); }}>RENAME</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Diálogo de renomear cena (mesmo visual do RENAME do canal). */
export function SceneRenameDialog() {
  const n = useSceneRenaming();
  const cur = useSceneName(n ?? 1);
  const [draft, setDraft] = useState('');
  useEffect(() => { if (n) setDraft((store.state[`scene.${n}.name`] as string) ?? ''); }, [n]);
  if (!n) return null;
  const ok = () => {
    if (!store.canWrite()) return;
    store.scene('rename', n, draft.trim().slice(0, SCENE_NAME_MAX));
    sceneUi.rename(null);
  };
  return (
    <div className="cm-back" onClick={() => sceneUi.rename(null)}>
      <div className="cm-dlg" onClick={(e) => e.stopPropagation()}>
        <input autoFocus type="text" maxLength={SCENE_NAME_MAX} value={draft} placeholder={cur}
          onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') sceneUi.rename(null); }} />
        <div className="cm-title">RENAME SCENE ({n})</div>
        <div className="cm-act">
          <button type="button" className="ok" onClick={ok}>OK</button>
          <button type="button" className="cancel" onClick={() => sceneUi.rename(null)}>CANCEL</button>
        </div>
      </div>
    </div>
  );
}
