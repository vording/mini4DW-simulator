import { ScreenHeader } from '../../components/ScreenHeader';
import { NumberField } from '../../components/NumberField';
import { useAppData } from '../../storage/AppDataContext';
import { emptyCondition } from '../../storage/defaults';
import { calcSpeed, diffPercent } from '../../logic/speed';
import { parseNumberInput } from '../../logic/validation';
import type { MotorPreset, SpeedCondition, SpeedResult } from '../../types';

const LABELS = ['A', 'B', 'C'];
const MAX_CONDITIONS = 3;
const TIRE_CHIPS = [24, 26, 31];

const POSITIVE = { exclusiveMin: true } as const;

interface Evaluated {
  cond: SpeedCondition;
  motor: MotorPreset | undefined;
  rpm: number | null;
  gear: number | null;
  tire: number | null;
  result: SpeedResult | null;
}

function evaluate(cond: SpeedCondition, motors: MotorPreset[]): Evaluated {
  const rpm = parseNumberInput(cond.rpm, POSITIVE).value;
  const gear = parseNumberInput(cond.gearRatio, POSITIVE).value;
  const tire = parseNumberInput(cond.tireDiameterMm, POSITIVE).value;
  return {
    cond,
    motor: motors.find((m) => m.id === cond.motorId),
    rpm,
    gear,
    tire,
    result: calcSpeed(rpm, gear, tire),
  };
}

