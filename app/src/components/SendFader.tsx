import { useRef } from 'react';
import { dbToPos, posToDb } from '../state/taper.ts';

interface Props {
  value: number; // dB, -Infinity permitido
  onChange: (db: number) => void;
  disabled?: boolean;
  label?: string;
  color?: string;
}

const LONG_MS = 600;

/** Fader horizontal (mesma curva do Fader). 2x toque = 0 dB; segurar parado = -inf; Shift/2 dedos = fino. */
export function SendFader({ value, onChange, disabled, label, color }: Props) {
  const rail = useRef<HTMLDivElement>(null);
  const ptrs = useRef(new Set<number>());
  const drag = useRef<{ id: number; pos: number; x: number; sx: number; sy: number } | null>(null);
  const lastTap = useRef(0);
  const longT = useRef<ReturnType<typeof setTimeout> | null>(null);

  const emit = (pos: number) => {
    let db = posToDb(Math.min(1, Math.max(0, pos)));
    if (Number.isFinite(db)) {
      db = Math.round(db * 10) / 10;
      if (Math.abs(db) < 0.7) db = 0;
    }
    onChange(db);
  };
  const absPos = (x: number) => {
    const r = rail.current!.getBoundingClientRect();
    return (x - r.left) / r.width;
  };
  const cancelLong = () => { if (longT.current) clearTimeout(longT.current); longT.current = null; };

  const down = (e: React.PointerEvent) => {
    if (disabled || e.button > 0) return;
    const now = performance.now();
    ptrs.current.add(e.pointerId);
    if (now - lastTap.current < 320) { lastTap.current = 0; cancelLong(); onChange(0); return; }
    lastTap.current = now;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (drag.current) return; // 2o dedo: só ativa o modo fino
    const pos = absPos(e.clientX);
    drag.current = { id: e.pointerId, pos, x: e.clientX, sx: e.clientX, sy: e.clientY };
    emit(pos);
    longT.current = setTimeout(() => { onChange(-Infinity); }, LONG_MS);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) cancelLong();
    const fine = e.shiftKey || ptrs.current.size > 1;
    if (fine) {
      const w = rail.current!.getBoundingClientRect().width;
      d.pos += ((e.clientX - d.x) / w) * 0.1;
    } else d.pos = absPos(e.clientX);
    d.x = e.clientX;
    d.pos = Math.min(1, Math.max(0, d.pos));
    emit(d.pos);
  };
  const up = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId);
    if (drag.current?.id === e.pointerId) { drag.current = null; cancelLong(); }
  };

  const pos = dbToPos(value);
  return (
    <div
      className={'sfader' + (disabled ? ' disabled' : '')}
      style={color ? ({ ['--sf-color' as string]: color } as React.CSSProperties) : undefined}
      role="slider"
      tabIndex={0}
      aria-label={label ?? 'Send'}
      aria-valuemin={-90}
      aria-valuemax={10}
      aria-valuenow={Number.isFinite(value) ? value : -90}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div className="sfader-rail" ref={rail}>
        <div className="sfader-slot" />
        <div className="sfader-zero" style={{ left: `${dbToPos(0) * 100}%` }} />
        <div className="sfader-fill" style={{ width: `${pos * 100}%` }} />
        <div className="sfader-knob" style={{ left: `${pos * 100}%` }} />
      </div>
    </div>
  );
}
