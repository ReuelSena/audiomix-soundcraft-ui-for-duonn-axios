import { P } from '@axm/shared';
import { store, useParam, useStatus } from '../state/store.ts';
import { fmtDb } from '../state/taper.ts';
import { Fader } from './Fader.tsx';
import { Meter } from './Meter.tsx';
import { ToggleButton } from './ToggleButton.tsx';

export function MainStrip() {
  const fader = useParam(P.main('fader'), 0);
  const mute = useParam(P.main('mute'), false);
  const ro = useStatus()?.writeEnabled === false;
  return (
    <div className={'strip main-strip' + (mute ? ' muted' : '')} style={{ ['--ch-color' as string]: '#e6edf5' }}>
      <div className="strip-head static"><span className="strip-name">MAIN</span></div>
      <div className="strip-gain"><div className="gain-read"><small>L / R</small></div></div>
      <div className="strip-ms">
        <ToggleButton variant="mute" on={mute} onClick={() => store.set(P.main('mute'), !mute)}>MUTE</ToggleButton>
      </div>
      <div className="strip-body">
        <Meter source="main.l" />
        <Meter source="main.r" />
        <Fader value={fader} onChange={(v) => store.set(P.main('fader'), v)} disabled={ro} label="Fader MAIN" />
      </div>
      <div className="db-read">{fmtDb(fader)}<small> dB</small></div>
    </div>
  );
}
