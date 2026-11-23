import type { ReactNode } from 'react';
import { P, SEND_DESTS } from '@axm/shared';
import { Fader } from '../components/Fader.tsx';
import { Knob } from '../components/Knob.tsx';
import { Meter } from '../components/Meter.tsx';
import { Pan } from '../components/Pan.tsx';
import { SendFader } from '../components/SendFader.tsx';
import { Tent } from '../components/Tent.tsx';
import { ToggleButton } from '../components/ToggleButton.tsx';
import { togglePhantom } from '../state/actions.ts';
import { store, useCaps, useParam, useSpec } from '../state/store.ts';
import { fmtDb } from '../state/taper.ts';

function Card({ title, children, tent, className }: { title: string; children: ReactNode; tent?: string; className?: string }) {
  return (
    <section className={'card' + (className ? ' ' + className : '')}>
      <h3>{title}{tent && <Tent path={tent} />}</h3>
      {children}
    </section>
  );
}

function SendRow({ n, dest }: { n: number; dest: string }) {
  const lvPath = P.send(n, dest, 'level');
  const prePath = P.send(n, dest, 'pre');
  const level = useParam(lvPath, -Infinity);
  const pre = useParam(prePath, false);
  const hasLevel = useSpec(lvPath);
  const hasPre = useSpec(prePath);
  if (!hasLevel) return null;
  const fx = dest.startsWith('fx');
  return (
    <div className={'send-row' + (fx ? ' fx' : '')}>
      <span className="send-name">{dest.toUpperCase()}<Tent path={lvPath} /></span>
      <SendFader value={level} onChange={(v) => store.set(lvPath, v)} label={`Send ${dest}`} />
      <span className="send-val">{fmtDb(level)}</span>
      {hasPre && (
        <ToggleButton variant="plain" className="send-pre" on={pre} onClick={() => store.set(prePath, !pre)} title="PRE / POST fader">
          {pre ? 'PRE' : 'POS'}<Tent path={prePath} />
        </ToggleButton>
      )}
    </div>
  );
}

function Wait({ title, kind }: { title: string; kind: 'eq' | 'gate' | 'comp' }) {
  return (
    <Card title={title} className="wait">
      <svg className="mini-graph" viewBox="0 0 200 80" preserveAspectRatio="none">
        <g className="grid">
          {[20, 40, 60].map((y) => <line key={y} x1="0" x2="200" y1={y} y2={y} />)}
          {[50, 100, 150].map((x) => <line key={x} y1="0" y2="80" x1={x} x2={x} />)}
        </g>
        {kind === 'eq' && <path d="M0 40 H200" />}
        {kind === 'gate' && <path d="M0 70 L90 70 L100 20 L200 20" />}
        {kind === 'comp' && <path d="M0 70 L100 40 L200 28" />}
      </svg>
      <div className="wait-label">aguardando mapeamento</div>
    </Card>
  );
}

