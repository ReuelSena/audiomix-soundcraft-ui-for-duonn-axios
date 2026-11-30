import { sceneUi } from '../state/scenes.ts';
import { store, useConn, useLibrary, useStatus } from '../state/store.ts';
import { Btn } from '../components/Btn.tsx';
import { bg } from '../skin.ts';

/** Matiz (graus) de uma cor #rrggbb — usado para tingir o botão EDIT (sprite roxo) na cor da aba. */
function hueOf(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

export type View = 'mix' | 'edit' | 'aux' | 'fx' | 'settings';

/** Barra superior em metal escovado (TOPNAV-*), navegação, LCD de status, ESCRITA, PANIC e AXIOS. */
export function TopBar({ view, onView, editColor }: { view: View; onView: (v: View) => void; editColor: string }) {
  const conn = useConn();
  const lib = useLibrary();
  const curName = lib && lib.snapshot >= 0 ? lib.snapshots[lib.snapshot]?.name ?? 'Init' : 'Init';
  const status = useStatus();
  const write = status?.writeEnabled === true;
  const lcd =
    conn === 'connected' ? `* ${status ? curName : 'Init'} *` :
    conn === 'connecting' ? '* Init *' : conn === 'error' ? '* ERRO *' : '* OFFLINE *';
  const alert = conn !== 'connected' || status?.mixer === 'disconnected';
  const toggleWrite = () => {
    if (write) store.setWriteEnabled(false);
    else if (window.confirm('Habilitar escrita na mesa?')) store.setWriteEnabled(true);
  };
  return (
    <header className="tb">
      <i className="tb-groove g1" /><i className="tb-groove g2" /><i className="tb-groove g3" />
      <Btn className="tb-tv" off="TV-OFF.png" on="TV-ON.png" active={view === 'mix'} onClick={() => onView('mix')} title="Mixer" />
      <Btn className="tb-mix" off="MIXG-OFF.png" on="MIX_B100.png" active={view === 'mix'} onClick={() => onView('mix')} title="MIX/GAIN" />
      {view === 'edit' ? (
        <Btn className="tb-edit tint" off="EDT-ON.png" active pressed style={{ filter: `hue-rotate(${hueOf(editColor) - 278}deg) saturate(1.15)` }} onClick={() => onView('edit')} title="EDIT" />
      ) : (
        <Btn className="tb-edit" off="EDT-OFF.png" onClick={() => onView('edit')} title="EDIT" />
      )}
      <Btn className="tb-aux" off="AUXS-OFF.png" on="AUX-BTN_Y1.png" active={view === 'aux'} onClick={() => onView('aux')} title="AUX SENDS" />
      <Btn className="tb-fx" off="FXS-OFF.png" on="FXS-ON.png" active={view === 'fx'} onClick={() => onView('fx')} title="FX SENDS" />
      <Btn className="tb-play" off="MEDIA-PLAY.png" disabled title="Player (indisponível na Axios)" />
      <Btn className="tb-set" off="SETTINGS-OFF.png" on="SETTINGS-ON.png" active={view === 'settings'} onClick={() => onView('settings')} title="Configurações" />

      <Btn
        className={'tb-rw' + (write ? '' : ' ro')}
        off="SO-M-BTN-OFF.png"
        active={write}
        disabled={!status}
        onClick={toggleWrite}
        title="Modo escrita / somente leitura"
      >
        {write ? 'ESCRITA' : <>SÓ LEITURA</>}
      </Btn>
      <Btn className="tb-panic" off="SO-M-BTN-OFF.png" onClick={() => store.panic()} title="PANIC: muta o MAIN">PANIC</Btn>

      <button type="button" className="tb-lcd" style={{ backgroundImage: bg('TOPNAV-LED.png') }} onClick={() => sceneUi.toggle()} title="Shows / Snapshots / Cues">
        <span>{lcd}</span>
        {alert && <b className="tb-alert">!</b>}
      </button>
      <button type="button" className="tb-logo" onClick={() => onView('settings')} title="Duonn Axios 16E">AXIOS</button>
    </header>
  );
}
