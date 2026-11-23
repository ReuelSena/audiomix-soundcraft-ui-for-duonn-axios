import { memo } from 'react';
import { P } from '@axm/shared';
import { store, useParam, useSelected, useStatus } from '../state/store.ts';
import { fmtDb } from '../state/taper.ts';
import { Fader } from './Fader.tsx';
import { Meter } from './Meter.tsx';
import { Pan } from './Pan.tsx';
import { ToggleButton } from './ToggleButton.tsx';

function ChannelStripImpl({ n }: { n: number }) {
  const name = useParam(P.ch(n, 'name'), `CH ${n}`);
  const color = useParam(P.ch(n, 'color'), '#64748b');
  const fader = useParam(P.ch(n, 'fader'), 0);
  const mute = useParam(P.ch(n, 'mute'), false);
  const solo = useParam(P.ch(n, 'solo'), false);
  const pan = useParam(P.ch(n, 'pan'), 0);
  const gain = useParam(P.ch(n, 'gain'), 0);
  const phantom = useParam(P.ch(n, 'phantom'), false);
  const selected = useSelected() === n;
  const ro = useStatus()?.writeEnabled === false;

  const set = (p: string, v: number | boolean) => store.set(P.ch(n, p), v);
  const togglePhantom = () => {
    // 48V exige confirmação (ParamSpec.confirm) — só ao LIGAR
    if (!phantom && !window.confirm(`Ligar 48V no canal ${n} (${name})?\nPode danificar microfones dinâmicos/fitas.`)) return;
    store.set(P.ch(n, 'phantom'), !phantom, true);
  };

  return (
    <div className={'strip' + (selected ? ' selected' : '') + (mute ? ' muted' : '')} style={{ ['--ch-color' as string]: color }}>
      <button type="button" className="strip-head" onClick={() => store.select(n)} title="Selecionar canal">
        <span className="strip-num">{n}</span>
        <span className="strip-name">{name}</span>
      </button>
      <div className="strip-gain">
        <div className="gain-read"><small>GAIN</small><b>{Math.round(gain)}</b><small>dB</small></div>
        <ToggleButton variant="phantom" on={phantom} onClick={togglePhantom} title="Phantom 48V">48V</ToggleButton>
      </div>
      <div className="strip-ms">
        <ToggleButton variant="mute" on={mute} onClick={() => set('mute', !mute)}>M</ToggleButton>
        <ToggleButton variant="solo" on={solo} onClick={() => set('solo', !solo)}>S</ToggleButton>
      </div>
      <div className="strip-body">
        <Meter source={`ch.${n}`} />
        <Fader value={fader} onChange={(v) => set('fader', v)} disabled={ro} label={`Fader ${name}`} />
      </div>
      <Pan value={pan} onChange={(v) => set('pan', v)} disabled={ro} />
      <div className="db-read">{fmtDb(fader)}<small> dB</small></div>
    </div>
  );
}

export const ChannelStrip = memo(ChannelStripImpl);
