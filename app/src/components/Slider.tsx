import { useRef, type ReactNode } from 'react';
import { bg } from '../skin.ts';

interface Props {
  /** Posição 0..1 (0 = baixo/esquerda). */
  pos: number;
  onPos?: (pos: number) => void;
  /** Duplo toque na capa. */
  onReset?: () => void;
  orient: 'v' | 'h';
  /** Sprite da capa (nome com extensão). */
  cap: string;
  className?: string;
  disabled?: boolean;
  label: string;
  ariaMin?: number;
  ariaMax?: number;
  ariaNow?: number;
  onKey?: (e: React.KeyboardEvent) => boolean;
  children?: ReactNode;
}

const DOUBLE_TAP_MS = 320;

/**
 * Trilho com capa em sprite. Só a capa "pega" o dedo (touch-action:none nela); o resto do trilho
 * deixa a rolagem horizontal das fileiras funcionar. Arrasto mantém o deslocamento do toque na capa.
 * Duplo toque na capa = onReset.
 */
export function Slider({ pos, onPos, onReset, orient, cap, className, disabled, label, ariaMin, ariaMax, ariaNow, onKey, children }: Props) {
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; offset: number } | null>(null);
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const v = orient === 'v';
  const off = disabled || !onPos;

  const posAt = (e: React.PointerEvent, offset: number) => {
    const r = rail.current!.getBoundingClientRect();
    const p = v ? 1 - (e.clientY - offset - r.top) / r.height : (e.clientX - offset - r.left) / r.width;
    return Math.min(1, Math.max(0, p));
  };

  const down = (e: React.PointerEvent) => {
    if (off || e.button > 0) return;
    e.stopPropagation();
    const now = performance.now();
    const lt = lastTap.current;
    if (now - lt.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30) {
      lastTap.current = { t: 0, x: 0, y: 0 };
      onReset?.();
      return;
    }
    lastTap.current = { t: now, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = rail.current!.getBoundingClientRect();
    const offset = v ? e.clientY - (r.top + (1 - pos) * r.height) : e.clientX - (r.left + pos * r.width);
    drag.current = { id: e.pointerId, offset };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d && d.id === e.pointerId) onPos!(posAt(e, d.offset));
  };
  const up = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  const capStyle: React.CSSProperties = v
    ? { bottom: `${pos * 100}%`, backgroundImage: bg(cap) }
    : { left: `${pos * 100}%`, backgroundImage: bg(cap) };

  return (
    <div
      className={`sl ${orient}${className ? ' ' + className : ''}${disabled ? ' disabled' : ''}`}
      role="slider"
      tabIndex={off ? -1 : 0}
      aria-label={label}
      aria-disabled={off || undefined}
      aria-valuemin={ariaMin}
      aria-valuemax={ariaMax}
      aria-valuenow={ariaNow}
      onKeyDown={(e) => { if (!off && onKey?.(e)) e.preventDefault(); }}
    >
      {children}
      <div className="sl-rail" ref={rail}>
        <div
          className="sl-cap"
          style={capStyle}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
      </div>
    </div>
  );
}
