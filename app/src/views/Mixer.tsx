import { useState } from 'react';
import { SEND_DESTS } from '@axm/shared';
import { FxEditor } from '../components/FxEditor.tsx';
import { ChannelStrip } from '../components/ChannelStrip.tsx';
import { AuxMasterStrip, MainStrip } from '../components/MainStrip.tsx';
import { useCaps } from '../state/store.ts';
import { RightPanel } from './RightPanel.tsx';
import type { View } from './TopBar.tsx';

function Strips({ dest }: { dest?: string }) {
  const caps = useCaps();
  const n = caps?.channels ?? 0;
  return (
    <div className="strips">
      {n === 0 && <div className="empty">Aguardando a mesa…</div>}
      {Array.from({ length: n }, (_, i) => <ChannelStrip key={i + 1} n={i + 1} dest={dest} />)}
    </div>
  );
}

/** MIX/GAIN: fileira de canais (rolagem horizontal) + MASTER + painel azul. */
export function Mixer({ onView }: { onView: (v: View) => void }) {
  return (
    <div className="mixer">
      <Strips />
      <MainStrip />
      <RightPanel onView={onView} />
    </div>
  );
}

/** AUX SENDS / FX SENDS (sends on fader): abas dos destinos, strips com PRE, master do destino + MASTER. */
export function Sends({ kind, dest, onDest }: { kind: 'aux' | 'fx'; dest: string; onDest: (d: string) => void }) {
  const dests = SEND_DESTS.filter((d) => d.startsWith(kind));
  const cur = dests.includes(dest as (typeof dests)[number]) ? dest : dests[0];
  const [editFx, setEditFx] = useState(false);
  return (
    <div className={'mixer sends ' + kind}>
      <div className="sends-l">
        <div className="dtabs" role="tablist">
          {dests.map((d) => (
            <button key={d} type="button" role="tab" aria-selected={d === cur} className={d === cur ? 'on' : ''} onClick={() => onDest(d)}>
              {d.replace(/(\D+)(\d+)/, '$1 $2').toUpperCase()}
            </button>
          ))}
          {kind === 'fx' && (
            <button type="button" className={'dt-fx' + (editFx ? ' on' : '')} aria-pressed={editFx} onClick={() => setEditFx(!editFx)} title="Tipo e parâmetros do efeito">EFFECTS</button>
          )}
        </div>
        {kind === 'fx' && editFx ? <FxEditor dest={cur} /> : <Strips dest={cur} />}
      </div>
      <AuxMasterStrip dest={cur} />
      <MainStrip />
    </div>
  );
}
