import { useState } from 'react';
import { store, useConn, useError, useSource, useStatus } from './state/store.ts';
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

export function App() {
  const [tab, setTab] = useState<Tab>('CANAIS');
  return (
    <div className="app">
      <Header />
      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={t === tab} className={'tab' + (t === tab ? ' active' : '')} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>
      <main className="content">{tab === 'CANAIS' ? <Mixer /> : <Placeholder title={tab} />}</main>
    </div>
  );
}
