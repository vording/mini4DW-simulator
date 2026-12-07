import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { ScreenHeader } from '../../components/ScreenHeader';
import { NumberField } from '../../components/NumberField';
import { useAppData } from '../../storage/AppDataContext';
import { defaultRegulationSet } from '../../storage/defaults';
import { findTemplate, REGULATION_TEMPLATES } from '../../logic/regulationPresets';
import { SPEC_META, validateRegulationSet } from '../../logic/regulation';
import { parseNumberInput } from '../../logic/validation';
import { newId } from '../../logic/id';
import { NUMERIC_SPEC_KEYS, type NumericSpecKey, type RegulationSet } from '../../types';
import { StringListEditor } from './StringListEditor';

export const OFFICIAL_NOTICE = '初期値はタミヤの公認競技会規則を参考にしています。規則は改定されることがあるので、大会の前に最新の規則を確認してください。';

interface Draft {
  id: string;
  name: string;
  limits: Record<NumericSpecKey, { min: string; max: string }>;
  allowedMotors: string[];
  allowedBatteries: string[];
}

const str = (n: number | null) => (n === null ? '' : String(n));

function toDraft(set: RegulationSet): Draft {
  const limits = {} as Draft['limits'];
  for (const k of NUMERIC_SPEC_KEYS) limits[k] = { min: str(set.limits[k].min), max: str(set.limits[k].max) };
  return { ...set, limits, allowedMotors: [...set.allowedMotors], allowedBatteries: [...set.allowedBatteries] };
}

function fromDraft(d: Draft): { set: RegulationSet; errors: string[] } {
  const errors: string[] = [];
  const limits = {} as RegulationSet['limits'];
  for (const k of NUMERIC_SPEC_KEYS) {
    const opt = { integer: SPEC_META[k].integer };
    const min = parseNumberInput(d.limits[k].min, opt);
    const max = parseNumberInput(d.limits[k].max, opt);
    if (min.error) errors.push(`${SPEC_META[k].label}（下限）：${min.error}`);
    if (max.error) errors.push(`${SPEC_META[k].label}（上限）：${max.error}`);
    limits[k] = { min: min.value, max: max.value };
  }
  const set: RegulationSet = { ...d, name: d.name.trim(), limits };
  return { set, errors: [...errors, ...validateRegulationSet(set)] };
}

