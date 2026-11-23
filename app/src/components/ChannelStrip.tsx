import { memo } from 'react';
import { P } from '@axm/shared';
import { store, useParam, useSelected, useSpec } from '../state/store.ts';
import { fmtDb } from '../state/taper.ts';
import { togglePhantom } from '../state/actions.ts';
import { Fader } from './Fader.tsx';
import { Meter } from './Meter.tsx';
import { Pan } from './Pan.tsx';
import { ToggleButton } from './ToggleButton.tsx';

function ChannelStripImpl({ n, dest }: { n: number; dest?: string }) {
  const name = useParam(P.ch(n, 'name'), `CH ${n}`);
  const color = useParam(P.ch(n, 'color'), '#64748b');
  const fader = useParam(P.ch(n, 'fader'), 0);
  const mute = useParam(P.ch(n, 'mute'), false);
  const solo = useParam(P.ch(n, 'solo'), false);
  const pan = useParam(P.ch(n, 'pan'), 0);
  const gain = useParam(P.ch(n, 'gain'), 0);
  const phantom = useParam(P.ch(n, 'phantom'), false);
  const selected = useSelected() === n;
  const sendLevel = useParam(P.send(n, dest ?? 'aux1', 'level'), -Infinity);
  const sendPre = useParam(P.send(n, dest ?? 'aux1', 'pre'), false);
  const hasSend = !!useSpec(P.send(n, dest ?? 'aux1', 'level'));
  const sends = !!dest;
  const shown = sends ? sendLevel : fader;

  const set = (p: string, v: number | boolean) => store.set(P.ch(n, p), v);

  return (
    <div className={'strip' + (sends ? ' sends' : '') + (selected ? ' selected' : '') + (mute ? ' muted' : '')} style={{ ['--ch-color' as string]: color }}>
      <button type="button" className="strip-head" onClick={() => store.openDetail(n)} title="Selecionar canal">
        <span className="strip-num">{sends ? `${n} → ${dest!.toUpperCase()}` : n}</span>
        <span className="strip-name">{name}</span>
      </button>
      {sends ? (
        <div className="strip-gain">
          <div className="gain-read"><small>{dest!.toUpperCase()}</small></div>
          <ToggleButton variant="plain" on={sendPre} onClick={() => store.set(P.send(n, dest!, 'pre'), !sendPre)} title="PRE / POST fader">{sendPre ? 'PRE' : 'POS'}</ToggleButton>
        </div>
      ) : (
        <div className="strip-gain">
          <div className="gain-read"><small>GAIN</small><b>{Math.round(gain)}</b><small>dB</small></div>
          <ToggleButton variant="phantom" on={phantom} onClick={() => togglePhantom(n, name, phantom)} title="Phantom 48V">48V</ToggleButton>
        </div>
      )}
      <div className="strip-ms">
        <ToggleButton variant="mute" on={mute} onClick={() => set('mute', !mute)}>M</ToggleButton>
        <ToggleButton variant="solo" on={solo} onClick={() => set('solo', !solo)}>S</ToggleButton>
      </div>
      <div className="strip-body">
        <Meter source={`ch.${n}`} />
        <Fader value={shown} onChange={(v) => (sends ? store.set(P.send(n, dest!, 'level'), v) : set('fader', v))} disabled={sends && !hasSend} label={`${sends ? dest!.toUpperCase() : 'Fader'} ${name}`} />
      </div>
      <Pan value={pan} onChange={(v) => set('pan', v)}/>
      <div className="db-read">{fmtDb(shown)}<small> dB</small></div>
    </div>
  );
}

export const ChannelStrip = memo(ChannelStripImpl);
