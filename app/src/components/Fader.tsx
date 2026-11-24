import { TICKS, dbToPos, posToDb } from '../state/taper.ts';
import { Slider } from './Slider.tsx';

export type CapKind = 'silver' | 'red' | 'yellow' | 'blue';
const CAPS: Record<CapKind, string> = {
  silver: 'FADER_UI_B.png',
  red: 'FADER-RED2.png',
  yellow: 'FADER_YELLOW.png',
  blue: 'FADER_BLUE.png',
};

interface Props {
  value: number; // dB (-Infinity permitido)
  onChange: (db: number) => void;
  disabled?: boolean;
  label?: string;
  cap?: CapKind;
  className?: string;
  ticks?: boolean;
}

/** Fader vertical estilo UI24: capa em sprite, curva da UI24, duplo toque = 0 dB. */
export function Fader({ value, onChange, disabled, label, cap = 'silver', className, ticks = true }: Props) {
  const emit = (pos: number) => {
    let db = posToDb(pos);
    if (Number.isFinite(db)) {
      db = Math.round(db * 10) / 10;
      if (Math.abs(db) < 0.7) db = 0; // ímã em 0 dB
    }
    onChange(db);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 1;
    const cur = Number.isFinite(value) ? value : -90;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') onChange(Math.min(10, cur + step));
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') onChange(cur - step < -89 ? -Infinity : cur - step);
    else if (e.key === '0') onChange(0);
    else return false;
    return true;
  };
  return (
    <Slider
      orient="v"
      className={'fader' + (className ? ' ' + className : '')}
      cap={CAPS[cap]}
      pos={dbToPos(value)}
      onPos={emit}
      onReset={() => onChange(0)}
      disabled={disabled}
      label={label ?? 'Fader'}
      ariaMin={-90}
      ariaMax={10}
      ariaNow={Number.isFinite(value) ? value : -90}
      onKey={onKey}
    >
      {ticks && (
        <div className="fd-ticks" aria-hidden="true">
          {TICKS.map((db) => <i key={db} className={db === 0 ? 'z' : undefined} style={{ bottom: `${dbToPos(db) * 100}%` }} />)}
        </div>
      )}
    </Slider>
  );
}
