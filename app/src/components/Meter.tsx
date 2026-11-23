import { useEffect, useRef } from 'react';
import { store } from '../state/store.ts';

const MIN_DB = -60;
const MAX_DB = 6;
const HOLD_MS = 1200;
const FALL_PER_S = 20; // dB/s após o hold

/** Meter em canvas. Lê store.meters diretamente (sem re-render do React). */
export function Meter({ source }: { source: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let w = 0, h = 0;
    let peak = -Infinity, peakAt = 0, lastDraw = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };
    const css = getComputedStyle(document.documentElement);
    const col = (n: string) => css.getPropertyValue(n).trim() || '#888';
    const frac = (db: number) => Math.min(1, Math.max(0, (db - MIN_DB) / (MAX_DB - MIN_DB)));

    function draw() {
      const now = performance.now();
      const lv = store.meters[source] ?? -Infinity;
      if (lv >= peak || now - peakAt > HOLD_MS) {
        if (lv >= peak) { peak = lv; peakAt = now; }
        else peak = Math.max(lv, peak - (FALL_PER_S * (now - lastDraw)) / 1000);
      }
      lastDraw = now;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = col('--meter-bg');
      ctx.fillRect(0, 0, w, h);
      const fh = frac(lv) * h;
      if (fh > 0) {
        const g = ctx.createLinearGradient(0, h, 0, 0);
        g.addColorStop(0, col('--meter-green'));
        g.addColorStop(frac(-18), col('--meter-green'));
        g.addColorStop(frac(-6), col('--meter-yellow'));
        g.addColorStop(frac(-1), col('--meter-red'));
        g.addColorStop(1, col('--meter-red'));
        ctx.fillStyle = g;
        ctx.fillRect(0, h - fh, w, fh);
      }
      // segmentos (efeito LED)
      ctx.fillStyle = col('--meter-bg');
      for (let y = h; y > 0; y -= 4) ctx.fillRect(0, y, w, 1);
      if (peak > MIN_DB) {
        const py = h - frac(peak) * h;
        ctx.fillStyle = peak > -3 ? col('--meter-red') : '#e6edf5';
        ctx.fillRect(0, Math.max(0, py - 1), w, 2);
      }
    }

    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    resize();
    const off = store.subMeters(draw);
    return () => { off(); ro.disconnect(); };
  }, [source]);

  return <canvas ref={ref} className="meter" />;
}