export function Channel({ n }: { n: number }) {
  const caps = useCaps();
  const total = caps?.channels ?? 16;
  const name = useParam(P.ch(n, 'name'), `CH ${n}`);
  const color = useParam(P.ch(n, 'color'), '#64748b');
  const fader = useParam(P.ch(n, 'fader'), 0);
  const mute = useParam(P.ch(n, 'mute'), false);
  const solo = useParam(P.ch(n, 'solo'), false);
  const pan = useParam(P.ch(n, 'pan'), 0);
  const gain = useParam(P.ch(n, 'gain'), 0);
  const phantom = useParam(P.ch(n, 'phantom'), false);
  const hiz = useParam(P.ch(n, 'hiz'), false);
  const phase = useParam(P.ch(n, 'phase'), false);
  const delay = useParam(P.ch(n, 'delay'), 0);
  const has = (p: string) => !!useSpec(P.ch(n, p));
  const hasSolo = has('solo'), hasGain = has('gain'), hasPhantom = has('phantom'), hasHiz = has('hiz'), hasPhase = has('phase'), hasDelay = has('delay'), hasPan = has('pan');
  const gainSpec = useSpec(P.ch(n, 'gain'));
  const delaySpec = useSpec(P.ch(n, 'delay'));
  const go = (d: number) => store.openDetail(((n - 1 + d + total) % total) + 1);
  const set = (p: string, v: number | boolean) => store.set(P.ch(n, p), v);
  const setDelay = (v: number) => set('delay', Math.round(Math.min(delaySpec?.max ?? 40, Math.max(delaySpec?.min ?? 0, v)) * 10) / 10);

  return (
    <div className="chan" style={{ ['--ch-color' as string]: color }}>
      <header className="chan-head">
        <button type="button" className="nav-btn" onClick={() => store.openDetail(null)} aria-label="Fechar detalhe">✕</button>
        <button type="button" className="nav-btn" onClick={() => go(-1)} aria-label="Canal anterior"><Chevron dir="left" /></button>
        <div className="chan-title"><small>CH {n}</small><b>{name}</b></div>
        <button type="button" className="nav-btn" onClick={() => go(1)} aria-label="Próximo canal"><Chevron dir="right" /></button>
      </header>

      <div className="chan-body">
        <section className="card chan-fader">
          <div className="strip-ms">
            <ToggleButton variant="mute" on={mute} onClick={() => set('mute', !mute)}>MUTE</ToggleButton>
            {hasSolo && <ToggleButton variant="solo" on={solo} onClick={() => set('solo', !solo)}>SOLO</ToggleButton>}
          </div>
          <div className={'strip-body' + (mute ? ' muted' : '')}>
            <Meter source={`ch.${n}`} />
            <Fader value={fader} onChange={(v) => set('fader', v)} label={`Fader ${name}`} />
          </div>
          <div className="db-read big">{fmtDb(fader)}<small> dB</small></div>
        </section>

        <div className="chan-mid">
          <Card title="INPUT">
            <div className="input-grid">
              {hasGain && gainSpec && (
                <div className="ctl">
                  <label>GAIN<Tent path={P.ch(n, 'gain')} /></label>
                  <Knob label="Gain" value={gain} min={gainSpec.min ?? 0} max={gainSpec.max ?? 63} step={0.5} digits={1} unit="dB" def={0} onChange={(v) => set('gain', v)} />
                </div>
              )}
              {hasDelay && delaySpec && (
                <div className="ctl">
                  <label>DELAY<Tent path={P.ch(n, 'delay')} /></label>
                  <Knob label="Delay" value={delay} min={delaySpec.min ?? 0} max={delaySpec.max ?? 40} step={0.1} digits={1} unit="ms" def={0} onChange={setDelay} />
                  <div className="fine">
                    <button type="button" onClick={() => setDelay(delay - 0.1)}>−0.1</button>
                    <button type="button" onClick={() => setDelay(delay + 0.1)}>+0.1</button>
                  </div>
                </div>
              )}
              <div className="ctl toggles">
                {hasPhantom && <ToggleButton variant="phantom" on={phantom} onClick={() => togglePhantom(n, name, phantom)}>48V<Tent path={P.ch(n, 'phantom')} /></ToggleButton>}
                {hasHiz && <ToggleButton variant="plain" className="accent" on={hiz} onClick={() => set('hiz', !hiz)}>HI-Z<Tent path={P.ch(n, 'hiz')} /></ToggleButton>}
                {hasPhase && <ToggleButton variant="plain" className="accent" on={phase} onClick={() => set('phase', !phase)}>Ø<Tent path={P.ch(n, 'phase')} /></ToggleButton>}
              </div>
            </div>
            {hasPan && <div className="pan-wrap"><label>PAN</label><Pan value={pan} onChange={(v) => set('pan', v)} /></div>}
          </Card>
          <div className="dyn-row">
            <Wait title="EQ" kind="eq" />
            <Wait title="GATE" kind="gate" />
            <Wait title="COMP" kind="comp" />
          </div>
          <div className="dyn-row">
            <Card title="DCA" className="wait"><div className="wait-label">aguardando mapeamento</div></Card>
            <Card title="MUTE GROUP" className="wait"><div className="wait-label">aguardando mapeamento</div></Card>
          </div>
        </div>

        <Card title="SENDS" className="chan-sends">
          {SEND_DESTS.map((d) => <SendRow key={d} n={n} dest={d} />)}
        </Card>
      </div>
    </div>
  );
}

// Seta em SVG (os glifos ◄ ► renderizam de forma inconsistente entre fontes/aparelhos)
function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d={dir === 'left' ? 'M15 5 8 12l7 7' : 'M9 5l7 7-7 7'} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