const fmt = (n: number, digits = 1) => n.toLocaleString('ja-JP', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function SpeedScreen({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { data, update } = useAppData();
  const { motors, gearRatios, speedConditions } = data;
  const evaluated = speedConditions.map((c) => evaluate(c, motors));
  const base = evaluated[0]?.result;

  const patch = (id: string, p: Partial<SpeedCondition>) =>
    update((d) => ({
      ...d,
      speedConditions: d.speedConditions.map((c) => (c.id === id ? { ...c, ...p } : c)),
    }));

  const relabel = (conds: SpeedCondition[]) => conds.map((c, i) => ({ ...c, label: LABELS[i] }));

  const addCondition = () =>
    update((d) => {
      if (d.speedConditions.length >= MAX_CONDITIONS) return d;
      const last = d.speedConditions[d.speedConditions.length - 1];
      // 直前のパターンをコピーして、一部だけ変えて比較しやすくする
      const copy = last ? { ...last, id: emptyCondition('').id } : emptyCondition('');
      return { ...d, speedConditions: relabel([...d.speedConditions, copy]) };
    });

  const removeCondition = (id: string) =>
    update((d) => ({ ...d, speedConditions: relabel(d.speedConditions.filter((c) => c.id !== id)) }));

  const resetCondition = (id: string) => patch(id, { motorId: null, rpm: '', gearRatio: '', tireDiameterMm: '' });

  return (
    <div className="screen">
      <ScreenHeader
        title="ギア比・速度計算"
        right={
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenSettings}>
            プリセット編集
          </button>
        }
      />

      <div className="cond-grid">
        {evaluated.map(({ cond, result }) => (
          <section key={cond.id} className="card cond-card" aria-label={`パターン${cond.label}`}>
            <div className="card-title-row">
              <h2 className="cond-label">パターン {cond.label}</h2>
              <div className="row-gap">
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => resetCondition(cond.id)}>
                  クリア
                </button>
                {speedConditions.length > 1 && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm btn--danger"
                    onClick={() => removeCondition(cond.id)}
                  >
                    削除
                  </button>
                )}
              </div>
            </div>

            <div className="field">
              <label htmlFor={`motor-${cond.id}`}>モーター</label>
              <select
                id={`motor-${cond.id}`}
                value={cond.motorId ?? ''}
                onChange={(e) => {
                  const m = motors.find((x) => x.id === e.target.value);
                  patch(cond.id, m ? { motorId: m.id, rpm: String(m.rpm) } : { motorId: null });
                }}
              >
                <option value="">手入力</option>
                {motors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}（{m.rpm.toLocaleString('ja-JP')} rpm）
                  </option>
                ))}
              </select>
            </div>

            <NumberField
              label="モーター回転数"
              unit="rpm"
              value={cond.rpm}
              placeholder="例: 20000"
              options={POSITIVE}
              onChange={(v) => patch(cond.id, { rpm: v, motorId: null })}
            />

            <NumberField
              label="ギア比"
              unit=": 1"
              value={cond.gearRatio}
              placeholder="例: 3.7"
              options={POSITIVE}
              onChange={(v) => patch(cond.id, { gearRatio: v })}
            />
            <div className="chips" role="group" aria-label="ギア比プリセット">
              {gearRatios.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`chip${parseNumberInput(cond.gearRatio).value === g.ratio ? ' is-active' : ''}`}
                  onClick={() => patch(cond.id, { gearRatio: String(g.ratio) })}
                >
                  {g.ratio}
                </button>
              ))}
            </div>

            <NumberField
              label="タイヤ直径"
              unit="mm"
              value={cond.tireDiameterMm}
              placeholder="例: 26"
              options={POSITIVE}
              onChange={(v) => patch(cond.id, { tireDiameterMm: v })}
            />
            <div className="chips" role="group" aria-label="タイヤ直径の候補">
              {TIRE_CHIPS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`chip${parseNumberInput(cond.tireDiameterMm).value === t ? ' is-active' : ''}`}
                  onClick={() => patch(cond.id, { tireDiameterMm: String(t) })}
                >
                  {t}mm
                </button>
              ))}
            </div>

            <div className="speed-result" aria-live="polite">
              {result ? (
                <>
                  <div className="speed-main">
                    {fmt(result.kmh)}
                    <span className="speed-unit">km/h</span>
                  </div>
                  <div className="speed-sub">{fmt(result.ms, 2)} m/s</div>
                </>
              ) : (
                <div className="speed-empty">回転数・ギア比・タイヤ直径を入力すると表示されます</div>
              )}
            </div>
          </section>
        ))}
      </div>

      {speedConditions.length < MAX_CONDITIONS && (
        <button type="button" className="btn btn--outline btn--block" onClick={addCondition}>
          ＋ 比較パターンを追加（最大{MAX_CONDITIONS}つ）
        </button>
      )}

      {evaluated.length >= 2 && (
        <section className="card">
          <h2 className="card-title">比較</h2>
          <div className="table-scroll">
            <table className="compare-table">
              <thead>
                <tr>
                  <th scope="col">項目</th>
                  {evaluated.map((e) => (
                    <th key={e.cond.id} scope="col">
                      {e.cond.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">モーター</th>
                  {evaluated.map((e) => (
                    <td key={e.cond.id}>{e.motor?.name ?? '手入力'}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">回転数</th>
                  {evaluated.map((e) => (
                    <td key={e.cond.id}>{e.rpm !== null ? `${e.rpm.toLocaleString('ja-JP')} rpm` : '—'}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">ギア比</th>
                  {evaluated.map((e) => (
                    <td key={e.cond.id}>{e.gear ?? '—'}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">タイヤ径</th>
                  {evaluated.map((e) => (
                    <td key={e.cond.id}>{e.tire !== null ? `${e.tire} mm` : '—'}</td>
                  ))}
                </tr>
                <tr className="row-strong">
                  <th scope="row">速度</th>
                  {evaluated.map((e) => (
                    <td key={e.cond.id}>{e.result ? `${fmt(e.result.kmh)} km/h` : '—'}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">秒速</th>
                  {evaluated.map((e) => (
                    <td key={e.cond.id}>{e.result ? `${fmt(e.result.ms, 2)} m/s` : '—'}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Aとの差</th>
                  {evaluated.map((e, i) => {
                    if (i === 0) return <td key={e.cond.id}>基準</td>;
                    const p = e.result && base ? diffPercent(e.result.kmh, base.kmh) : null;
                    if (p === null || !e.result || !base) return <td key={e.cond.id}>—</td>;
                    const diff = e.result.kmh - base.kmh;
                    const cls = diff > 0.0001 ? 'pos' : diff < -0.0001 ? 'neg' : '';
                    const sign = diff > 0 ? '+' : '';
                    return (
                      <td key={e.cond.id} className={cls}>
                        {sign}
                        {fmt(diff)} km/h
                        <br />
                        <small>
                          ({sign}
                          {fmt(p)}%)
                        </small>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p className="note">
        計算式：速度(km/h) = (回転数 ÷ ギア比) × タイヤ直径(mm) × π × 60 ÷ 1,000,000。
        タイヤのスリップや負荷を含まない理論値です。モーターの回転数は仮の値なので、設定画面で編集してください。
      </p>
    </div>
  );
}
