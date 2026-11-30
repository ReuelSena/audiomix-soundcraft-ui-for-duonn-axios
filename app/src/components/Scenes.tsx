import { useEffect, useRef, useState } from 'react';
import { SCENE_NAME_MAX } from '@axm/shared';
import {
  loadScene, saveScene, sceneNameNow, sceneUi, useRenaming, useSceneCurrent, useSceneName, useScenesOpen,
} from '../state/scenes.ts';
import { store, useCaps, useLibrary } from '../state/store.ts';

/* ---------- lista genérica (visual SHOWS/SNAPSHOTS/CUES da UI24) ---------- */
interface Item { label: string; dim?: boolean }
function ListBox({ items, sel, cur, onPick, onDouble, empty }: { items: Item[]; sel: number | null; cur: number; onPick: (i: number) => void; onDouble?: (i: number) => void; empty?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector('.cur')?.scrollIntoView({ block: 'nearest' }); }, [cur]);
  return (
    <div className="sc-list" ref={ref}>
      {items.length === 0 && <div className="sc-empty">{empty ?? ''}</div>}
      {items.map((it, i) => (
        <button key={i} type="button" className={'sc-row' + (sel === i ? ' sel' : '') + (cur === i ? ' cur' : '') + (it.dim ? ' dim' : '')}
          onClick={() => onPick(i)} onDoubleClick={onDouble ? () => onDouble(i) : undefined}>{it.label}</button>
      ))}
    </div>
  );
}

/* ---------- ações (confirmação + envio) ---------- */
const doSnapLoad = (i: number, name: string, saved: boolean) => {
  if (!saved) return store.toast('Snapshot vazio — salve antes');
  if (!store.canWrite()) return;
  if (window.confirm(`Carregar o snapshot "${name}"?\nA ponte escreve na mesa tudo que for diferente.`)) store.lib('snap.load', { index: i, confirmed: true });
};
const doSnapSave = (i: number, name: string, saved: boolean) => {
  if (saved && !window.confirm(`Sobrescrever o snapshot "${name}" com o estado atual da mesa?`)) return;
  store.lib('snap.save', { index: i, confirmed: true });
};
const doCueLoad = (i: number, snap: number, name: string) => {
  if (!store.canWrite()) return;
  if (window.confirm(`Carregar o cue "${name}"?`)) store.lib('cue.load', { index: i, snap, confirmed: true });
};

