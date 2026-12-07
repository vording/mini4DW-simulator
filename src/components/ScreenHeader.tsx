import type { ReactNode } from 'react';

interface Props {
  title: string;
  onBack?: () => void;
  right?: ReactNode;
}

export function ScreenHeader({ title, onBack, right }: Props) {
  return (
    <header className="screen-header">
      {onBack && (
        <button type="button" className="icon-btn back-btn" onClick={onBack} aria-label="戻る">
          ‹
        </button>
      )}
      <h1>{title}</h1>
      <div className="screen-header-right">{right}</div>
    </header>
  );
}
