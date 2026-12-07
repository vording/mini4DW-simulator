import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { NumberField } from '../../components/NumberField';
import { Stepper } from '../../components/Stepper';
import { parseNumberInput } from '../../logic/validation';
import { newId } from '../../logic/id';
import {
  PART_CATEGORIES,
  PART_MATERIALS,
  PART_STATUS_LABEL,
  type Part,
  type PartCategory,
  type PartMaterial,
  type PartStatus,
} from '../../types';

interface Props {
  part: Part | null;
  defaults: { category: PartCategory; status: PartStatus };
  onSave: (part: Part) => void;
  onDelete?: (part: Part) => void;
  onClose: () => void;
}

const QTY_OPT = { integer: true, max: 9999 } as const;
const PRICE_OPT = { integer: true, max: 9_999_999 } as const;

export function PartForm({ part, defaults, onSave, onDelete, onClose }: Props) {
  const [name, setName] = useState(part?.name ?? '');
  const [category, setCategory] = useState<PartCategory>(part?.category ?? defaults.category);
  const [material, setMaterial] = useState<PartMaterial>(part?.material ?? '');
  const [status, setStatus] = useState<PartStatus>(part?.status ?? defaults.status);
  const [quantity, setQuantity] = useState(String(part?.quantity ?? 1));
  const [unitPrice, setUnitPrice] = useState(part?.unitPrice != null ? String(part.unitPrice) : '');
  const [memo, setMemo] = useState(part?.memo ?? '');
  const [submitted, setSubmitted] = useState(false);

  const qty = parseNumberInput(quantity, QTY_OPT);
  const price = parseNumberInput(unitPrice, PRICE_OPT);
  const nameError = name.trim() === '' ? 'パーツ名を入力してください' : undefined;
  const qtyError = qty.error ?? (qty.value === null ? '数量を入力してください' : undefined);
  const hasError = !!(nameError || qtyError || price.error);
  const qtyLabel = status === 'owned' ? '所持数' : '購入数';

  const submit = () => {
    setSubmitted(true);
    if (hasError || qty.value === null) return;
    onSave({
      id: part?.id ?? newId(),
      name: name.trim(),
      category,
      material,
      status,
      quantity: qty.value,
      unitPrice: price.value,
      memo: memo.trim(),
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

        <div className="field span-2">
          <span className="label">状態</span>
          <div className="segmented" role="radiogroup" aria-label="状態">
            {(Object.keys(PART_STATUS_LABEL) as PartStatus[]).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={status === s}
                className={`segment${status === s ? ' is-active' : ''}`}
                onClick={() => setStatus(s)}
              >
                {PART_STATUS_LABEL[s]}
              </button>
            ))}
          </div>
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
            label={qtyLabel}
            unit="個"
            value={quantity}
            options={QTY_OPT}
            onChange={setQuantity}
            error={submitted || qty.error ? qtyError : undefined}
          />
          <Stepper
            label={qtyLabel}
            value={qty.value ?? 0}
            onChange={(n) => setQuantity(String(Math.max(0, n)))}
          />
        </div>

        <NumberField
          label="単価（任意）"
          unit="円"
          value={unitPrice}
          options={PRICE_OPT}
          onChange={setUnitPrice}
          placeholder="例: 660"
        />

        <div className="field span-2">
          <label htmlFor="part-memo">メモ</label>
          <textarea id="part-memo" rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} />
        </div>
      </form>
    </Sheet>
  );
}
