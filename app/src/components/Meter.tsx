import { useEffect, useRef } from 'react';
import { store } from '../state/store.ts';

const MIN_DB = -80; // escala da UI24: 0 … -80, linear em dB
const SEGS = 37;    // segmentos de 0 a -80 dB (como na UI24, ~2,2 dB cada)
const HOLD_MS = 1200;
const FALL_PER_S = 20;

const UNLIT = '#55595e';
const BLUE = '#4777ad';
function segColor(db: number): string {
  if (db > -4) return '#e5301c';
  if (db > -12) return '#ee6418';
  if (db > -24) return '#f19a17';
  if (db > -36) return '#e9cf18';
  if (db > -50) return '#bfd417';
  return '#3db021';
}

interface Props {
  /** Fonte em store.meters (ex.: "ch.3", "main.l"). */
  source: string;
  /**
   * O meter recebido é pós-fader. Com `fader`, o trecho entre o pós e o pré-fader aparece em azul
   * (como na UI24). Com `send`, a parte colorida passa a ser pré-fader + nível do send (sends on fader).
   */
  fader?: string;
  send?: string;
  className?: string;
}

/** Meter LED segmentado em canvas. Lê store.meters/store.state direto (sem re-render do React). */
export function Meter({ source, fader, send, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const peakRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d', { alpha: false })!;
    let w = 0, h = 0;
    let peak = -Infinity, peakAt = 0, lastDraw = 0, lastKey = '';
    let clipOn = false;
    let shade: CanvasGradient | null = null;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      shade = ctx.createLinearGradient(0, 0, w, 0);
      shade.addColorStop(0, 'rgba(0,0,0,0.45)');
      shade.addColorStop(0.45, 'rgba(255,255,255,0.12)');
      shade.addColorStop(1, 'rgba(0,0,0,0.5)');
      lastKey = '';
      draw();
    };
    const num = (p?: string) => {
      if (!p) return 0;
      const v = store.state[p];
      return typeof v === 'number' ? v : 0;
    };

    function draw() {
      const now = performance.now();
      const raw = store.meters[source] ?? -Infinity;
      let post = raw, pre = raw;
      if (fader) {
        const f = num(fader);
        pre = Number.isFinite(f) && Number.isFinite(raw) ? raw - f : raw;
        if (send) { const s = num(send); post = Number.isFinite(s) ? pre + s : -Infinity; }
      }
      if (post >= peak || now - peakAt > HOLD_MS) {
        if (post >= peak) { peak = post; peakAt = now; }
        else peak = Math.max(post, peak - (FALL_PER_S * (now - lastDraw)) / 1000);
      }
      lastDraw = now;
      const n = SEGS;
      const segOf = (db: number) => (db <= MIN_DB ? 0 : Math.min(n, Math.ceil(((db - MIN_DB) / -MIN_DB) * n)));
      const litPost = segOf(post), litPre = Math.max(litPost, segOf(pre)), pk = segOf(peak);
      const key = `${litPost}|${litPre}|${pk}|${n}`;
      const clip = post > -1;
      if (clip !== clipOn) { clipOn = clip; peakRef.current?.classList.toggle('on', clip); }
      if (key === lastKey) return; // nada mudou visualmente
      lastKey = key;
      ctx.fillStyle = '#0b0c0e';
      ctx.fillRect(0, 0, w, h);
      const pitch = h / n, gap = Math.min(2, pitch * 0.2);
      for (let i = 0; i < n; i++) {
        const db = MIN_DB + ((i + 0.5) / n) * -MIN_DB;
        ctx.fillStyle = i < litPost || i === pk - 1 ? segColor(db) : i < litPre ? BLUE : UNLIT;
        ctx.fillRect(0, h - (i + 1) * pitch + gap, w, pitch - gap);
      }
      ctx.fillStyle = shade!;
      ctx.fillRect(0, 0, w, h);
    }

    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    resize();
    const offM = store.subMeters(draw);
    return () => { offM(); ro.disconnect(); };
  }, [source, fader, send]);

  return (
    <div className={'mtr' + (className ? ' ' + className : '')}>
      <i className="peak" ref={peakRef} />
      <canvas ref={ref} />
    </div>
  );
}

const SCALE = [0, -6, -12, -24, -40, -50, -60, -70, -80];
/** Números da escala (0 … -80) ao lado do meter. */
export function MeterScale({ className }: { className?: string }) {
  return (
    <div className={'mscale' + (className ? ' ' + className : '')} aria-hidden="true">
      {SCALE.map((db) => <span key={db} style={{ top: `${(db / MIN_DB) * 100}%` }}>{db}</span>)}
    </div>
  );
}

/** Meter de redução de ganho (1/5/10/20 dB). Sem dados de GR da mesa ainda: segmentos apagados. */
export function GrMeter({ className }: { className?: string }) {
  return (
    <div className={'gr' + (className ? ' ' + className : '')} aria-hidden="true">
      <i className="gr-led" />
      <div className="gr-bar" />
      <div className="gr-scale">{[1, 5, 10, 20].map((v) => <span key={v}>{v}</span>)}</div>
    </div>
  );
}
