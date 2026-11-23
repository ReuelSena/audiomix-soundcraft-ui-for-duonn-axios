import { ChannelStrip } from '../components/ChannelStrip.tsx';
import { MainStrip } from '../components/MainStrip.tsx';
import { useCaps } from '../state/store.ts';

/** Fileira de canais (rolagem horizontal) + MAIN fixo à direita. Com `dest`: faders = sends (sends on fader). */
export function Mixer({ dest }: { dest?: string }) {
  const caps = useCaps();
  const n = caps?.channels ?? 0;
  return (
    <div className={'mixer' + (dest ? ' sends-mode' : '')}>
      <div className="strips">
        {n === 0 && <div className="empty">Aguardando a mesa…</div>}
        {Array.from({ length: n }, (_, i) => <ChannelStrip key={i + 1} n={i + 1} dest={dest} />)}
      </div>
      {n > 0 && (dest ? <AuxMasterStrip dest={dest} /> : <MainStrip />)}
    </div>
  );
}

/** Master do AUX/FX ainda sem mapeamento no contrato (aux.<n>.fader / fx.<n>.fader). */
function AuxMasterStrip({ dest }: { dest: string }) {
  return (
    <div className="strip main-strip aux-master disabled" style={{ ['--ch-color' as string]: 'var(--aux)' }}>
      <div className="strip-head static"><span className="strip-name">{dest.toUpperCase()}</span></div>
      <div className="aux-wait">aguardando mapeamento</div>
      <div className="strip-body"><div className="fader disabled"><div className="fader-rail"><div className="fader-slot" /></div></div></div>
      <div className="db-read">--</div>
    </div>
  );
}
