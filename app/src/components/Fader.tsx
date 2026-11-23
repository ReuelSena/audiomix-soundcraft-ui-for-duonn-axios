import { useRef } from 'react';
import { TICKS, dbToPos, posToDb } from '../state/taper.ts';

interface Props {
  value: number; // dB (-Infinity permitido)
  onChange: (db: number) => void;
  disabled?: boolean;
  label?: string;
}

const DOUBLE_TAP_MS = 320;
const KNOB_HIT = 24; // px: pegar o knob mantém o deslocamento; fora dele o fader "salta" ao dedo

/** Fader vertical com curva perceptual, pointer capture e duplo toque = 0 dB. */
export function Fader({ value, onChange, disabled, label }: Props) {
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; offset: number } | null>(null);
  const lastTap = useRef({ t: 0, x: 0, y: 0 });

  const posFromY = (clientY: number, offset: number) => {
    const r = rail.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, 1 - (clientY - offset - r.top) / r.height));
  };
  const emit = (pos: number) => {
    let db = posToDb(pos);
    if (Number.isFinite(db)) {
      db = Math.round(db * 10) / 10;
      if (Math.abs(db) < 0.7) db = 0; // ímã em 0 dB
    }
    onChange(db);
  };

  const onDown = (e: React.PointerEvent) => {
    if (disabled || e.button > 0) return;
    const now = performance.now();
    const lt = lastTap.current;
    if (now - lt.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30) {
      lastTap.current = { t: 0, x: 0, y: 0 };
      onChange(0);
      return;
    }
    lastTap.current = { t: now, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = rail.current!.getBoundingClientRect();
    const knobY = r.top + (1 - dbToPos(value)) * r.height;
    const dy = e.clientY - knobY;
    const offset = Math.abs(dy) <= KNOB_HIT ? dy : 0;
    drag.current = { id: e.pointerId, offset };
    emit(posFromY(e.clientY, offset));
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d && d.id === e.pointerId) emit(posFromY(e.clientY, d.offset));
  };
  const onUp = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const step = e.shiftKey ? 5 : 1;
    const cur = Number.isFinite(value) ? value : -90;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') onChange(Math.min(10, cur + step));
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') onChange(cur - step < -89 ? -Infinity : cur - step);
    else if (e.key === '0') onChange(0);
    else return;
    e.preventDefault();
  };

  const pos = dbToPos(value);
  return (
    <div
      className={'fader' + (disabled ? ' disabled' : '')}
      role="slider"
      tabIndex={0}
      aria-label={label ?? 'Fader'}
      aria-valuemin={-90}
      aria-valuemax={10}
      aria-valuenow={Number.isFinite(value) ? value : -90}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={onKey}
    >
      <div className="fader-rail" ref={rail}>
        <div className="fader-slot" />
        {TICKS.map((db) => (
          <div key={db} className={'fader-tick' + (db === 0 ? ' zero' : '')} style={{ bottom: `${dbToPos(db) * 100}%` }}>
            <span>{db === -Infinity ? '-∞' : db > 0 ? `+${db}` : db}</span>
          </div>
        ))}
        <div className="fader-fill" style={{ height: `${pos * 100}%` }} />
        <div className="fader-knob" style={{ bottom: `${pos * 100}%` }} />
      </div>
    </div>
  );
}
