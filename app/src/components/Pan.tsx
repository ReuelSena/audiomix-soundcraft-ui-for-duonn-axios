import { useRef } from 'react';

interface Props {
  value: number; // -100..+100
  onChange: (v: number) => void;
  disabled?: boolean;
}

export function fmtPan(v: number): string {
  const r = Math.round(v);
  return r === 0 ? 'C' : r < 0 ? `L${-r}` : `R${r}`;
}

/** Pan horizontal, arrasto com pointer capture, duplo toque = centro. */
export function Pan({ value, onChange, disabled }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const lastTap = useRef({ t: 0, x: 0, y: 0 });

  const fromX = (x: number) => {
    const r = track.current!.getBoundingClientRect();
    let v = Math.round(((x - r.left) / r.width) * 200 - 100);
    v = Math.max(-100, Math.min(100, v));
    return Math.abs(v) <= 4 ? 0 : v; // ímã no centro
  };
  const down = (e: React.PointerEvent) => {
    if (disabled || e.button > 0) return;
    const now = performance.now();
    const lt = lastTap.current;
    if (now - lt.t < 320 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30) {
      lastTap.current = { t: 0, x: 0, y: 0 };
      onChange(0);
      return;
    }
    lastTap.current = { t: now, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = e.pointerId;
    onChange(fromX(e.clientX));
  };
  const move = (e: React.PointerEvent) => { if (drag.current === e.pointerId) onChange(fromX(e.clientX)); };
  const up = (e: React.PointerEvent) => { if (drag.current === e.pointerId) drag.current = null; };

  const pct = (value + 100) / 2;
  return (
    <div
      className={'pan' + (disabled ? ' disabled' : '')}
      role="slider"
      aria-label="Pan"
      aria-valuemin={-100}
      aria-valuemax={100}
      aria-valuenow={value}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div className="pan-track" ref={track}>
        <div className="pan-center" />
        <div className="pan-fill" style={value >= 0 ? { left: '50%', width: `${pct - 50}%` } : { left: `${pct}%`, width: `${50 - pct}%` }} />
        <div className="pan-knob" style={{ left: `${pct}%` }} />
      </div>
      <div className="pan-label">{fmtPan(value)}</div>
    </div>
  );
}
