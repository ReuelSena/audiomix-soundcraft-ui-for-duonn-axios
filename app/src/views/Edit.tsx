import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CH_COLORS, NAME_MAX, P, SEND_DESTS } from '@axm/shared';
import { Btn } from '../components/Btn.tsx';
import { ChannelStrip } from '../components/ChannelStrip.tsx';
import { Fader } from '../components/Fader.tsx';
import { MainStrip } from '../components/MainStrip.tsx';
import { Meter } from '../components/Meter.tsx';
import { Pan, fmtPan } from '../components/Pan.tsx';
import { Slider } from '../components/Slider.tsx';
import { Tent } from '../components/Tent.tsx';
import { togglePhantom } from '../state/actions.ts';
import { store, useCaps, useParam, useSpec } from '../state/store.ts';
import { fmtLcd } from '../state/taper.ts';
import { TAB_COLORS } from '../skin.ts';

export const EDIT_TABS = [
  ['input', 'INPUT'],
  ['eq', 'EQ'],
  ['gate', 'GATE'],
  ['comp', 'COMP'],
  ['fxs', 'FX SENDS'],
  ['auxs', 'AUX SENDS'],
  ['patch', 'PATCHING'],
] as const;
export type EditTab = (typeof EDIT_TABS)[number][0];

const WAIT = <div className="wait-note">aguardando mapeamento</div>;

/** Tamanho (px) de um elemento, atualizado por ResizeObserver: os gráficos acompanham a janela. */
function useSize<T extends HTMLElement>(): [React.RefObject<T | null>, number, number] {
  const ref = useRef<T>(null);
  const [sz, setSz] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setSz([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, sz[0], sz[1]];
}

/**
 * Coluna de parâmetro vertical (cabeçalho, valor, limite superior, trilho que estica, limite inferior),
 * no estilo dos controles do EQ/COMP da UI24. Layout em flex: nada sobrepõe o curso do fader.
 */
function VParam({ title, value, unit, top, bottom, pos, cap = 'FADER_UI_B.png', onPos, onReset, tent, label }: {
  title: string; value: string; unit?: string; top?: string; bottom: string; pos: number; cap?: string;
  onPos?: (p: number) => void; onReset?: () => void; tent?: string; label?: string;
}) {
  return (
    <div className={'vp' + (onPos ? '' : ' na')}>
      <div className="vp-h">{title}{tent && <Tent path={tent} />}</div>
      <div className="vp-v">{value}<small>{unit}</small></div>
      {top !== undefined && <div className="vp-top">{top}</div>}
      <div className="vp-trk">
        <Slider orient="v" className="vp-sl" cap={cap} pos={pos} onPos={onPos} onReset={onReset} disabled={!onPos} label={label ?? title}>
          <div className="vp-ticks">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ bottom: `${(i / 6) * 100}%` }} />)}</div>
        </Slider>
      </div>
      <div className="vp-bot">{bottom}</div>
    </div>
  );
}

