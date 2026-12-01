import { P } from '@axm/shared';
import { store, useFxType, useParam, useSpec } from '../state/store.ts';
import { fmtLcd } from '../state/taper.ts';
import { Btn } from './Btn.tsx';
import { Fader } from './Fader.tsx';
import { GrMeter, Meter, MeterScale } from './Meter.tsx';
import { Pan } from './Pan.tsx';

/** MASTER estilo UI24: LCD amarelo, balanço, MUTE ALL / DIM, meters L/R, capa vermelha. */
export function MainStrip({ label = true }: { label?: boolean }) {
  const fader = useParam(P.main('fader'), 0);
  const mute = useParam(P.main('mute'), false);
  const hasMute = !!useSpec(P.main('mute'));
  return (
    <div className="ms">
      <div className="ch-top" />
      <div className="ch-mid" />
      <div className="ch-bot" />
      {label && <div className="ch-lab ms-lab">MASTER</div>}
      <div className="lcd ye">{fmtLcd(fader)}</div>
      <Pan value={0} disabled label="Balanço (aguardando mapeamento)" />
      <Btn className="b-mall" off="SO-S-SLV.png" on="SO-S-RED.png" active={mute} disabled={!hasMute} onClick={() => store.set(P.main('mute'), !mute)} title="Muta o MAIN">
        MUTE<br />ALL
      </Btn>
      <Btn className="b-dim" off="SO-S-SLV.png" disabled title="DIM (aguardando mapeamento)">DIM</Btn>
      <Meter source="main.l" className="ml" />
      <Meter source="main.r" className="mr" />
      <MeterScale className="mm" />
      <GrMeter className="gl" />
      <GrMeter className="grr" />
      <div className="lr"><span>L</span><span>R</span></div>
      <Fader value={fader} onChange={(v) => store.set(P.main('fader'), v)} cap="red" label="Fader MASTER" />
    </div>
  );
}

/** Master do AUX/FX (sends on fader). aux.<n>.fader / fx.<n>.fader: só ativo se a mesa expuser. */
export function AuxMasterStrip({ dest }: { dest: string }) {
  const fx = dest.startsWith('fx');
  const num = Number(dest.replace(/\D/g, ''));
  const base = fx ? P.fx(num, '') : P.aux(num, '');
  const fpath = base + 'fader', mpath = base + 'mute';
  const fader = useParam(fpath, 0);
  const mute = useParam(mpath, false);
  const hasF = !!useSpec(fpath), hasM = !!useSpec(mpath);
  const name = useParam(base + 'name', '') || `${fx ? 'FX' : 'AUX'} ${num}`;
  const fxType = useFxType(fx ? num : 0);
  return (
    <div className={'ms ams' + (fx ? ' fx' : '')}>
      <button type="button" className="copymix" disabled title="COPY MIX (indisponível)">COPY MIX</button>
      <div className="ch-top" />
      <div className="ch-mid" />
      <div className="ch-bot" />
      <div className="ch-lab ms-lab">{name}{fxType && <small className="ms-fxt">{fxType}</small>}</div>
      <div className="lcd ye">{hasF ? fmtLcd(fader) : '--'}</div>
      <Btn className="b-mm" off="M-MUTE-OFF.png" on="M-MUTE-ON.png" active={mute} disabled={!hasM} onClick={() => store.set(mpath, !mute)} title="Mute" />
      <Btn className="b-ms" off="M-SOLO-OFF.png" disabled title="Solo (aguardando mapeamento)" />
      <Meter source={`${fx ? 'fx' : 'aux'}.${num}`} className="m1" />
      <MeterScale className="m1" />
      <GrMeter />
      <Fader value={fader} maxDb={0} onChange={(v) => store.set(fpath, v)} cap={fx ? 'blue' : 'yellow'} disabled={!hasF} label={`Master ${name}`} />
      <div className="ch-name">{name}{fxType && <small className="ms-fxt">{fxType}</small>}</div>
      {!hasF && <div className="wait-tag">aguardando<br />mapeamento</div>}
    </div>
  );
}
