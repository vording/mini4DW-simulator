export interface RadarSeries {
  label: string;
  values: (number | null)[];
  className: string;
}

const SIZE = 220;
const C = SIZE / 2;
const R = 74;

/** 0〜100 のスコアを並べたレーダーチャート */
export function RadarChart({ axes, series }: { axes: string[]; series: RadarSeries[] }) {
  const n = axes.length;
  const pt = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [C + Math.cos(a) * r, C + Math.sin(a) * r] as const;
  };
  const ring = (k: number) => axes.map((_, i) => pt(i, R * k).join(',')).join(' ');
  return (
    <figure className="chart radar">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label="性能スコアのレーダーチャート">
        <g className="radar-grid">
          {[0.25, 0.5, 0.75, 1].map((k) => (
            <polygon key={k} points={ring(k)} />
          ))}
          {axes.map((_, i) => {
            const [x, y] = pt(i, R);
            return <line key={i} x1={C} y1={C} x2={x} y2={y} />;
          })}
        </g>
        {series.map((s) => (
          <polygon
            key={s.label}
            className={`radar-area ${s.className}`}
            points={s.values.map((v, i) => pt(i, (R * Math.max(0, Math.min(100, v ?? 0))) / 100).join(',')).join(' ')}
          />
        ))}
        {axes.map((a, i) => {
          const [x, y] = pt(i, R + 18);
          return (
            <text key={a} x={x} y={y + 3} textAnchor="middle" className="radar-label">
              {a}
            </text>
          );
        })}
      </svg>
    </figure>
  );
}
