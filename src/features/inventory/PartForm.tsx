import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { NumberField } from '../../components/NumberField';
import { parseNumberInput } from '../../logic/validation';
import { SPEC_FIELDS, emptySpec, specFieldOptions, specValue } from '../../logic/parts';
import { PART_MATERIALS, type Part, type PartMaterial, type PartSpec } from '../../types';

interface Props {
  part: Part;
  onSave: (part: Part) => void;
  /** 同梱の目安の値に戻す */
  onReset?: (part: Part) => void;
  onClose: () => void;
}

const PRICE_OPT = { integer: true, max: 9_999_999 } as const;
const WEIGHT_OPT = { max: 1000 } as const;
const str = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));

/** パーツの値（価格・重量・スペック・効果・メモ）を編集する。名前とカテゴリは変えられない */
export function PartForm({ part, onSave, onReset, onClose }: Props) {
  const [material, setMaterial] = useState<PartMaterial>(part.material);
  const [unitPrice, setUnitPrice] = useState(str(part.unitPrice));
  const [weight, setWeight] = useState(str(part.weightG));
  const fields = SPEC_FIELDS[part.spec.kind];
  const [specText, setSpecText] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, str(specValue(part.spec, f.key))])),
  );
  const [memo, setMemo] = useState(part.memo);

  const price = parseNumberInput(unitPrice, PRICE_OPT);
  const w = parseNumberInput(weight, WEIGHT_OPT);
  const specParsed = fields.map((f) => ({ f, r: parseNumberInput(specText[f.key] ?? '', specFieldOptions(f)) }));
  const hasError = !!(price.error || w.error || specParsed.some((s) => s.r.error));

  const submit = () => {
    if (hasError) return;
    const spec = emptySpec(part.spec.kind) as unknown as Record<string, unknown>;
    for (const { f, r } of specParsed) spec[f.key] = r.value;
    onSave({
      ...part,
      material,
      unitPrice: price.value,
      weightG: w.value,
      spec: spec as unknown as PartSpec,
      memo: memo.trim(),
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <Sheet
      title={part.name}
      onClose={onClose}
      footer={
        <>
          {onReset && (
            <button type="button" className="btn btn--ghost" onClick={() => onReset(part)}>
              初期値に戻す
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            キャンセル
          </button>
          <button type="submit" form="part-form" className="btn btn--primary" disabled={hasError}>
            保存
          </button>
        </>
      }
    >
      <form
        id="part-form"
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="field">
          <span className="field-label">カテゴリ</span>
          <span className="tag-plain">{part.category}</span>
        </div>

        <div className="field">
          <label htmlFor="part-material">素材</label>
          <select id="part-material" value={material} onChange={(e) => setMaterial(e.target.value as PartMaterial)}>
            <option value="">未指定</option>
            {PART_MATERIALS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>

        <div className="field">
          <NumberField label="価格（目安）" unit="円" value={unitPrice} options={PRICE_OPT} onChange={setUnitPrice} placeholder="例: 660" />
        </div>
        <div className="field">
          <NumberField label="重量" unit="g" value={weight} options={WEIGHT_OPT} onChange={setWeight} placeholder="例: 2.5" />
        </div>

        {fields.length > 0 && (
          <fieldset className="spec-fieldset span-2">
            <legend>スペック・効果（シミュレーションに反映されます）</legend>
            <div className="spec-grid">
              {specParsed.map(({ f }) => (
                <div key={f.key}>
                  <NumberField
                    label={f.label}
                    unit={f.unit}
                    value={specText[f.key] ?? ''}
                    options={specFieldOptions(f)}
                    onChange={(v) => setSpecText({ ...specText, [f.key]: v })}
                  />
                  {f.hint && <p className="hint">{f.hint}</p>}
                </div>
              ))}
            </div>
          </fieldset>
        )}

        <div className="field span-2">
          <label htmlFor="part-memo">メモ</label>
          <textarea id="part-memo" rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} />
        </div>
      </form>
    </Sheet>
  );
}
