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
  /** Topo do curso em dB (padrão +10; sends da Axios vão só até 0). */
  maxDb?: number;
  /** Canal linkado: seta laranja ao lado da capa (l = canal da esquerda do par: seta à direita; r = canal da direita: seta à esquerda). */
  link?: 'l' | 'r';
}

/** Fader vertical estilo UI24: capa em sprite, curva da UI24, duplo toque = 0 dB. */
export function Fader({ value, onChange, disabled, label, cap = 'silver', className, ticks = true, maxDb = 10, link }: Props) {
  const top = dbToPos(maxDb);
  const emit = (pos: number) => {
    let db = Math.min(maxDb, posToDb(pos * top));
    if (Number.isFinite(db)) {
      db = Math.round(db * 10) / 10;
      if (Math.abs(db) < 0.7) db = 0; // ímã em 0 dB
    }
    onChange(db);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 1;
    const cur = Number.isFinite(value) ? value : -90;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') onChange(Math.min(maxDb, cur + step));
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
      pos={Math.min(1, dbToPos(value) / top)}
      onPos={emit}
      onReset={() => onChange(0)}
      disabled={disabled}
      label={label ?? 'Fader'}
      ariaMin={-90}
      ariaMax={maxDb}
      ariaNow={Number.isFinite(value) ? value : -90}
      onKey={onKey}
    >
      {link && <div className="fd-lk" aria-hidden="true"><i className={link} style={{ bottom: `${Math.min(1, dbToPos(value) / top) * 100}%` }} /></div>}
      {ticks && (
        <div className="fd-ticks" aria-hidden="true">
          {TICKS.filter((db) => db <= maxDb).map((db) => <i key={db} className={db === 0 ? 'z' : undefined} style={{ bottom: `${(dbToPos(db) / top) * 100}%` }} />)}
        </div>
      )}
    </Slider>
  );
}
