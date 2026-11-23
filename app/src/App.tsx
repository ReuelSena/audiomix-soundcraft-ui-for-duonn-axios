import { useState } from 'react';
import { store, useConn, useDetail, useError, useReadOnly, useSource, useStatus } from './state/store.ts';
import { SEND_DESTS } from '@axm/shared';
import { Channel } from './views/Channel.tsx';
import { Mixer } from './views/Mixer.tsx';
import { Placeholder } from './views/Placeholder.tsx';

const TABS = ['CANAIS', 'AUX', 'FX', 'DCA', 'MAIN', 'CENAS', 'CONFIG'] as const;
type Tab = (typeof TABS)[number];

function Header() {
  const conn = useConn();
  const source = useSource();
  const status = useStatus();
  const error = useError();
  const write = status?.writeEnabled === true;
  const connLabel = { connected: 'CONECTADO', connecting: 'CONECTANDO', disconnected: 'DESCONECTADO', error: 'ERRO' }[conn];
  const toggleWrite = () => {
    if (write) store.setWriteEnabled(false);
    else if (window.confirm('Habilitar escrita na mesa?')) store.setWriteEnabled(true);
  };
  return (
    <header className="topbar">
      <div className="brand">MIX<span>·</span>CTRL</div>
      <button className="chip" onClick={() => store.toggleSource()} title="Alternar entre ponte real e simulador">
        <i className={'dot ' + conn} />
        <span className="chip-main">{connLabel}</span>
        <span className="chip-sub">{source}</span>
      </button>
      <button className={'chip rw ' + (write ? 'w' : 'r')} onClick={toggleWrite} disabled={!status} title="Modo escrita / somente leitura">
        {write ? 'ESCRITA' : 'SOMENTE LEITURA'}
      </button>
      {error && <div className="toast">{error}</div>}
      <div className="spacer" />
      <button className="panic" onClick={() => store.panic()} title="Muta o MAIN">PANIC</button>
    </header>
  );
}

function AuxBar({ dest, onPick }: { dest: string; onPick: (d: string) => void }) {
  return (
    <div className="subbar" role="tablist">
      {SEND_DESTS.map((d) => (
        <button key={d} role="tab" aria-selected={d === dest} className={'sub' + (d === dest ? ' active' : '') + (d === 'fx1' ? ' gap' : '')} onClick={() => onPick(d)}>
          {d.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function App() {
  const [tab, setTab] = useState<Tab>('CANAIS');
  const [dest, setDest] = useState<string>('aux1');
  const detail = useDetail();
  const ro = useReadOnly();
  const mixerTab = tab === 'CANAIS' || tab === 'AUX';
  return (
    <div className={'app' + (ro ? ' ro' : '')}>
      <Header />
      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={t === tab} className={'tab' + (t === tab ? ' active' : '')} onClick={() => { setTab(t); store.openDetail(null); }}>
            {t}
          </button>
        ))}
      </nav>
      {tab === 'AUX' && detail === null && <AuxBar dest={dest} onPick={setDest} />}
      <main className="content">
        {mixerTab && detail !== null ? <Channel n={detail} /> : tab === 'CANAIS' ? <Mixer /> : tab === 'AUX' ? <Mixer dest={dest} /> : <Placeholder title={tab} />}
      </main>
    </div>
  );
}
