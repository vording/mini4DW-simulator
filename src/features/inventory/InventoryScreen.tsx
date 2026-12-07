import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { Stepper } from '../../components/Stepper';
import { usePaged } from '../../components/usePaged';
import { useAppData } from '../../storage/AppDataContext';
import { adjustOwned, filterParts, formatYen, type PartFilter } from '../../logic/inventory';
import { equippedCount, removePartFromSlots, specSummary } from '../../logic/parts';
import { PART_CATEGORIES, type Part } from '../../types';
import { PartForm } from './PartForm';

type Editing = { mode: 'new' } | { mode: 'edit'; part: Part } | null;

const categoryOrder = (c: Part['category']) => PART_CATEGORIES.indexOf(c);

export function InventoryScreen() {
  const { data, update } = useAppData();
  const [filter, setFilter] = useState<PartFilter>({ category: 'all', owned: 'all', query: '' });
  const [editing, setEditing] = useState<Editing>(null);

  const visible = filterParts(data.parts, filter).sort(
    (a, b) => categoryOrder(a.category) - categoryOrder(b.category) || a.name.localeCompare(b.name, 'ja'),
  );
  const paged = usePaged(visible, JSON.stringify(filter));
  const ownedCount = data.parts.filter((p) => p.ownedQty > 0).length;
  const usedIn = (p: Part) => data.builds.filter((b) => equippedCount(b.slots, p.id) > 0).map((b) => b.name);

  const savePart = (p: Part) =>
    update((d) => ({
      ...d,
      parts: d.parts.some((x) => x.id === p.id) ? d.parts.map((x) => (x.id === p.id ? p : x)) : [...d.parts, p],
    }));

  const changeQty = (p: Part, delta: number) =>
    update((d) => ({ ...d, parts: d.parts.map((x) => (x.id === p.id ? adjustOwned(x, delta) : x)) }));

  const deletePart = (p: Part) => {
    const used = usedIn(p);
    const msg = used.length > 0 ? `「${p.name}」を削除しますか？\n構成（${used.join('、')}）からも外れます。` : `「${p.name}」を削除しますか？`;
    if (!window.confirm(msg)) return;
    update((d) => ({
      ...d,
      parts: d.parts.filter((x) => x.id !== p.id),
      builds: d.builds.map((b) => ({ ...b, slots: removePartFromSlots(b.slots, p.id) })),
      rpmMeasurements: d.rpmMeasurements.map((m) => (m.partId === p.id ? { ...m, partId: null } : m)),
    }));
    setEditing(null);
  };

  return (
    <div className="screen screen--with-fab">
      <header className="lab-header">
        <div className="lab-title">
          <span className="lab-kicker">PARTS</span>
          <h1>パーツ</h1>
        </div>
        <div className="lab-counter">
          <span>
            持ってる <strong>{ownedCount}</strong>
          </span>
          <span>
            登録 <strong>{data.parts.length}</strong>
          </span>
        </div>
      </header>

      <Panel>
        <div className="filters">
          <input
            type="search"
            className="search"
            placeholder="パーツ名・メモで検索"
            aria-label="パーツ名・メモで検索"
            value={filter.query}
            onChange={(e) => setFilter({ ...filter, query: e.target.value })}
          />
          <div className="segmented" role="radiogroup" aria-label="所持で絞り込み">
            {(
              [
                ['all', 'すべて'],
                ['owned', '持ってる'],
                ['notOwned', '持ってない'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={filter.owned === id}
                className={`segment${filter.owned === id ? ' is-active' : ''}`}
                onClick={() => setFilter({ ...filter, owned: id })}
              >
                {label}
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
      </Panel>

      <p className="result-count">
        {visible.length}件表示（全{data.parts.length}件）
      </p>

      {visible.length === 0 ? (
        <div className="empty-state">
          <p>{data.parts.length === 0 ? 'まだパーツが登録されていません。' : '条件に合うパーツがありません。'}</p>
        </div>
      ) : (
        <ul className="part-grid">
          {paged.shown.map((p) => {
            const used = usedIn(p);
            return (
              <li key={p.id} className={`panel part-card${p.ownedQty > 0 ? ' is-owned' : ''}`}>
                <button type="button" className="part-body" onClick={() => setEditing({ mode: 'edit', part: p })}>
                  <div className="part-tags">
                    <span className={`own own--${p.ownedQty > 0 ? 'yes' : 'no'}`}>{p.ownedQty > 0 ? '持ってる' : '持ってない'}</span>
                    <span className="tag-plain">{p.category}</span>
                    {p.material && <span className="tag-plain">{p.material}</span>}
                    {p.itemNo && <span className="tag-plain tag-plain--dim">ITEM {p.itemNo}</span>}
                    {p.builtin && !p.itemNo && <span className="tag-plain tag-plain--dim">目安データ</span>}
                  </div>
                  <div className="part-name">{p.name}</div>
                  <div className="part-spec">{specSummary(p) || <span className="muted">スペック未入力</span>}</div>
                  <div className="part-price">{p.unitPrice !== null ? `単価 ${formatYen(p.unitPrice)}` : <span className="muted">単価未入力</span>}</div>
                  {used.length > 0 && <div className="part-used">装着：{used.join('、')}</div>}
                </button>
                <div className="part-actions">
                  <span className="qty-label">所持数</span>
                  <Stepper label={`${p.name}の所持数`} value={p.ownedQty} onChange={(n) => changeQty(p, n - p.ownedQty)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {paged.rest > 0 && (
        <button type="button" className="btn btn--outline show-more" onClick={paged.more}>
          さらに表示（残り{paged.rest}件）
        </button>
      )}

      <button type="button" className="fab" onClick={() => setEditing({ mode: 'new' })} aria-label="パーツを追加">
        <Icon name="add" size={32} />
      </button>

      {editing && (
        <PartForm
          part={editing.mode === 'edit' ? editing.part : null}
          defaultCategory={filter.category === 'all' ? 'その他' : filter.category}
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
