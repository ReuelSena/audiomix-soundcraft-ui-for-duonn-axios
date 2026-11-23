import type { ReactNode } from 'react';

interface Props {
  variant: 'mute' | 'solo' | 'phantom' | 'plain';
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  title?: string;
  disabled?: boolean;
  className?: string;
}

export function ToggleButton({ variant, on, onClick, children, title, disabled, className }: Props) {
  return (
    <button
      type="button"
      className={`tbtn ${variant}${on ? ' on' : ''}${className ? ' ' + className : ''}`}
      aria-pressed={on}
      title={title}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
