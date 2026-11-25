import { Slider } from './Slider.tsx';

interface Props {
  value: number; // -100..+100
  onChange?: (v: number) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
  /** Sprite da capa: pequeno (strip) ou grande (tela EDIT). */
  cap?: string;
  /** Chamado a cada movimento do usuário (para o LCD mostrar o pan, como na UI24). */
  onTouch?: () => void;
}

/** Formato do LCD da UI24 ao mexer no pan: "L 20", "C", "R 66". */
export function fmtPan(v: number): string {
  const r = Math.round(v);
  return r === 0 ? 'C' : r < 0 ? `L ${-r}` : `R ${r}`;
}

/** Pan horizontal: trilho, preenchimento ciano do centro até a capa, duplo toque na capa = centro. */
export function Pan({ value, onChange, disabled, className, label = 'Pan', cap = 'PAN-SLIDER.png', onTouch }: Props) {
  const toVal = (p: number) => {
    const v = Math.round(p * 200 - 100);
    return Math.abs(v) <= 3 ? 0 : v; // ímã no centro
  };
  const set = onChange && ((v: number) => { onTouch?.(); onChange(v); });
  const onKey = (e: React.KeyboardEvent) => {
    if (!set) return false;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') set(Math.min(100, value + 5));
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') set(Math.max(-100, value - 5));
    else return false;
    return true;
  };
  const pct = (value + 100) / 2;
  return (
    <Slider
      orient="h"
      className={'pan' + (className ? ' ' + className : '')}
      cap={cap}
      pos={(value + 100) / 200}
      onPos={set ? (p) => set(toVal(p)) : undefined}
      onReset={set ? () => set(0) : undefined}
      disabled={disabled}
      label={label}
      ariaMin={-100}
      ariaMax={100}
      ariaNow={value}
      onKey={onKey}
    >
      <div className="pan-track" aria-hidden="true">
        <div className="pan-fill" style={value >= 0 ? { left: '50%', width: `${pct - 50}%` } : { left: `${pct}%`, width: `${50 - pct}%` }} />
      </div>
    </Slider>
  );
}
