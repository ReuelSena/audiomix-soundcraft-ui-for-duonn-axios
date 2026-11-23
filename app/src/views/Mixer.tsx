import { ChannelStrip } from '../components/ChannelStrip.tsx';
import { MainStrip } from '../components/MainStrip.tsx';
import { useCaps } from '../state/store.ts';

/** Fileira de canais (rolagem horizontal) + MAIN fixo à direita. */
export function Mixer() {
  const caps = useCaps();
  const n = caps?.channels ?? 0;
  return (
    <div className="mixer">
      <div className="strips">
        {n === 0 && <div className="empty">Aguardando a mesa…</div>}
        {Array.from({ length: n }, (_, i) => <ChannelStrip key={i + 1} n={i + 1} />)}
      </div>
      {n > 0 && <MainStrip />}
    </div>
  );
}
