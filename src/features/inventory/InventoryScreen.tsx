import { useState } from 'react';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Stepper } from '../../components/Stepper';
import { useAppData } from '../../storage/AppDataContext';
import { adjustQuantity, calcToBuyTotal, filterParts, formatYen, type PartFilter } from '../../logic/inventory';
import { PART_CATEGORIES, PART_STATUS_LABEL, type Part, type PartStatus } from '../../types';
import { PartForm } from './PartForm';

type Editing = { mode: 'new' } | { mode: 'edit'; part: Part } | null;

const categoryOrder = (c: Part['category']) => PART_CATEGORIES.indexOf(c);

export function InventoryScreen() {
  const { data, update } = useAppData();
  const [filter, setFilter] = useState<PartFilter>({ category: 'all', status: 'all', query: '' });
  const [editing, setEditing] = useState<Editing>(null);

  const visible = filterParts(data.parts, filter).sort(
    (a, b) => categoryOrder(a.category) - categoryOrder(b.category) || a.name.localeCompare(b.name, 'ja'),
  );
  const toBuy = calcToBuyTotal(data.parts);

  const savePart = (p: Part) =>
    update((d) => ({
      ...d,
      parts: d.parts.some((x) => x.id === p.id) ? d.parts.map((x) => (x.id === p.id ? p : x)) : [...d.parts, p],
    }));

  const changeQty = (p: Part, delta: number) =>
    update((d) => ({ ...d, parts: d.parts.map((x) => (x.id === p.id ? adjustQuantity(x, delta) : x)) }));

  const markBought = (p: Part) => {
    if (!window.confirm(`「${p.name}」を購入済みにして所持リストへ移しますか？`)) return;
    savePart({ ...p, status: 'owned', updatedAt: new Date().toISOString() });
  };

  const deletePart = (p: Part) => {
    if (!window.confirm(`「${p.name}」を削除しますか？`)) return;
    update((d) => ({ ...d, parts: d.parts.filter((x) => x.id !== p.id) }));
    setEditing(null);
  };

  const statusFilters: { id: PartFilter['status']; label: string }[] = [
    { id: 'all', label: 'すべて' },
    { id: 'owned', label: PART_STATUS_LABEL.owned },
    { id: 'toBuy', label: PART_STATUS_LABEL.toBuy },
  ];
  const countByStatus = (s: PartStatus) => data.parts.filter((p) => p.status === s).length;

  return (
    <div className="screen screen--with-fab">
      <ScreenHeader title="パーツ在庫" />

      <section className="card total-card" aria-label="買うリストの合計">
        <div>
          <div className="total-label">買うリストの合計</div>
          <div className="total-value">{formatYen(toBuy.total)}</div>
        </div>
        <div className="total-meta">
          {toBuy.itemCount}品目
          {toBuy.unpricedCount > 0 && <div className="warn-text">単価未入力 {toBuy.unpricedCount}件（合計に含まず）</div>}
        </div>
      </section>

      <div className="filters">
        <input
          type="search"
          className="search"
          placeholder="パーツ名で検索"
          aria-label="パーツ名で検索"
          value={filter.query}
          onChange={(e) => setFilter({ ...filter, query: e.target.value })}
        />
        <div className="segmented" role="radiogroup" aria-label="状態で絞り込み">
          {statusFilters.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={filter.status === s.id}
              className={`segment${filter.status === s.id ? ' is-active' : ''}`}
              onClick={() => setFilter({ ...filter, status: s.id })}
            >
              {s.label}
              {s.id !== 'all' && <span className="count">{countByStatus(s.id)}</span>}
            </button>
          ))}
        </div>
        <div className="chips chips--scroll" role="radiogroup" aria-label="カテゴリで絞り込み">
          {(['all', ...PART_CATEGORIES] as const).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={filter.category === c}
              className={`chip${filter.category === c ? ' is-active' : ''}`}
              onClick={() => setFilter({ ...filter, category: c })}
            >
              {c === 'all' ? 'すべて' : c}
            </button>
          ))}
        </div>
      </div>

      <p className="result-count">
        {visible.length}件表示（全{data.parts.length}件）
      </p>

      {visible.length === 0 ? (
        <div className="empty-state">
          {data.parts.length === 0 ? (
            <>
              <p>まだパーツが登録されていません。</p>
              <button type="button" className="btn btn--primary" onClick={() => setEditing({ mode: 'new' })}>
                ＋ 最初のパーツを追加
              </button>
            </>
          ) : (
            <p>条件に合うパーツがありません。</p>
          )}
        </div>
      ) : (
        <ul className="part-grid">
          {visible.map((p) => (
            <li key={p.id} className={`card part-card part-card--${p.status}`}>
              <button type="button" className="part-body" onClick={() => setEditing({ mode: 'edit', part: p })}>
                <div className="part-tags">
                  <span className={`badge badge--${p.status}`}>{PART_STATUS_LABEL[p.status]}</span>
                  <span className="tag-plain">{p.category}</span>
                  {p.material && <span className="tag-plain">{p.material}</span>}
                </div>
                <div className="part-name">{p.name}</div>
                <div className="part-price">
                  {p.unitPrice !== null ? (
                    <>
                      単価 {formatYen(p.unitPrice)}
                      {p.quantity > 0 && <> ／ 計 {formatYen(p.unitPrice * p.quantity)}</>}
                    </>
                  ) : (
                    <span className="muted">単価未入力</span>
                  )}
                </div>
                {p.memo && <div className="part-memo">{p.memo}</div>}
              </button>
              <div className="part-actions">
                <div className="part-qty">
                  <span className="qty-label">{p.status === 'owned' ? '所持数' : '購入数'}</span>
                  <Stepper label={`${p.name}の数量`} value={p.quantity} onChange={(n) => changeQty(p, n - p.quantity)} />
                </div>
                {p.status === 'toBuy' && (
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => markBought(p)}>
                    購入済み
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <button type="button" className="fab" onClick={() => setEditing({ mode: 'new' })} aria-label="パーツを追加">
        ＋
      </button>

      {editing && (
        <PartForm
          part={editing.mode === 'edit' ? editing.part : null}
          defaults={{
            category: filter.category === 'all' ? 'その他' : filter.category,
            status: filter.status === 'all' ? 'owned' : filter.status,
          }}
          onSave={(p) => {
            savePart(p);
            setEditing(null);
          }}
          onDelete={deletePart}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
