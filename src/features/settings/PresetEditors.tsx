import { useState } from 'react';
import { NumberField } from '../../components/NumberField';
import { useAppData } from '../../storage/AppDataContext';
import { defaultGearRatios, defaultMotors } from '../../storage/defaults';
import { parseNumberInput } from '../../logic/validation';
import { newId } from '../../logic/id';
import type { MotorPreset } from '../../types';

const RPM_OPT = { exclusiveMin: true, integer: true, max: 100000 } as const;
const GEAR_OPT = { exclusiveMin: true, max: 20 } as const;

interface MotorDraft {
  name: string;
  rpm: string;
}

function MotorForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  existingNames,
}: {
  initial: MotorDraft;
  submitLabel: string;
  onSubmit: (name: string, rpm: number) => void;
  onCancel?: () => void;
  existingNames: string[];
}) {
  const [draft, setDraft] = useState(initial);
  const [touched, setTouched] = useState(false);
  const name = draft.name.trim();
  const rpm = parseNumberInput(draft.rpm, RPM_OPT);
  const nameError =
    name === '' ? 'モーター名を入力してください' : existingNames.includes(name) ? '同じ名前のモーターがあります' : undefined;
  const rpmError = rpm.error ?? (rpm.value === null ? '回転数を入力してください' : undefined);

  const submit = () => {
    setTouched(true);
    if (nameError || rpmError || rpm.value === null) return;
    onSubmit(name, rpm.value);
    setDraft({ name: '', rpm: '' });
    setTouched(false);
  };

  return (
    <form
      className="inline-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="field">
        <label>モーター名</label>
        <input
          type="text"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          aria-invalid={touched && !!nameError}
        />
        {touched && nameError && <p className="field-error">{nameError}</p>}
      </div>
      <NumberField
        label="回転数"
        unit="rpm"
        value={draft.rpm}
        options={RPM_OPT}
        onChange={(v) => setDraft({ ...draft, rpm: v })}
        error={touched ? rpmError : undefined}
      />
      <div className="row-gap">
        <button type="submit" className="btn btn--primary">
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn btn--ghost" onClick={onCancel}>
            キャンセル
          </button>
        )}
      </div>
    </form>
  );
}

export function MotorPresetEditor() {
  const { data, update } = useAppData();
  const [editingId, setEditingId] = useState<string | null>(null);
  const names = (except?: string) => data.motors.filter((m) => m.id !== except).map((m) => m.name);

  const save = (m: MotorPreset) =>
    update((d) => ({
      ...d,
      motors: d.motors.map((x) => (x.id === m.id ? m : x)),
      // そのモーターを選んでいる比較パターンの回転数も追従させる
      speedConditions: d.speedConditions.map((c) => (c.motorId === m.id ? { ...c, rpm: String(m.rpm) } : c)),
    }));

  const remove = (m: MotorPreset) => {
    if (!window.confirm(`「${m.name}」を削除しますか？`)) return;
    update((d) => ({
      ...d,
      motors: d.motors.filter((x) => x.id !== m.id),
      speedConditions: d.speedConditions.map((c) => (c.motorId === m.id ? { ...c, motorId: null } : c)),
    }));
  };

  return (
    <section className="card">
      <h2 className="card-title">モータープリセット</h2>
      <p className="note">回転数の初期値は仮の値です。実測値やカタログ値に合わせて編集してください。</p>
      <ul className="list">
        {data.motors.map((m) =>
          editingId === m.id ? (
            <li key={m.id} className="list-item list-item--editing">
              <MotorForm
                initial={{ name: m.name, rpm: String(m.rpm) }}
                submitLabel="保存"
                existingNames={names(m.id)}
                onSubmit={(name, rpm) => {
                  save({ ...m, name, rpm });
                  setEditingId(null);
                }}
                onCancel={() => setEditingId(null)}
              />
            </li>
          ) : (
            <li key={m.id} className="list-item">
              <div className="list-main">
                <div className="list-title">{m.name}</div>
                <div className="list-sub">{m.rpm.toLocaleString('ja-JP')} rpm</div>
              </div>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditingId(m.id)}>
                編集
              </button>
              <button type="button" className="btn btn--ghost btn--sm btn--danger" onClick={() => remove(m)}>
                削除
              </button>
            </li>
          ),
        )}
        {data.motors.length === 0 && <li className="empty">モーターが登録されていません</li>}
      </ul>
      <details className="add-box">
        <summary>＋ モーターを追加</summary>
        <MotorForm
          initial={{ name: '', rpm: '' }}
          submitLabel="追加"
          existingNames={names()}
          onSubmit={(name, rpm) => update((d) => ({ ...d, motors: [...d.motors, { id: newId(), name, rpm }] }))}
        />
      </details>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        onClick={() => {
          if (window.confirm('モータープリセットを初期状態に戻しますか？')) {
            update((d) => ({
              ...d,
              motors: defaultMotors(),
              speedConditions: d.speedConditions.map((c) => ({ ...c, motorId: null })),
            }));
          }
        }}
      >
        初期状態に戻す
      </button>
    </section>
  );
}