/* ---------- menu pelo LCD do header (3 colunas, como a UI24) ---------- */
export function ScenesPopup() {
  const open = useScenesOpen();
  const lib = useLibrary();
  if (!open) return null;
  return (
    <div className="sc-back" onClick={() => sceneUi.close()}>
      <div className="sc-pop3" onClick={(e) => e.stopPropagation()}>
        {!lib ? <div className="sc-empty">Esta mesa não expõe shows</div> : (
          <>
            <div className="sc-c">
              <div className="sc-head">SHOWS</div>
              <ListBox items={lib.shows.map((s) => ({ label: s.name }))} sel={null} cur={lib.show} onPick={(i) => store.lib('show.load', { index: i })} />
            </div>
            <div className="sc-c">
              <div className="sc-head">SNAPSHOTS</div>
              <ListBox items={lib.snapshots.map((s) => ({ label: s.name, dim: !s.saved }))} sel={null} cur={lib.snapshot}
                onPick={(i) => { sceneUi.close(); doSnapLoad(i, lib.snapshots[i]!.name, lib.snapshots[i]!.saved); }} />
            </div>
            <div className="sc-c">
              <div className="sc-head">CUES</div>
              <ListBox items={lib.cues.map((c) => ({ label: c }))} sel={null} cur={lib.cue} empty={lib.snapshot < 0 ? '' : 'Sem cues'}
                onPick={(i) => { sceneUi.close(); doCueLoad(i, lib.snapshot, lib.cues[i]!); }} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------- aba SHOWS (Settings): SHOWS | SNAPSHOTS | CUES com botões, como a UI24 ---------- */
function Btns({ children }: { children: React.ReactNode }) { return <div className="sc-btns">{children}</div>; }

export function ShowsPanel() {
  const lib = useLibrary();
  const [ss, setSs] = useState<number | null>(null); // show selecionado
  const [sn, setSn] = useState<number | null>(null);
  const [sc, setSc] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  if (!lib) return <div className="sc-empty">Esta mesa não expõe shows</div>;
  const show = ss ?? lib.show;
  const snap = lib.snapshots[sn ?? -1];
  const cueSnap = lib.snapshot;
  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try { store.lib('show.import', { data: JSON.parse(await f.text()) }); } catch { store.toast('Arquivo inválido'); }
    if (fileRef.current) fileRef.current.value = '';
  };
  return (
    <div className="sh-panel">
      <div className="sh-cols">
        <div className="sc-col">
          <div className="sc-ttl">SHOWS</div>
          <div className="sc-wrap">
            <ListBox items={lib.shows.map((s) => ({ label: s.name }))} sel={show} cur={lib.show} onPick={setSs} onDouble={(i) => store.lib('show.load', { index: i })} />
            <Btns>
              <button type="button" onClick={() => { store.lib('show.load', { index: show }); setSn(null); setSc(null); }}>LOAD</button>
              <button type="button" onClick={() => store.lib('show.new', {})}>NEW</button>
              <button type="button" onClick={() => sceneUi.rename({ kind: 'show', index: show, initial: lib.shows[show]?.name ?? '' })}>RENAME</button>
              <button type="button" onClick={() => fileRef.current?.click()}>IMPORT</button>
              <button type="button" onClick={() => store.lib('show.export', { index: show })}>EXPORT</button>
              <button type="button" onClick={() => { if (window.confirm(`Excluir o show "${lib.shows[show]?.name}" e todos os seus snapshots?`)) { store.lib('show.delete', { index: show, confirmed: true }); setSs(null); } }}>DELETE</button>
            </Btns>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void onImport(e.target.files?.[0])} />
          </div>
        </div>

        <div className="sc-col">
          <div className="sc-ttl">SNAPSHOTS</div>
          <div className="sc-wrap">
            <ListBox items={lib.snapshots.map((s) => ({ label: s.name, dim: !s.saved }))} sel={sn} cur={lib.snapshot} onPick={(i) => { setSn(i); setSc(null); }}
              onDouble={(i) => doSnapLoad(i, lib.snapshots[i]!.name, lib.snapshots[i]!.saved)} />
            <Btns>
              <button type="button" disabled={!snap} onClick={() => snap && doSnapLoad(sn!, snap.name, snap.saved)}>LOAD</button>
              <button type="button" disabled={!snap} onClick={() => snap && doSnapSave(sn!, snap.name, snap.saved)}>SAVE</button>
              <button type="button" disabled={!snap} onClick={() => snap && sceneUi.rename({ kind: 'snap', index: sn!, initial: snap.name })}>RENAME</button>
              <button type="button" disabled={!snap?.saved} onClick={() => { if (snap && window.confirm(`Limpar o snapshot "${snap.name}"?`)) store.lib('snap.delete', { index: sn!, confirmed: true }); }}>DELETE</button>
            </Btns>
          </div>
        </div>

        <div className="sc-col">
          <div className="sc-ttl">CUES</div>
          <div className="sc-wrap">
            <ListBox items={lib.cues.map((c) => ({ label: c }))} sel={sc} cur={lib.cue} onPick={setSc} empty={cueSnap < 0 ? 'Carregue ou salve um snapshot' : 'Sem cues'}
              onDouble={(i) => doCueLoad(i, cueSnap, lib.cues[i]!)} />
            <Btns>
              <button type="button" disabled={sc === null} onClick={() => sc !== null && doCueLoad(sc, cueSnap, lib.cues[sc]!)}>LOAD</button>
              <button type="button" disabled={cueSnap < 0}
                onClick={() => { if (sc !== null && !window.confirm(`Sobrescrever o cue "${lib.cues[sc]}"?`)) return; store.lib('cue.save', { index: sc ?? -1, snap: cueSnap, confirmed: true }); }}
                title="Sem cue selecionado cria um novo; com seleção, sobrescreve">SAVE</button>
              <button type="button" disabled={sc === null} onClick={() => sc !== null && sceneUi.rename({ kind: 'cue', index: sc, snap: cueSnap, initial: lib.cues[sc]! })}>RENAME</button>
              <button type="button" disabled={sc === null} onClick={() => { if (sc !== null && window.confirm(`Excluir o cue "${lib.cues[sc]}"?`)) { store.lib('cue.delete', { index: sc, snap: cueSnap }); setSc(null); } }}>DELETE</button>
            </Btns>
          </div>
        </div>
      </div>
      <MixerScenes />
    </div>
  );
}

/* ---------- cenas nativas da mesa (seção inferior) ---------- */
function MixerScenes() {
  const total = useCaps()?.scenes ?? 0;
  const cur = useSceneCurrent();
  const [sel, setSel] = useState<number>(cur || 1);
  if (total === 0) return null;
  const items = Array.from({ length: total }, (_, i) => i + 1);
  return (
    <div className="sh-native">
      <div className="sc-ttl">MIXER SCENES (MESA)</div>
      <div className="sc-wrap">
        <NativeList items={items} sel={sel} cur={cur} onPick={setSel} />
        <Btns>
          <button type="button" onClick={() => loadScene(sel, sceneNameNow(sel))}>LOAD</button>
          <button type="button" onClick={() => saveScene(sel, sceneNameNow(sel))}>SAVE</button>
          <button type="button" onClick={() => { if (store.canWrite()) sceneUi.rename({ kind: 'scene', index: sel, initial: store.state[`scene.${sel}.name`] as string ?? '' }); }}>RENAME</button>
        </Btns>
      </div>
    </div>
  );
}
function NativeRow({ n, sel, cur, onPick }: { n: number; sel: boolean; cur: boolean; onPick: () => void }) {
  const name = useSceneName(n);
  return <button type="button" className={'sc-row' + (sel ? ' sel' : '') + (cur ? ' cur' : '')} onClick={onPick}>{name}</button>;
}
function NativeList({ items, sel, cur, onPick }: { items: number[]; sel: number; cur: number; onPick: (n: number) => void }) {
  return <div className="sc-list">{items.map((n) => <NativeRow key={n} n={n} sel={sel === n} cur={cur === n} onPick={() => onPick(n)} />)}</div>;
}

/* ---------- diálogo de renomear (show / snapshot / cue / cena da mesa) ---------- */
export function RenameDialog() {
  const t = useRenaming();
  const [draft, setDraft] = useState('');
  useEffect(() => { if (t) setDraft(t.initial); }, [t]);
  if (!t) return null;
  const ok = () => {
    const v = draft.trim().slice(0, SCENE_NAME_MAX + 8);
    if (t.kind === 'scene') { if (!store.canWrite()) return; store.scene('rename', t.index, v); }
    else if (t.kind === 'show') store.lib('show.rename', { index: t.index, name: v });
    else if (t.kind === 'snap') store.lib('snap.rename', { index: t.index, name: v });
    else store.lib('cue.rename', { index: t.index, snap: t.snap, name: v });
    sceneUi.rename(null);
  };
  const title = { show: 'RENAME SHOW', snap: 'RENAME SNAPSHOT', cue: 'RENAME CUE', scene: `RENAME SCENE (${t.index})` }[t.kind];
  return (
    <div className="cm-back" onClick={() => sceneUi.rename(null)}>
      <div className="cm-dlg" onClick={(e) => e.stopPropagation()}>
        <input autoFocus type="text" maxLength={SCENE_NAME_MAX + 8} value={draft}
          onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') sceneUi.rename(null); }} />
        <div className="cm-title">{title}</div>
        <div className="cm-act">
          <button type="button" className="ok" onClick={ok}>OK</button>
          <button type="button" className="cancel" onClick={() => sceneUi.rename(null)}>CANCEL</button>
        </div>
      </div>
    </div>
  );
}
