import { useState } from 'react';
import { filterParts, type OwnedFilter } from '../../logic/inventory';
import { equippedCount, slotLabel, slotsForCategory, specSummary } from '../../logic/parts';
import { PART_CATEGORIES, type BuildSlots, type MultiSlotKey, type Part, type PartCategory, type SingleSlotKey } from '../../types';

export type SlotKey = SingleSlotKey | MultiSlotKey;

interface Props {
  parts: Part[];
  slots: BuildSlots;
  onEquip: (part: Part, slot: SlotKey) => void;
  /** 指定するとそのスロットに付けられるパーツだけを出す */
  targetSlot?: SlotKey | null;
  category: PartCategory | 'all';
  onCategoryChange: (c: PartCategory | 'all') => void;
}

const SHORT: Partial<Record<SlotKey, string>> = {
  frontStay: '前に付ける',
  rearStay: '後ろに付ける',
  frontRollers: '前に追加',
  rearRollers: '後ろに追加',
  others: '追加',
};

export function PartShelf({ parts, slots, onEquip, targetSlot, category, onCategoryChange }: Props) {
  const [owned, setOwned] = useState<OwnedFilter>('all');
  const [query, setQuery] = useState('');

  const visible = filterParts(parts, { category, owned, query }).filter(
    (p) => !targetSlot || slotsForCategory(p.category).includes(targetSlot),
  );

  return (
    <div className="shelf">
      <input
        type="search"
        className="search"
        placeholder="パーツ名で検索"
        aria-label="パーツ棚を検索"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="segmented segmented--sm" role="radiogroup" aria-label="所持で絞り込み">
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
            aria-checked={owned === id}
            className={`segment${owned === id ? ' is-active' : ''}`}
            onClick={() => setOwned(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {!targetSlot && (
        <div className="chips chips--wrap-sm" role="radiogroup" aria-label="カテゴリ">
          {(['all', ...PART_CATEGORIES] as const).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={category === c}
              className={`chip chip--sm${category === c ? ' is-active' : ''}`}
              onClick={() => onCategoryChange(c)}
            >
              {c === 'all' ? 'すべて' : c}
            </button>
          ))}
        </div>
      )}
      <ul className="shelf-list">
        {visible.map((p) => {
          const count = equippedCount(slots, p.id);
          const targets = targetSlot ? [targetSlot] : slotsForCategory(p.category);
          return (
            <li key={p.id} className="shelf-item">
              <div className="shelf-main">
                <div className="shelf-name">
                  {p.name}
                  {count > 0 && <span className="badge badge--equipped">装着中×{count}</span>}
                </div>
                <div className="shelf-spec">
                  <span className={`own own--${p.ownedQty > 0 ? 'yes' : 'no'}`}>
                    {p.ownedQty > 0 ? `持ってる×${p.ownedQty}` : '持ってない'}
                  </span>
                  {specSummary(p)}
                </div>
              </div>
              <div className="shelf-actions">
                {targets.map((t) => {
                  const single = !['frontRollers', 'rearRollers', 'others'].includes(t);
                  const active = single && slots[t as SingleSlotKey] === p.id;
                  return (
                    <button
                      key={t}
                      type="button"
                      className={`btn btn--sm ${active ? 'btn--ghost' : 'btn--outline'}`}
                      disabled={active}
                      onClick={() => onEquip(p, t)}
                      title={`${slotLabel(t)}に装着`}
                    >
                      {active ? '装着中' : targets.length > 1 || !single ? SHORT[t] ?? '装着' : '装着'}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
        {visible.length === 0 && <li className="empty">該当するパーツがありません</li>}
      </ul>
    </div>
  );
}