/** Editor de nome (campo de texto) e cor (paleta de 12 + CLR) do canal. */
function NameColor({ n }: { n: number }) {
  const name = useParam(P.ch(n, 'name'), '');
  const color = useParam(P.ch(n, 'color'), CH_COLORS[0] as string);
  const hasName = !!useSpec(P.ch(n, 'name'));
  const hasColor = !!useSpec(P.ch(n, 'color'));
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const commit = () => {
    if (draft !== null && draft !== name && store.canWrite()) store.set(P.ch(n, 'name'), draft.slice(0, NAME_MAX));
    setDraft(null);
  };
  if (!hasName && !hasColor) return null;
  return (
    <div className="in-nc">
      {hasName && (
        <label className="nc-name">NOME
          <input type="text" maxLength={NAME_MAX} placeholder={`CH ${n}`} value={draft ?? name}
            onChange={(e) => setDraft(e.target.value)} onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setDraft(null); e.currentTarget.blur(); } }} />
        </label>
      )}
      {hasColor && (
        <div className="nc-color">
          <button type="button" className="nc-cur" style={{ background: color }} title="Cor do canal" onClick={() => setOpen(!open)}>COR</button>
          {open && (
            <div className="nc-pal">
              {CH_COLORS.map((c, i) => (
                <button key={i} type="button" className={c === color ? 'on' : ''} style={i === 0 ? undefined : { background: c }} title={i === 0 ? 'Sem cor (CLR)' : `Cor ${i}`}
                  onClick={() => { if (store.canWrite()) { store.set(P.ch(n, 'color'), c); setOpen(false); } }}>{i === 0 ? 'CLR' : ''}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function InputTab({ n }: { n: number }) {
  const name = useParam(P.ch(n, 'name'), `CH ${n}`);
  const gain = useParam(P.ch(n, 'gain'), 0);
  const delay = useParam(P.ch(n, 'delay'), 0);
  const pan = useParam(P.ch(n, 'pan'), 0);
  const phantom = useParam(P.ch(n, 'phantom'), false);
  const hiz = useParam(P.ch(n, 'hiz'), false);
  const phase = useParam(P.ch(n, 'phase'), false);
  const gs = useSpec(P.ch(n, 'gain'));
  const ds = useSpec(P.ch(n, 'delay'));
  const hasPan = !!useSpec(P.ch(n, 'pan'));
  const hasPh = !!useSpec(P.ch(n, 'phantom'));
  const hasHiz = !!useSpec(P.ch(n, 'hiz'));
  const hasPhase = !!useSpec(P.ch(n, 'phase'));
  const set = (p: string, v: number | boolean) => store.set(P.ch(n, p), v);
  const gMin = gs?.min ?? 0, gMax = gs?.max ?? 63;
  const dMin = ds?.min ?? 0, dMax = ds?.max ?? 40;
  const setDelay = (v: number) => set('delay', Math.round(Math.min(dMax, Math.max(dMin, v)) * 10) / 10);
  return (
    <div className="ed-pane input">
      <h3 className="ed-title">INPUT: <span>{name}</span></h3>
      <div className="in-row">
        <div className="in-faders">
          {gs && (
            <VParam title="GAIN" tent={P.ch(n, 'gain')} value={(Math.round(gain * 2) / 2).toString()} unit="dB" top={`${gMax}dB`} bottom={`${gMin}dB`}
              pos={(gain - gMin) / (gMax - gMin)} cap="FADER-RED2.png"
              onPos={(p) => set('gain', Math.round((gMin + p * (gMax - gMin)) * 2) / 2)} onReset={() => set('gain', gMin)} label="Gain" />
          )}
          {ds && (
            <>
              <VParam title="DELAY" tent={P.ch(n, 'delay')} value={delay.toFixed(1)} unit="ms" top={`${dMax}ms`} bottom={`${dMin}ms`}
                pos={(delay - dMin) / (dMax - dMin)} onPos={(p) => setDelay(dMin + p * (dMax - dMin))} onReset={() => setDelay(0)} label="Delay" />
              <div className="fine">
                <Btn off="CL_BTN_OFF.png" onClick={() => setDelay(delay + 0.1)}>+0.1</Btn>
                <Btn off="CL_BTN_OFF.png" onClick={() => setDelay(delay - 0.1)}>−0.1</Btn>
              </div>
            </>
          )}
        </div>
        <div className="in-right">
          <div className="in-tg">
            {hasPh && (
              <div className="tg"><Btn off="48V-OFF.png" on="48V-ON.png" active={phantom} onClick={() => togglePhantom(n, name, phantom)} title="Phantom 48V" /><span>PHANTOM<Tent path={P.ch(n, 'phantom')} /></span></div>
            )}
            {hasPhase && (
              <div className="tg"><Btn off="PI-OFF.png" on="PI-ON.png" active={phase} onClick={() => set('phase', !phase)} title="Inverter fase" /><span>FASE<Tent path={P.ch(n, 'phase')} /></span></div>
            )}
            {hasHiz && (
              <div className="tg"><Btn off="HIZ-OFF2.png" on="HIZ-ON2.png" active={hiz} onClick={() => set('hiz', !hiz)} title="Hi-Z" /><span>HI-Z<Tent path={P.ch(n, 'hiz')} /></span></div>
            )}
          </div>
          <NameColor n={n} />
          {hasPan && (
            <div className="in-pan">
              <div className="hp-l">PAN<Tent path={P.ch(n, 'pan')} /><b>{fmtPan(pan)}</b></div>
              <div className="hp-trk"><Pan value={pan} onChange={(v) => set('pan', v)} cap="SLIDER_SILVER_H.png" className="big" /></div>
              <div className="hp-s"><span>L</span><span>C</span><span>R</span></div>
            </div>
          )}
        </div>
        <div className="in-meter">
          <div className="in-mtr"><Meter source={`ch.${n}`} /></div>
          <span>IN</span>
        </div>
      </div>
    </div>
  );
}

// ---------- EQ ----------
const FREQ_LINES = [30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000, 20000];
const FREQ_LABELS: Array<[number, string]> = [[20, '20'], [50, '50'], [100, '100'], [200, '200'], [500, '500'], [1000, '1k'], [2000, '2k'], [5000, '5k'], [10000, '10k'], [22000, '22k']];
const BANDS: Array<[string, number, string]> = [['HPF', 20, '#2c5aa8'], ['1', 125, '#2f9c35'], ['2', 1000, '#b8282e'], ['3', 4000, '#7a2ea0'], ['4', 10000, '#b89a20'], ['LPF', 22000, '#b8661e']];

function EqGraph() {
  const [ref, W, H] = useSize<HTMLDivElement>();
  const fx = (hz: number) => (Math.log10(hz / 20) / Math.log10(22000 / 20)) * W;
  const fy = (db: number) => ((20 - db) / 40) * H;
  return (
    <div className="graph eqg">
      <div className="plot" ref={ref}>
        {W > 0 && (
          <svg width={W} height={H} className="grid">
            {FREQ_LINES.map((f) => <line key={f} x1={fx(f)} x2={fx(f)} y1={0} y2={H} className={[100, 1000, 10000].includes(f) ? 'maj' : ''} />)}
            {[-15, -10, -5, 5, 10, 15].map((d) => <line key={d} y1={fy(d)} y2={fy(d)} x1={0} x2={W} />)}
            <line y1={fy(0)} y2={fy(0)} x1={0} x2={W} className="zero" />
            {BANDS.map(([l, f, c]) => (
              <g key={l} transform={`translate(${fx(f)},${fy(0)})`}>
                <circle r={25} fill={c} opacity={0.45} />
                <circle r={12} fill={c} />
                <text y={5}>{l}</text>
              </g>
            ))}
          </svg>
        )}
        <div className="ylab">{[20, 10, 0, -10, -20].map((d) => <span key={d} style={{ top: fy(d) }}>{d > 0 ? `+${d}` : d}</span>)}</div>
        <div className="xlab">{FREQ_LABELS.map(([f, l]) => <span key={f} style={{ left: fx(f) }}>{l}</span>)}</div>
      </div>
      {WAIT}
    </div>
  );
}

function EqTab() {
  return (
    <div className="ed-pane cols eq">
      <div className="col-l">
        <EqGraph />
        <div className="ed-btns">
          <Btn off="PI-OFF.png" disabled className="w50" />
          <Btn off="EZ-BTN-OFF.png" disabled className="w72" />
          <Btn off="RTA_OFF.png" disabled className="w72" />
          <Btn off="RESET-OFF.png" disabled className="w72" />
          <Btn off="BYPASS-OFF.png" disabled className="w72" />
        </div>
      </div>
      <div className="col-r eqr">
        <div className="presets-row"><button type="button" className="presets" disabled>PRESETS</button></div>
        <div className="vps">
          <VParam title="FREQ" value="--" unit="hz" top="22kHz" bottom="20Hz" pos={0.35} />
          <VParam title="Q" value="--" top="15" bottom="0.05" pos={0.5} />
          <VParam title="GAIN" value="--" unit="dB" top="+20dB" bottom="-20dB" pos={0.5} cap="FADER-RED2.png" />
        </div>
        <div className="ed-btns"><div className="seg"><span className="on">EQ</span></div></div>
      </div>
    </div>
  );
}

// ---------- GATE / COMP ----------
const DY_TICKS = [-90, -80, -70, -60, -50, -40, -30, -20, -10, 0, 6];

function DynGraph({ gate, th }: { gate: boolean; th: number }) {
  const [ref, W, H] = useSize<HTMLDivElement>();
  const dx = (db: number) => ((db + 90) / 96) * W;
  const dy = (db: number) => ((6 - db) / 96) * H;
  const line = gate
    ? `M ${dx(-90)} ${dy(-90)} L ${dx(6)} ${dy(6)}`
    : `M ${dx(-90)} ${dy(-90)} L ${dx(th)} ${dy(th)} L ${dx(6)} ${dy(th + 12)}`;
  const fill = line + ` L ${dx(6)} ${dy(-90)} Z`;
  return (
    <div className="graph dyg">
      <div className="plot" ref={ref}>
        {W > 0 && (
          <svg width={W} height={H} className="grid">
            {DY_TICKS.map((d) => <line key={'v' + d} x1={dx(d)} x2={dx(d)} y1={0} y2={H} />)}
            {DY_TICKS.map((d) => <line key={'h' + d} y1={dy(d)} y2={dy(d)} x1={0} x2={W} />)}
            <path d={fill} className="area" />
            <path d={line} className="curve" />
            <g transform={`translate(${dx(th)},${dy(th)})`} className="thr">
              <circle r={gate ? 30 : 32} />
              <circle r={12} className="in" />
              <text y={5}>T</text>
            </g>
          </svg>
        )}
        <div className="ylab">{DY_TICKS.slice().reverse().map((d) => <span key={d} style={{ top: dy(d) }}>{d > 0 ? `+${d}` : d}</span>)}</div>
        <div className="xlab">{DY_TICKS.map((d) => <span key={d} style={{ left: dx(d) }}>{d > 0 ? `+${d}` : d}</span>)}</div>
      </div>
      {WAIT}
    </div>
  );
}

function DynTab({ n, kind }: { n: number; kind: 'gate' | 'comp' }) {
  const gate = kind === 'gate';
  const th = gate ? -90 : -6;
  const sliders = gate
    ? [['ATTACK', '--', 'ms', 0.05], ['HOLD', '--', 'ms', 0.4], ['RELEASE', '--', 'ms', 0.4], ['DEPTH', '--', 'dB', 0.05]] as const
    : [['RATIO', '--', '', 0.95], ['ATTACK', '--', 'ms', 0.4], ['RELEASE', '--', 'ms', 0.55], ['GAIN', '--', 'dB', 0.38]] as const;
  return (
    <div className={'ed-pane cols dyn ' + kind}>
      <div className="col-l">
        <div className="dy-top">
          <DynGraph gate={gate} th={th} />
          <div className="dy-meters">
            <div className="dy-m"><Meter source={`ch.${n}`} /><Meter source={`ch.${n}`} />{!gate && <div className="mtr dead"><canvas /></div>}</div>
            <div className="dy-ml"><span>IN</span><span>OUT</span>{!gate && <span>COMP</span>}</div>
          </div>
        </div>
        <div className="thresh">
          <div className="th-trk"><Slider orient="h" className="th-sl" cap="SLIDER_SILVER_H.png" pos={(th + 90) / 96} disabled label="Threshold" /></div>
          <div className="th-l">THRESHOLD<b>--<small>dB</small></b></div>
        </div>
      </div>
      <div className="col-r dyr">
        <div className="presets-row"><button type="button" className="presets" disabled>PRESETS</button></div>
        <div className="vps">
          {sliders.map(([t, v, u, p], i) => (
            <VParam key={t} title={t} value={v} unit={u} bottom={t} pos={p}
              cap={!gate && i === 0 ? 'FADER_YELLOW.png' : !gate && i === 3 ? 'FADER-RED2.png' : 'FADER_UI_B.png'} />
          ))}
        </div>
        <div className="ed-btns">
          {!gate && <Btn off="HARD-KNEE-OFF.png" disabled className="w72" />}
          <Btn off="RESET-OFF.png" disabled className="w72" />
          <Btn off="BYPASS-OFF.png" disabled className="w72" />
        </div>
      </div>
    </div>
  );
}

// ---------- SENDS (por canal) ----------
function SendCol({ n, dest }: { n: number; dest: string }) {
  const lv = P.send(n, dest, 'level'), pr = P.send(n, dest, 'pre');
  const level = useParam(lv, -Infinity);
  const pre = useParam(pr, false);
  const hasL = !!useSpec(lv), hasP = !!useSpec(pr);
  const fxd = dest.startsWith('fx');
  if (!hasL) return null;
  return (
    <div className="scol">
      <div className="lcd sm cy">{fmtLcd(level)}</div>
      <div className="scol-b"><Btn className="b-smute" off="MUTE-SC-OFF.png" disabled title="Mute do send (aguardando mapeamento)" /></div>
      <div className="scol-f"><Fader value={level} maxDb={0} onChange={(v) => store.set(lv, v)} cap={fxd ? 'blue' : 'yellow'} label={`Send ${dest}`} /></div>
      <div className="scol-b"><Btn className="b-spre" off="PRE-OFF.png" on="PRE.png" active={pre} disabled={!hasP} onClick={() => store.set(pr, !pre)} title="PRE / POST fader" /></div>
      <div className="scol-l">{dest.replace(/(\D+)(\d+)/, '$1 $2').toUpperCase()}<Tent path={pr} /></div>
    </div>
  );
}

function SendsTab({ n, kind }: { n: number; kind: 'aux' | 'fx' }) {
  const name = useParam(P.ch(n, 'name'), `CH ${n}`);
  const dests = SEND_DESTS.filter((d) => d.startsWith(kind));
  return (
    <div className="ed-pane sendsp">
      <h3 className="ed-title">{kind === 'aux' ? 'AUX' : 'FX'} SENDS: <span>{name}</span></h3>
      <div className="scols">{dests.map((d) => <SendCol key={d} n={n} dest={d} />)}</div>
    </div>
  );
}

function ChannelSelector({ n, color }: { n: number; color: string }) {
  const caps = useCaps();
  const total = caps?.channels ?? 16;
  return (
    <div className="csel" style={{ ['--tab' as string]: color }}>
      {Array.from({ length: total }, (_, i) => i + 1).map((c) => <CselBtn key={c} c={c} on={c === n} />)}
    </div>
  );
}
function CselBtn({ c, on }: { c: number; on: boolean }) {
  const name = useParam(P.ch(c, 'name'), `CH ${c}`);
  return <button type="button" className={on ? 'on' : ''} onClick={() => store.openDetail(c)}>{name}</button>;
}

export function Edit({ n, tab, onTab }: { n: number; tab: EditTab; onTab: (t: EditTab) => void }) {
  const color = TAB_COLORS[tab];
  let body: ReactNode;
  switch (tab) {
    case 'input': body = <InputTab n={n} />; break;
    case 'eq': body = <EqTab />; break;
    case 'gate': body = <DynTab n={n} kind="gate" />; break;
    case 'comp': body = <DynTab n={n} kind="comp" />; break;
    case 'fxs': body = <SendsTab n={n} kind="fx" />; break;
    case 'auxs': body = <SendsTab n={n} kind="aux" />; break;
    default: body = <div className="ed-pane na"><h3 className="ed-title">PATCHING</h3>{WAIT}</div>;
  }
  return (
    <div className="edit" style={{ ['--tab' as string]: color }}>
      <ChannelStrip n={n} />
      <div className="ed-c">
        <div className="etabs" role="tablist">
          {EDIT_TABS.map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={k === tab} className={k === tab ? 'on' : ''} style={{ ['--c' as string]: TAB_COLORS[k] }} onClick={() => onTab(k)}>{l}</button>
          ))}
        </div>
        <div className="ed-body">{body}</div>
        <ChannelSelector n={n} color={color} />
      </div>
      <MainStrip />
    </div>
  );
}
