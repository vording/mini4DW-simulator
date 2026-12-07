import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { NumberField } from '../../components/NumberField';
import { Stepper } from '../../components/Stepper';
import { parseNumberInput } from '../../logic/validation';
import { newId } from '../../logic/id';
import { tamiyaProductUrl } from '../../storage/defaults';
import { SPEC_FIELDS, SPEC_KIND_BY_CATEGORY, emptySpec, specValue } from '../../logic/parts';
import { PART_CATEGORIES, PART_MATERIALS, type Part, type PartCategory, type PartMaterial, type PartSpec } from '../../types';

interface Props {
  part: Part | null;
  defaultCategory: PartCategory;
  onSave: (part: Part) => void;
  onDelete?: (part: Part) => void;
  onClose: () => void;
}

const QTY_OPT = { integer: true, max: 9999 } as const;
const PRICE_OPT = { integer: true, max: 9_999_999 } as const;
const WEIGHT_OPT = { max: 1000 } as const;
const str = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));

export function PartForm({ part, defaultCategory, onSave, onDelete, onClose }: Props) {
  const [name, setName] = useState(part?.name ?? '');
  const [category, setCategory] = useState<PartCategory>(part?.category ?? defaultCategory);
  const [material, setMaterial] = useState<PartMaterial>(part?.material ?? '');
  const [ownedQty, setOwnedQty] = useState(String(part?.ownedQty ?? 1));
  const [unitPrice, setUnitPrice] = useState(str(part?.unitPrice));
  const [weight, setWeight] = useState(str(part?.weightG));
  const [specText, setSpecText] = useState<Record<string, string>>(() =>
    Object.fromEntries(SPEC_FIELDS[part?.spec.kind ?? 'none'].map((f) => [f.key, str(part ? specValue(part.spec, f.key) : null)])),
  );
  const [memo, setMemo] = useState(part?.memo ?? '');
  const [itemNo, setItemNo] = useState(part?.itemNo ?? '');
  const [submitted, setSubmitted] = useState(false);

  const kind = SPEC_KIND_BY_CATEGORY[category];
  const fields = SPEC_FIELDS[kind];
  const qty = parseNumberInput(ownedQty, QTY_OPT);
  const price = parseNumberInput(unitPrice, PRICE_OPT);
  const w = parseNumberInput(weight, WEIGHT_OPT);
  const specParsed = fields.map((f) => ({ f, r: parseNumberInput(specText[f.key] ?? '', { integer: f.integer, exclusiveMin: f.exclusiveMin }) }));
  const nameError = name.trim() === '' ? 'パーツ名を入力してください' : undefined;
  const itemNoError = /^[0-9A-Za-z-]*$/.test(itemNo.trim()) ? undefined : '品番は半角英数字とハイフンで入力してください';
  const qtyError = qty.error ?? (qty.value === null ? '所持数を入力してください（持ってなければ0）' : undefined);
  const hasError = !!(nameError || itemNoError || qtyError || price.error || w.error || specParsed.some((s) => s.r.error));

  const submit = () => {
    setSubmitted(true);
    if (hasError || qty.value === null) return;
    const spec = emptySpec(kind) as unknown as Record<string, unknown>;
    for (const { f, r } of specParsed) spec[f.key] = r.value;
    onSave({
      id: part?.id ?? newId(),
      name: name.trim(),
      category,
      material,
      ownedQty: qty.value,
      unitPrice: price.value,
      weightG: w.value,
      spec: spec as unknown as PartSpec,
      memo: memo.trim(),
      itemNo: itemNo.trim() === '' ? null : itemNo.trim(),
      builtin: part?.builtin ?? false,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <Sheet
      title={part ? 'パーツを編集' : 'パーツを追加'}
      onClose={onClose}
      footer={
        <>
          {part && onDelete && (
            <button type="button" className="btn btn--ghost btn--danger" onClick={() => onDelete(part)}>
              削除
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            キャンセル
          </button>
          <button type="submit" form="part-form" className="btn btn--primary">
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
        <div className="field span-2">
          <label htmlFor="part-name">パーツ名（必須）</label>
          <input
            id="part-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={submitted && !!nameError}
            autoFocus={!part}
          />
          {submitted && nameError && <p className="field-error">{nameError}</p>}
        </div>

        <div className="field">
          <label htmlFor="part-category">カテゴリ</label>
          <select id="part-category" value={category} onChange={(e) => setCategory(e.target.value as PartCategory)}>
            {PART_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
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
          <NumberField
            label="所持数（0＝持ってない）"
            unit="個"
            value={ownedQty}
            options={QTY_OPT}
            onChange={setOwnedQty}
            error={submitted || qty.error ? qtyError : undefined}
          />
          <Stepper label="所持数" value={qty.value ?? 0} onChange={(n) => setOwnedQty(String(Math.max(0, n)))} />
        </div>

        <div className="field">
          <NumberField label="単価（任意）" unit="円" value={unitPrice} options={PRICE_OPT} onChange={setUnitPrice} placeholder="例: 660" />
          <NumberField label="重量" unit="g" value={weight} options={WEIGHT_OPT} onChange={setWeight} placeholder="例: 2.5" />
        </div>

        {fields.length > 0 && (
          <fieldset className="spec-fieldset span-2">
            <legend>スペック（シミュレーションに使います）</legend>
            <div className="spec-grid">
              {specParsed.map(({ f }) => (
                <div key={f.key}>
                  <NumberField
                    label={f.label}
                    unit={f.unit}
                    value={specText[f.key] ?? ''}
                    options={{ integer: f.integer, exclusiveMin: f.exclusiveMin }}
                    onChange={(v) => setSpecText({ ...specText, [f.key]: v })}
                  />
                  {f.hint && <p className="hint">{f.hint}</p>}
                </div>
              ))}
            </div>
          </fieldset>
        )}

        <div className="field span-2">
          <label htmlFor="part-item">タミヤ品番（任意）</label>
          <input
            id="part-item"
            type="text"
            inputMode="numeric"
            value={itemNo}
            onChange={(e) => setItemNo(e.target.value)}
            placeholder="例: 15477"
            aria-invalid={submitted && !!itemNoError}
          />
          {submitted && itemNoError && <p className="field-error">{itemNoError}</p>}
          {!itemNoError && itemNo.trim() !== '' && (
            <a className="ext-link" href={tamiyaProductUrl(itemNo.trim())} target="_blank" rel="noreferrer">
              タミヤ公式の製品ページを開く
            </a>
          )}
        </div>

        <div className="field span-2">
          <label htmlFor="part-memo">メモ</label>
          <textarea id="part-memo" rows={4} value={memo} onChange={(e) => setMemo(e.target.value)} />
        </div>
      </form>
    </Sheet>
  );
}
