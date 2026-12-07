import { useState } from 'react';
import { Panel } from '../../components/Panel';
import { usePaged } from '../../components/usePaged';
import { useAppData } from '../../storage/AppDataContext';
import { filterParts, formatYen, type PartFilter } from '../../logic/inventory';
import { equippedCount, specSummary } from '../../logic/parts';
import { defaultParts } from '../../storage/defaults';
import { PART_CATEGORIES, type Part } from '../../types';
import { PartForm } from './PartForm';

type Editing = { part: Part } | null;

const categoryOrder = (c: Part['category']) => PART_CATEGORIES.indexOf(c);

export function InventoryScreen() {
  const { data, update } = useAppData();
  const [filter, setFilter] = useState<PartFilter>({ category: 'all', query: '' });
  const [editing, setEditing] = useState<Editing>(null);

  const visible = filterParts(data.parts, filter).sort(
    (a, b) => categoryOrder(a.category) - categoryOrder(b.category) || a.name.localeCompare(b.name, 'ja'),
  );
  const paged = usePaged(visible, JSON.stringify(filter));
  const usedIn = (p: Part) => data.builds.filter((b) => equippedCount(b.slots, p.id) > 0).map((b) => b.name);

  const savePart = (p: Part) =>
    update((d) => ({
      ...d,
      parts: d.parts.some((x) => x.id === p.id) ? d.parts.map((x) => (x.id === p.id ? p : x)) : [...d.parts, p],
    }));

  /** 同梱の目安の値に戻す（id はそのまま） */
  const resetPart = (p: Part) => {
    const def = defaultParts().find((x) => x.name === p.name && x.category === p.category);
    if (!def || !window.confirm(`「${p.name}」の値を初期値に戻しますか？`)) return;
    savePart({ ...def, id: p.id, updatedAt: new Date().toISOString() });
    setEditing(null);
  };

  return (
    <div className="screen">
      <header className="lab-header">
        <div className="lab-title">
          <span className="lab-kicker">PARTS</span>
          <h1>パーツ</h1>
        </div>
        <div className="lab-counter">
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
              <li key={p.id} className="panel part-card">
                <button type="button" className="part-body" onClick={() => setEditing({ part: p })}>
                  <div className="part-tags">
                    <span className="tag-plain">{p.category}</span>
                    {p.material && <span className="tag-plain">{p.material}</span>}
                  </div>
                  <div className="part-name">{p.name}</div>
                  <div className="part-spec">{specSummary(p) || <span className="muted">スペック未入力</span>}</div>
                  <div className="part-price">{p.unitPrice !== null ? `単価 ${formatYen(p.unitPrice)}` : <span className="muted">単価未入力</span>}</div>
                  {used.length > 0 && <div className="part-used">装着：{used.join('、')}</div>}
                </button>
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

      {editing && (
        <PartForm
          part={editing.part}
          onSave={(p) => {
            savePart(p);
            setEditing(null);
          }}
          onReset={resetPart}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
