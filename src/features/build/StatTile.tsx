import { useAnimatedNumber } from '../../components/useAnimatedNumber';

interface Props {
  label: string;
  value: number | null;
  unit: string;
  digits?: number;
  /** 比較ベースの値（null なら差を出さない） */
  base?: number | null;
  /** 大きいほど良いなら 'up'、小さいほど良いなら 'down'、どちらでもないなら 'none' */
  better?: 'up' | 'down' | 'none';
  note?: string;
  accent?: boolean;
}

export function StatTile({ label, value, unit, digits = 1, base, better = 'none', note, accent }: Props) {
  const animated = useAnimatedNumber(value);
  const fmt = (n: number) => n.toLocaleString('ja-JP', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const diff = value !== null && base !== null && base !== undefined ? value - base : null;
  const eps = Math.pow(10, -digits) / 2;
  let cls = '';
  if (diff !== null && Math.abs(diff) >= eps && better !== 'none') {
    const good = better === 'up' ? diff > 0 : diff < 0;
    cls = good ? 'diff--good' : 'diff--bad';
  }
  return (
    <div className={`stat${accent ? ' stat--accent' : ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {animated === null ? '—' : fmt(animated)}
        <span className="stat-unit">{unit}</span>
      </div>
      {diff !== null && (
        <div className={`stat-diff ${cls}`}>
          {Math.abs(diff) < eps ? '±0' : `${diff > 0 ? '▲ +' : '▼ '}${fmt(diff)}`}
          <span className="muted"> （ベース {fmt(base!)}）</span>
        </div>
      )}
      {note && <div className="stat-note">{note}</div>}
    </div>
  );
}
