import { SEND_DESTS } from '@axm/shared';
import { ChannelStrip } from '../components/ChannelStrip.tsx';
import { AuxMasterStrip, MainStrip } from '../components/MainStrip.tsx';
import { useCaps, useFxType } from '../state/store.ts';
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

function DestTab({ d, on, onClick }: { d: string; on: boolean; onClick: () => void }) {
  const fxType = useFxType(d.startsWith('fx') ? Number(d.replace(/\D/g, '')) : 0);
  return (
    <button type="button" role="tab" aria-selected={on} className={(on ? 'on' : '') + (fxType ? ' two' : '')} onClick={onClick}>
      {d.replace(/(\D+)(\d+)/, '$1 $2').toUpperCase()}
      {fxType && <small>{fxType}</small>}
    </button>
  );
}

/** AUX SENDS / FX SENDS (sends on fader): abas dos destinos, strips com PRE, master do destino + MASTER. */
export function Sends({ kind, dest, onDest }: { kind: 'aux' | 'fx'; dest: string; onDest: (d: string) => void }) {
  const dests = SEND_DESTS.filter((d) => d.startsWith(kind));
  const cur = dests.includes(dest as (typeof dests)[number]) ? dest : dests[0];
  return (
    <div className={'mixer sends ' + kind}>
      <div className="sends-l">
        <div className="dtabs" role="tablist">
          {dests.map((d) => <DestTab key={d} d={d} on={d === cur} onClick={() => onDest(d)} />)}
        </div>
        <Strips dest={cur} />
      </div>
      <AuxMasterStrip dest={cur} />
      <MainStrip />
    </div>
  );
}
