import { useState } from 'react';
import { store, useDetail, useError, useReadOnly, useSelected } from './state/store.ts';
import { TAB_COLORS } from './skin.ts';
import { ChannelMenu } from './components/ChannelMenu.tsx';
import { SceneRenameDialog, ScenesPopup } from './components/Scenes.tsx';
import { Edit, type EditTab } from './views/Edit.tsx';
import { Mixer, Sends } from './views/Mixer.tsx';
import { Settings } from './views/Settings.tsx';
import { TopBar, type View } from './views/TopBar.tsx';

export function App() {
  const [view, setView] = useState<View>('mix');
  const [editTab, setEditTab] = useState<EditTab>('input');
  const [auxDest, setAuxDest] = useState('aux1');
  const [fxDest, setFxDest] = useState('fx1');
  const detail = useDetail();
  const selected = useSelected();
  const error = useError();
  const ro = useReadOnly();

  // 2º toque no rótulo do canal (store.openDetail) abre o EDIT daquele canal.
  const editing = view === 'edit' || detail !== null;
  const cur: View = detail !== null ? 'edit' : view;
  const go = (v: View) => {
    if (v === 'edit') store.openDetail(selected ?? 1);
    else store.openDetail(null);
    setView(v);
  };
  const ch = detail ?? selected ?? 1;
  const mode = cur === 'edit' ? TAB_COLORS[editTab] : TAB_COLORS[cur] ?? TAB_COLORS.mix;

  return (
    <div className={'app v-' + cur + (ro ? ' ro' : '')} style={{ ['--mode' as string]: mode }}>
      <TopBar view={cur} onView={go} editColor={TAB_COLORS[editTab]} />
      <main className="main">
        {editing ? (
          <Edit n={ch} tab={editTab} onTab={setEditTab} />
        ) : cur === 'aux' ? (
          <Sends kind="aux" dest={auxDest} onDest={setAuxDest} />
        ) : cur === 'fx' ? (
          <Sends kind="fx" dest={fxDest} onDest={setFxDest} />
        ) : cur === 'settings' ? (
          <Settings />
        ) : (
          <Mixer onView={go} />
        )}
      </main>
      <ChannelMenu />
      <ScenesPopup />
      <SceneRenameDialog />
      {error && <div className="toast" role="alert">{error}</div>}
    </div>
  );
}
