export interface DonutItem {
  label: string;
  value: number;
}

const COLORS = ['#22d3ee', '#3b82f6', '#a855f7', '#ec4899', '#facc15', '#34d399', '#f97316', '#60a5fa', '#e879f9', '#94a3b8', '#2dd4bf', '#fb7185'];

/** 重量内訳などのドーナツグラフ */
export function DonutChart({ items, unit, center }: { items: DonutItem[]; unit: string; center: string }) {
  const total = items.reduce((a, b) => a + b.value, 0);
  const r = 40;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  return (
    <figure className="donut">
      <svg viewBox="0 0 120 120" role="img" aria-label={`内訳：${items.map((i) => `${i.label} ${i.value}${unit}`).join('、')}`}>
        <circle cx={60} cy={60} r={r} className="donut-track" />
        {total > 0 &&
          items.map((it, i) => {
            const len = (it.value / total) * circ;
            const el = (
              <circle
                key={it.label}
                cx={60}
                cy={60}
                r={r}
                className="donut-seg"
                stroke={COLORS[i % COLORS.length]}
                strokeDasharray={`${Math.max(0, len - 1)} ${circ}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 60 60)"
              />
            );
            offset += len;
            return el;
          })}
        <text x={60} y={58} textAnchor="middle" className="donut-center">
          {center}
        </text>
        <text x={60} y={74} textAnchor="middle" className="donut-sub">
          合計
        </text>
      </svg>
      <figcaption>
        <ul className="donut-legend">
          {items.map((it, i) => (
            <li key={it.label}>
              <span className="legend-dot" style={{ background: COLORS[i % COLORS.length] }} aria-hidden />
              <span className="legend-name" title={it.label}>
                {it.label}
              </span>
              <span className="legend-val">
                {Math.round(it.value * 10) / 10}
                {unit}
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