export function GearRatioPresetEditor() {
  const { data, update } = useAppData();
  const [input, setInput] = useState('');
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const parsed = parseNumberInput(input, GEAR_OPT);
  const dup = parsed.value !== null && data.gearRatios.some((g) => g.ratio === parsed.value);

  const sortRatios = <T extends { ratio: number }>(list: T[]) => [...list].sort((a, b) => a.ratio - b.ratio);

  const add = () => {
    if (parsed.value === null || dup) return;
    const ratio = parsed.value;
    update((d) => ({ ...d, gearRatios: sortRatios([...d.gearRatios, { id: newId(), ratio }]) }));
    setInput('');
  };

  const editParsed = editing ? parseNumberInput(editing.value, GEAR_OPT) : null;
  const editDup =
    editing && editParsed?.value != null && data.gearRatios.some((g) => g.id !== editing.id && g.ratio === editParsed.value);

  return (
    <section className="card">
      <h2 className="card-title">ギア比プリセット</h2>
      <ul className="list">
        {data.gearRatios.map((g) =>
          editing?.id === g.id ? (
            <li key={g.id} className="list-item list-item--editing">
              <NumberField
                label="ギア比"
                unit=": 1"
                value={editing.value}
                options={GEAR_OPT}
                onChange={(v) => setEditing({ id: g.id, value: v })}
                error={
                  editDup
                    ? '同じギア比があります'
                    : editParsed?.value === null && !editParsed.error
                      ? 'ギア比を入力してください'
                      : undefined
                }
                compact
              />
              <button
                type="button"
                className="btn btn--primary btn--sm"
                disabled={editParsed?.value == null || !!editDup}
                onClick={() => {
                  const ratio = editParsed!.value!;
                  update((d) => ({
                    ...d,
                    gearRatios: sortRatios(d.gearRatios.map((x) => (x.id === g.id ? { ...x, ratio } : x))),
                  }));
                  setEditing(null);
                }}
              >
                保存
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(null)}>
                取消
              </button>
            </li>
          ) : (
            <li key={g.id} className="list-item">
              <div className="list-main">
                <div className="list-title">{g.ratio} : 1</div>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setEditing({ id: g.id, value: String(g.ratio) })}
              >
                編集
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm btn--danger"
                onClick={() => update((d) => ({ ...d, gearRatios: d.gearRatios.filter((x) => x.id !== g.id) }))}
              >
                削除
              </button>
            </li>
          ),
        )}
        {data.gearRatios.length === 0 && <li className="empty">ギア比が登録されていません</li>}
      </ul>
      <form
        className="inline-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <NumberField
          label="追加するギア比"
          unit=": 1"
          value={input}
          options={GEAR_OPT}
          onChange={setInput}
          error={dup ? '同じギア比があります' : undefined}
          compact
        />
        <button type="submit" className="btn btn--primary" disabled={parsed.value === null || dup}>
          追加
        </button>
      </form>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        onClick={() => {
          if (window.confirm('ギア比プリセットを初期状態（3.5 / 3.7 / 4.0 / 4.2）に戻しますか？')) {
            update((d) => ({ ...d, gearRatios: defaultGearRatios() }));
          }
        }}
      >
        初期状態に戻す
      </button>
    </section>
  );
}
