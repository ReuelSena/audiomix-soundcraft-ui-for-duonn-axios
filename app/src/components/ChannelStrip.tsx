import { memo, useEffect, useRef, useState } from 'react';
import { P } from '@axm/shared';
import { chMenu } from '../state/chmenu.ts';
import { store, useChName, useParam, useSelected, useSpec } from '../state/store.ts';
import { fmtLcd } from '../state/taper.ts';
import { Btn } from './Btn.tsx';
import { Fader } from './Fader.tsx';
import { GrMeter, Meter, MeterScale } from './Meter.tsx';
import { Pan, fmtPan } from './Pan.tsx';

const PAN_LCD_MS = 1300;

/** Enquanto o pan é arrastado (e ~1,3 s depois) o LCD do strip mostra o pan, como na UI24. */
export function usePanLcd(): [boolean, () => void] {
  const [on, setOn] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  const touch = () => {
    setOn(true);
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => setOn(false), PAN_LCD_MS);
  };
  return [on, touch];
}

interface Props {
  n: number;
  /** Destino do "sends on fader" (aux1..aux8, fx1, fx2). Sem dest = MIX/GAIN. */
  dest?: string;
  /** Rótulo inferior (some quando a tela tem seletor próprio, ex.: EDIT). */
  label?: boolean;
}

/** Strip de canal estilo UI24 (112 px): LCD, pan, MUTE/SOLO (ou MUTE/PRE/POST PROC), meter, fader, nome. */
function ChannelStripImpl({ n, dest, label = true }: Props) {
  const name = useChName(n);
  const chColor = useParam(P.ch(n, 'color'), '');
  const fader = useParam(P.ch(n, 'fader'), 0);
  const mute = useParam(P.ch(n, 'mute'), false);
  const solo = useParam(P.ch(n, 'solo'), false);
  const pan = useParam(P.ch(n, 'pan'), 0);
  const selected = useSelected() === n;
  const d = dest ?? 'aux1';
  const sendPath = P.send(n, d, 'level');
  const prePath = P.send(n, d, 'pre');
  const sendLevel = useParam(sendPath, -Infinity);
  const sendPre = useParam(prePath, false);
  const hasSend = !!useSpec(sendPath);
  const hasPre = !!useSpec(prePath);
  const hasSolo = !!useSpec(P.ch(n, 'solo'));
  const hasPan = !!useSpec(P.ch(n, 'pan'));
  const pair = Math.ceil(n / 2);
  const linked = useParam<boolean>(`link.${pair}`, false);
  const sends = !!dest;
  const shown = sends ? sendLevel : fader;
  const set = (p: string, v: number | boolean) => store.set(P.ch(n, p), v);
  /** Canal linkado: o par acompanha pelo mesmo deslocamento em dB (a mesa não faz isso sozinha). */
  const setFader = (v: number) => {
    set('fader', v);
    if (!linked) return;
    const o = n % 2 ? n + 1 : n - 1;
    const cur = Number(store.state[P.ch(o, 'fader')]);
    if (!Number.isFinite(cur) || !Number.isFinite(v) || !Number.isFinite(fader)) return;
    store.set(P.ch(o, 'fader'), Math.max(-90, Math.min(10, Math.round((cur + v - fader) * 10) / 10)));
  };
  const [panLcd, touchPan] = usePanLcd();
  const lp = useRef<{ t?: number; fired: boolean }>({ fired: false });
  const lpStart = (e: React.PointerEvent) => {
    const { clientX: x, clientY: y } = e;
    lp.current.fired = false;
    window.clearTimeout(lp.current.t);
    lp.current.t = window.setTimeout(() => { lp.current.fired = true; chMenu.open(n, x, y); }, 500);
  };
  const lpStop = () => window.clearTimeout(lp.current.t);
  const pick = () => (selected ? store.openDetail(n) : store.select(n));

  return (
    <div className={'ch' + (sends ? ' aux' : '') + (selected ? ' sel' : '') + (label ? '' : ' nolab')}>
      <div className="ch-top" />
      <div className="ch-mid" />
      <div className="ch-bot" />
      {label && (
        <button type="button" className="ch-lab" style={chColor && chColor !== '#888888' ? { ['--chc' as string]: chColor } : undefined} onClick={() => { if (lp.current.fired) { lp.current.fired = false; return; } pick(); }}
          onPointerDown={lpStart} onPointerUp={lpStop} onPointerLeave={lpStop} onPointerCancel={lpStop}
          onContextMenu={(e) => { e.preventDefault(); chMenu.open(n, e.clientX, e.clientY); }}
          title="Toque: seleciona · 2º toque: EDIT · Segure: menu do canal">
          {name}
        </button>
      )}

      <div className="lcd cy">{panLcd ? fmtPan(pan) : fmtLcd(shown)}</div>
      <Pan value={pan} onChange={hasPan ? (v) => set('pan', v) : undefined} disabled={!hasPan} label={`Pan ${name}`} onTouch={touchPan} />
      <Btn className="b-mute" off="MUTE-SC-OFF.png" on="MUTE-SC-ON.png" active={mute} onClick={() => set('mute', !mute)} title="Mute" />
      {sends ? (
        <>
          <Btn className="b-solo" off="PRE-OFF.png" on="PRE.png" active={sendPre} disabled={!hasPre} onClick={() => store.set(prePath, !sendPre)} title="PRE / POST fader" />
          <Btn className="b-pp" off="PP-OFF.png" disabled title="POST PROC (aguardando mapeamento)" />
        </>
      ) : (
        <Btn className="b-solo" off="SOLO-SC-OFF.png" on="SOLO-SC-ON.png" active={solo} disabled={!hasSolo} onClick={() => set('solo', !solo)} title="Solo" />
      )}

      <Meter source={`ch.${n}`} fader={P.ch(n, 'fader')} send={sends ? sendPath : undefined} className="m1" />
      <MeterScale className="m1" />
      {!sends && <GrMeter />}
      <Fader
        value={shown}
        onChange={(v) => (sends ? store.set(sendPath, v) : setFader(v))}
        link={linked && !sends ? (n % 2 ? 'l' : 'r') : undefined}
        disabled={sends && !hasSend}
        maxDb={sends ? 0 : undefined}
        label={`${sends ? d.toUpperCase() : 'Fader'} ${name}`}
      />
      <div className="ch-name" onClick={pick}>{label ? `CH ${n}` : name}</div>
    </div>
  );
}

export const ChannelStrip = memo(ChannelStripImpl);
