import { ScreenHeader } from '../../components/ScreenHeader';
import { NumberField } from '../../components/NumberField';
import { useAppData } from '../../storage/AppDataContext';
import { emptyMachineSpec } from '../../storage/defaults';
import { checkMachine, formatLimit, SPEC_META, summarize } from '../../logic/regulation';
import { NUMERIC_SPEC_KEYS, type CheckItemResult, type MachineSpec, type NumericSpecKey } from '../../types';

export const OFFICIAL_NOTICE = '規定値は仮の値です。タミヤ公式の最新の競技規則で確認してください。';

const STATUS_LABEL: Record<CheckItemResult['status'], string> = {
  ok: 'OK',
  ng: 'NG',
  unset: '未入力',
  invalid: '入力エラー',
};

function uniq(list: string[]): string[] {
  return [...new Set(list.filter((s) => s.trim() !== ''))];
}

export function RegulationScreen({ onOpenRegulationSettings }: { onOpenRegulationSettings: () => void }) {
  const { data, update } = useAppData();
  const set = data.regulationSets.find((s) => s.id === data.activeRegulationSetId) ?? data.regulationSets[0];
  const spec = data.machineSpec;
  const results = checkMachine(spec, set);
  const summary = summarize(results);
  const resultByKey = Object.fromEntries(results.map((r) => [r.key, r]));

  const setSpec = (p: Partial<MachineSpec>) => update((d) => ({ ...d, machineSpec: { ...d.machineSpec, ...p } }));
  const setValue = (k: NumericSpecKey, v: string) =>
    update((d) => ({ ...d, machineSpec: { ...d.machineSpec, values: { ...d.machineSpec.values, [k]: v } } }));

  // 選択肢：選択中セットで使えるもの → その他（プリセットや他セット）の順。使えないものも選べる（NG判定のため）
  const otherMotors = uniq([
    ...data.motors.map((m) => m.name),
    ...data.regulationSets.flatMap((s) => s.allowedMotors),
    spec.motor,
  ]).filter((m) => !set.allowedMotors.includes(m));
  const otherBatteries = uniq([...data.regulationSets.flatMap((s) => s.allowedBatteries), spec.battery]).filter(
    (b) => !set.allowedBatteries.includes(b),
  );

  return (
    <div className="screen">
      <ScreenHeader
        title="レギュレーションチェック"
        right={
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenRegulationSettings}>
            規定値の設定
          </button>
        }
      />

      <div className="banner banner--warn" role="note">
        ⚠️ {OFFICIAL_NOTICE}
      </div>

      <div className="field">
        <label htmlFor="reg-set">使用するレギュレーション</label>
        <select
          id="reg-set"
          value={set.id}
          onChange={(e) => update((d) => ({ ...d, activeRegulationSetId: e.target.value }))}
        >
          {data.regulationSets.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div className="reg-layout">
        <section className="card" aria-label="マシンの諸元">
          <div className="card-title-row">
            <h2 className="card-title">マシンの諸元</h2>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => window.confirm('入力内容をクリアしますか？') && setSpec(emptyMachineSpec())}
            >
              クリア
            </button>
          </div>
          <div className="spec-grid">
            {NUMERIC_SPEC_KEYS.map((k) => (
              <NumberField
                key={k}
                label={`${SPEC_META[k].label}（${formatLimit(set.limits[k], SPEC_META[k].unit)}）`}
                unit={SPEC_META[k].unit}
                value={spec.values[k]}
                options={{ integer: SPEC_META[k].integer }}
                onChange={(v) => setValue(k, v)}
              />
            ))}
          </div>
          <div className="field">
            <label htmlFor="spec-motor">使用モーター</label>
            <select id="spec-motor" value={spec.motor} onChange={(e) => setSpec({ motor: e.target.value })}>
              <option value="">選択してください</option>
              <optgroup label="使用可能">
                {set.allowedMotors.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </optgroup>
              {otherMotors.length > 0 && (
                <optgroup label="このレギュレーションでは使用不可">
                  {otherMotors.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
          <div className="field">
            <label htmlFor="spec-battery">使用電池</label>
            <select id="spec-battery" value={spec.battery} onChange={(e) => setSpec({ battery: e.target.value })}>
              <option value="">選択してください</option>
              <optgroup label="使用可能">
                {set.allowedBatteries.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </optgroup>
              {otherBatteries.length > 0 && (
                <optgroup label="このレギュレーションでは使用不可">
                  {otherBatteries.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
        </section>

        <section className="card reg-results" aria-label="チェック結果">
          <div
            className={`summary summary--${summary.ng > 0 ? 'ng' : summary.allOk ? 'ok' : 'pending'}`}
            aria-live="polite"
          >
            {summary.ng > 0
              ? `NG ${summary.ng}件`
              : summary.allOk
                ? 'すべてOK'
                : `残り${summary.pending}項目が未入力`}
            <span className="summary-sub">
              OK {summary.ok} / NG {summary.ng} / 未確認 {summary.pending}
            </span>
          </div>
          <ul className="check-list">
            {results.map((r) => {
              const limitText =
                r.key === 'motor' || r.key === 'battery'
                  ? '使用可能リスト'
                  : formatLimit(set.limits[r.key], SPEC_META[r.key].unit);
              const valueText = r.value ? `${r.value}${r.unit ?? ''}` : '—';
              return (
                <li key={r.key} className={`check-item check-item--${r.status}`}>
                  <span className={`badge badge--${r.status}`}>{STATUS_LABEL[r.status]}</span>
                  <div className="check-main">
                    <div className="check-label">
                      {r.label}
                      <span className="check-value">{valueText}</span>
                    </div>
                    <div className="check-limit">規定：{limitText}</div>
                    {(r.status === 'ng' || r.status === 'invalid') && <div className="check-reason">{r.reason}</div>}
                  </div>
                  {r.status === 'ng' && r.excess !== undefined && (
                    <span className="excess">
                      {r.excess > 0 ? '+' : ''}
                      {r.excess}
                      {r.unit}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {resultByKey.motor && set.allowedMotors.length === 0 && (
            <p className="note">このセットには使用可能なモーターが登録されていません。「規定値の設定」から追加してください。</p>
          )}
        </section>
      </div>
    </div>
  );
}
