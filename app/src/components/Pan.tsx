import { Slider } from './Slider.tsx';

interface Props {
  value: number; // -100..+100
  onChange?: (v: number) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
  /** Sprite da capa: pequeno (strip) ou grande (tela EDIT). */
  cap?: string;
}

export function fmtPan(v: number): string {
  const r = Math.round(v);
  return r === 0 ? 'C' : r < 0 ? `L${-r}` : `R${r}`;
}

/** Pan horizontal sobre o trilho do sprite; duplo toque na capa = centro. */
export function Pan({ value, onChange, disabled, className, label = 'Pan', cap = 'PAN-SLIDER.png' }: Props) {
  const toVal = (p: number) => {
    const v = Math.round(p * 200 - 100);
    return Math.abs(v) <= 3 ? 0 : v; // ímã no centro
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (!onChange) return false;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onChange(Math.min(100, value + 5));
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onChange(Math.max(-100, value - 5));
    else return false;
    return true;
  };
  return (
    <Slider
      orient="h"
      className={'pan' + (className ? ' ' + className : '')}
      cap={cap}
      pos={(value + 100) / 200}
      onPos={onChange ? (p) => onChange(toVal(p)) : undefined}
      onReset={onChange ? () => onChange(0) : undefined}
      disabled={disabled}
      label={label}
      ariaMin={-100}
      ariaMax={100}
      ariaNow={value}
      onKey={onKey}
    />
  );
}
