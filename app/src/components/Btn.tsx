import type { ReactNode } from 'react';
import { bg } from '../skin.ts';

interface Props {
  /** Sprite desligado / ligado (com extensão). */
  off: string;
  on?: string;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  title?: string;
  disabled?: boolean;
  /** Texto sobreposto (para sprites "em branco"). */
  children?: ReactNode;
  pressed?: boolean;
  style?: React.CSSProperties;
}

/** Botão desenhado com o sprite da UI24 (estado OFF/ON). */
export function Btn({ off, on, active, onClick, className, title, disabled, children, pressed, style }: Props) {
  return (
    <button
      type="button"
      className={'sb' + (className ? ' ' + className : '') + (active ? ' on' : '')}
      style={{ ...style, backgroundImage: bg(active && on ? on : off) }}
      aria-pressed={pressed ?? (on ? !!active : undefined)}
      title={title}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
