import { useRef } from 'react';

interface Props {
  value: number;
  min: number;
  max: number;
  step?: number;
  def?: number;
  unit?: string;
  digits?: number;
  label: string;
  onChange: (v: number) => void;
  disabled?: boolean;
}

const A0 = -135, A1 = 135; // graus
const PX_FULL = 200; // px de arrasto vertical para varrer toda a faixa

/** Knob rotativo: arrasto vertical (Shift ou 2 dedos = 10x mais fino); duplo toque = padrão. */
export function Knob({ value, min, max, step = 1, def = min, unit = '', digits = 0, label, onChange, disabled }: Props) {
  const ptrs = useRef(new Set<number>());
  const drag = useRef<{ id: number; y: number; v: number } | null>(null);
  const lastTap = useRef(0);

  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const down = (e: React.PointerEvent) => {
    if (disabled || e.button > 0) return;
    const now = performance.now();
    if (now - lastTap.current < 320) { lastTap.current = 0; onChange(def); return; }
    lastTap.current = now;
    e.currentTarget.setPointerCapture(e.pointerId);
    ptrs.current.add(e.pointerId);
    if (!drag.current) drag.current = { id: e.pointerId, y: e.clientY, v: value };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const fine = e.shiftKey || ptrs.current.size > 1;
    const dy = d.y - e.clientY;
    d.y = e.clientY;
    d.v = Math.min(max, Math.max(min, d.v + (dy / PX_FULL) * (max - min) * (fine ? 0.1 : 1)));
    onChange(clamp(d.v));
  };
  const up = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId);
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const k = (e.shiftKey ? 1 : 10) * step;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') onChange(clamp(value + k));
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') onChange(clamp(value - k));
    else return;
    e.preventDefault();
  };

  const f = (value - min) / (max - min);
  const ang = A0 + f * (A1 - A0);
  const pt = (a: number, r: number): [number, number] => {
    const rad = ((a - 90) * Math.PI) / 180;
    return [50 + r * Math.cos(rad), 50 + r * Math.sin(rad)];
  };
  const arc = (a: number, b: number) => {
    const [x0, y0] = pt(a, 40);
    const [x1, y1] = pt(b, 40);
    return `M ${x0} ${y0} A 40 40 0 ${b - a > 180 ? 1 : 0} 1 ${x1} ${y1}`;
  };
  const [px, py] = pt(ang, 24);

  return (
    <div className={'knob' + (disabled ? ' disabled' : '')}>
      <div
        className="knob-dial"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={onKey}
      >
        <svg viewBox="0 0 100 100">
          <path d={arc(A0, A1)} className="knob-track" />
          {f > 0.002 && <path d={arc(A0, ang)} className="knob-arc" />}
          <circle cx="50" cy="50" r="28" className="knob-body" />
          <line x1="50" y1="50" x2={px} y2={py} className="knob-ptr" />
        </svg>
      </div>
      <div className="knob-val">{value.toFixed(digits)}<small> {unit}</small></div>
    </div>
  );
}
