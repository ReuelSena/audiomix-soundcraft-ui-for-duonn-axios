import { useState } from 'react';
import { ScenesPanel } from '../components/Scenes.tsx';
import { store, useCaps, useConn, useSource, useStatus } from '../state/store.ts';

function Seg({ label, options, value, onPick, disabled }: { label: string; options: string[]; value: number; onPick: (i: number) => void; disabled?: boolean }) {
  return (
    <div className="st-row">
      <label>{label}:</label>
      <div className="st-seg">
        {options.map((o, i) => (
          <button key={o} type="button" className={i === value ? 'on' : ''} disabled={disabled} onClick={() => i !== value && onPick(i)}>{o}</button>
        ))}
      </div>
    </div>
  );
}

/** Configurações no estilo da aba SETTINGS da UI24: fonte, modo escrita, PANIC, informações. */
export function Settings() {
  const conn = useConn();
  const source = useSource();
  const status = useStatus();
  const caps = useCaps();
  const [tab, setTab] = useState<'conn' | 'scenes'>('conn');
  const write = status?.writeEnabled === true;
  return (
    <div className="settings">
      <div className="st-tabs">
        <span className={tab === 'scenes' ? 'on' : ''} onClick={() => setTab('scenes')}>SCENES</span>
        <span className={tab === 'conn' ? 'on' : ''} onClick={() => setTab('conn')}>CONEXÃO</span>
      </div>
      <div className="st-body">
        {tab === 'scenes' ? <ScenesPanel /> : <>
        <Seg label="FONTE" options={['PONTE', 'SIMULADOR']} value={store.source === 'sim' ? 1 : 0} onPick={() => store.toggleSource()} />
        <Seg
          label="MODO"
          options={['SOMENTE LEITURA', 'ESCRITA']}
          value={write ? 1 : 0}
          disabled={!status}
          onPick={(i) => { if (i === 0) store.setWriteEnabled(false); else if (window.confirm('Habilitar escrita na mesa?')) store.setWriteEnabled(true); }}
        />
        <div className="st-row">
          <label>PANIC:</label>
          <button type="button" className="st-panic" onClick={() => store.panic()}>PANIC — MUTA O MAIN</button>
        </div>
        <div className="st-info">
          <div><label>CONEXÃO</label><b>{conn.toUpperCase()}</b></div>
          <div><label>FONTE</label><b>{source}</b></div>
          <div><label>MESA</label><b>{caps?.model ?? '--'}</b></div>
          <div><label>STATUS DA MESA</label><b>{status?.mixer?.toUpperCase() ?? '--'}</b></div>
          <div><label>DRIVER</label><b>{status?.driver ?? '--'}</b></div>
          <div><label>CLIENTES</label><b>{status?.clients ?? '--'}</b></div>
          <div><label>CANAIS</label><b>{caps ? `${caps.channels} · AUX ${caps.aux} · FX ${caps.fx}` : '--'}</b></div>
        </div>
        </>}
      </div>
    </div>
  );
}