export function RegulationSettingsScreen({ onBack }: { onBack: () => void }) {
  const { data, update } = useAppData();
  const [editingId, setEditingId] = useState(data.activeRegulationSetId);
  const current = data.regulationSets.find((s) => s.id === editingId) ?? data.regulationSets[0];
  const [draft, setDraft] = useState<Draft>(() => toDraft(current));
  const [saved, setSaved] = useState(false);

  const { set: parsed, errors } = fromDraft(draft);
  const dirty = JSON.stringify(toDraft(current)) !== JSON.stringify(draft);
  const nameDup = data.regulationSets.some((s) => s.id !== draft.id && s.name === draft.name.trim());
  const allErrors = nameDup ? [...errors, '同じ名前のセットがあります'] : errors;

  const motorSuggestions = data.parts.filter((p) => p.category === 'モーター').map((p) => p.name);
  const batterySuggestions = data.parts.filter((p) => p.category === '電池').map((p) => p.name);

  const confirmDiscard = () => !dirty || window.confirm('保存していない変更があります。破棄しますか？');

  const switchTo = (set: RegulationSet) => {
    setEditingId(set.id);
    setDraft(toDraft(set));
    setSaved(false);
  };

  const addSet = (base: RegulationSet | null) => {
    if (!confirmDiscard()) return;
    const name = base ? `${base.name}のコピー` : `新しいレギュレーション${data.regulationSets.length + 1}`;
    const set: RegulationSet = base
      ? { ...structuredClone(base), id: newId(), name }
      : { ...defaultRegulationSet(motorSuggestions, name), id: newId() };
    update((d) => ({ ...d, regulationSets: [...d.regulationSets, set] }));
    switchTo(set);
  };

  const addFromTemplate = (templateName: string) => {
    const t = findTemplate(templateName);
    if (!t || !confirmDiscard()) return;
    const set = t.create(data.parts);
    // 同じ名前があれば番号を付ける
    let name = set.name;
    for (let i = 2; data.regulationSets.some((s) => s.name === name); i++) name = `${set.name}（${i}）`;
    const named = { ...set, name };
    update((d) => ({ ...d, regulationSets: [...d.regulationSets, named] }));
    switchTo(named);
  };

  const deleteSet = () => {
    if (data.regulationSets.length <= 1) return;
    if (!window.confirm(`「${current.name}」を削除しますか？`)) return;
    const rest = data.regulationSets.filter((s) => s.id !== current.id);
    update((d) => ({
      ...d,
      regulationSets: rest,
      activeRegulationSetId: d.activeRegulationSetId === current.id ? rest[0].id : d.activeRegulationSetId,
    }));
    switchTo(rest[0]);
  };

  const save = () => {
    if (allErrors.length > 0) return;
    update((d) => ({ ...d, regulationSets: d.regulationSets.map((s) => (s.id === parsed.id ? parsed : s)) }));
    setDraft(toDraft(parsed));
    setSaved(true);
  };

  const setLimit = (k: NumericSpecKey, which: 'min' | 'max', v: string) => {
    setSaved(false);
    setDraft((d) => ({ ...d, limits: { ...d.limits, [k]: { ...d.limits[k], [which]: v } } }));
  };


  return (
    <div className="screen">
      <ScreenHeader title="レギュレーション設定" onBack={() => confirmDiscard() && onBack()} />
      <p className="note">使用可能なモーター・電池は、パーツの名前と一致したものがOKになります。</p>

      <div className="banner banner--warn" role="note">
        <Icon name="warning" /> {OFFICIAL_NOTICE}
      </div>

      <section className="card">
        <div className="field">
          <label htmlFor="edit-set">編集するセット</label>
          <select
            id="edit-set"
            value={current.id}
            onChange={(e) => {
              const s = data.regulationSets.find((x) => x.id === e.target.value);
              if (s && confirmDiscard()) switchTo(s);
            }}
          >
            {data.regulationSets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.id === data.activeRegulationSetId ? '（チェックで使用中）' : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="row-gap row-wrap">
          <button type="button" className="btn btn--outline btn--sm" onClick={() => addSet(null)}>
            <Icon name="add" /> 新規（初期値）
          </button>
          <button type="button" className="btn btn--outline btn--sm" onClick={() => addSet(current)}>
            <Icon name="content_copy" /> 複製
          </button>
          <select
            className="select-sm"
            aria-label="テンプレートから追加"
            value=""
            onChange={(e) => e.target.value && addFromTemplate(e.target.value)}
          >
            <option value="">テンプレートから追加…</option>
            {REGULATION_TEMPLATES.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn--ghost btn--sm btn--danger"
            onClick={deleteSet}
            disabled={data.regulationSets.length <= 1}
          >
            削除
          </button>
        </div>
      </section>

      <section className="card">
        <div className="field">
          <label htmlFor="set-name">セット名</label>
          <input
            id="set-name"
            type="text"
            value={draft.name}
            placeholder="例: ショップレース用"
            onChange={(e) => {
              setSaved(false);
              setDraft({ ...draft, name: e.target.value });
            }}
          />
        </div>

        <h3 className="sub-title">寸法・重量（空欄は制限なし）</h3>
        <div className="limit-table">
          {NUMERIC_SPEC_KEYS.map((k) => (
            <div key={k} className="limit-row">
              <div className="limit-label">{SPEC_META[k].label}</div>
              <NumberField
                label="下限"
                unit={SPEC_META[k].unit}
                value={draft.limits[k].min}
                options={{ integer: SPEC_META[k].integer }}
                onChange={(v) => setLimit(k, 'min', v)}
                compact
              />
              <NumberField
                label="上限"
                unit={SPEC_META[k].unit}
                value={draft.limits[k].max}
                options={{ integer: SPEC_META[k].integer }}
                onChange={(v) => setLimit(k, 'max', v)}
                compact
              />
            </div>
          ))}
        </div>

        <StringListEditor
          title="使用可能なモーター"
          items={draft.allowedMotors}
          placeholder="モーター名"
          suggestions={motorSuggestions}
          onChange={(allowedMotors) => {
            setSaved(false);
            setDraft({ ...draft, allowedMotors });
          }}
        />
        <StringListEditor
          title="使用可能な電池"
          items={draft.allowedBatteries}
          placeholder="電池の名前"
          suggestions={batterySuggestions}
          onChange={(allowedBatteries) => {
            setSaved(false);
            setDraft({ ...draft, allowedBatteries });
          }}
        />
      </section>

      <div className="save-bar">
        {allErrors.length > 0 ? (
          <ul className="save-errors" role="alert">
            {allErrors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : (
          <span className="save-status">{saved ? '保存しました' : dirty ? '未保存の変更があります' : '変更なし'}</span>
        )}
        <div className="row-gap">
          <button
            type="button"
            className="btn btn--ghost"
            disabled={!dirty}
            onClick={() => {
              setDraft(toDraft(current));
              setSaved(false);
            }}
          >
            元に戻す
          </button>
          <button type="button" className="btn btn--primary" disabled={!dirty || allErrors.length > 0} onClick={save}>
            保存
          </button>
        </div>
      </div>
    </div>
  );
}
