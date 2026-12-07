import type { AccelResult } from '../../logic/accel';

interface Series {
  label: string;
  result: AccelResult | null;
  className: string;
}

const W = 340;
const H = 200;
const PAD = { l: 36, r: 12, t: 12, b: 30 };

function niceMax(v: number, step: number) {
  return Math.max(step, Math.ceil(v / step) * step);
}

/** 速度(km/h)−時間(s) のグラフ */
export function AccelChart({ series, distanceM }: { series: Series[]; distanceM: number }) {
  const valid = series.filter((s) => s.result && !s.result.cannotStart);
  if (valid.length === 0) return <p className="note">加速を計算できる構成がありません。</p>;
  const tMax = niceMax(Math.max(...valid.map((s) => s.result!.samples.at(-1)!.t)), 1);
  const vMax = niceMax(Math.max(...valid.map((s) => s.result!.terminalSpeed * 3.6)), 5);
  const x = (t: number) => PAD.l + (t / tMax) * (W - PAD.l - PAD.r);
  const y = (kmh: number) => H - PAD.b - (kmh / vMax) * (H - PAD.t - PAD.b);
  const xTicks = Array.from({ length: tMax + 1 }, (_, i) => i).filter((t) => tMax <= 8 || t % 2 === 0);
  const vStep = vMax > 30 ? 10 : 5;
  const yTicks = Array.from({ length: vMax / vStep + 1 }, (_, i) => i * vStep);

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${distanceM}m直線の速度の変化`}>
        <g className="chart-grid">
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
              <text x={PAD.l - 4} y={y(v) + 3} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} x={x(t)} y={H - PAD.b + 14} textAnchor="middle">
              {t}
            </text>
          ))}
          <text x={W - PAD.r} y={H - 4} textAnchor="end">
            時間 (秒)
          </text>
          <text x={4} y={PAD.t - 2}>
            km/h
          </text>
        </g>
        {valid.map((s) => {
          const r = s.result!;
          const d = r.samples.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.v * 3.6).toFixed(1)}`).join(' ');
          const end = r.samples.at(-1)!;
          return (
            <g key={s.label} className={s.className}>
              <path key={d} d={d} className="chart-line" />
              {r.timeToDistance !== null && (
                <>
                  <circle cx={x(end.t)} cy={y(end.v * 3.6)} r={3.5} className="chart-dot" />
                  <text x={x(end.t) - 4} y={y(end.v * 3.6) + 14} textAnchor="end" className="chart-label">
                    {end.t.toFixed(2)}s
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="chart-legend">
        {valid.map((s) => (
          <span key={s.label} className={`legend ${s.className}`}>
            <span className="legend-swatch" aria-hidden />
            {s.label}
          </span>
        ))}
        <span className="muted">●＝{distanceM}m 到達</span>
      </figcaption>
    </figure>
  );
}
