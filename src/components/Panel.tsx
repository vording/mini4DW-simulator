import type { ReactNode } from 'react';

/** 角に光るフレームのついたパネル */
export function Panel({
  title,
  right,
  children,
  className = '',
}: {
  title?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`} aria-label={title}>
      <span className="panel-corner tl" aria-hidden />
      <span className="panel-corner tr" aria-hidden />
      <span className="panel-corner bl" aria-hidden />
      <span className="panel-corner br" aria-hidden />
      {(title || right) && (
        <div className="panel-head">
          {title && <h2 className="panel-title">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}
