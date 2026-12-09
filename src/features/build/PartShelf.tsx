import { useState } from 'react';
import { filterParts } from '../../logic/inventory';
import { usePaged } from '../../components/usePaged';
import { fitIssue } from '../../logic/compat';
import { equippedCount, isMultiSlot, slotLabel, slotsForCategory, specSummary } from '../../logic/parts';
import { PART_CATEGORIES, type BuildSlots, type MultiSlotKey, type Part, type PartCategory, type SingleSlotKey } from '../../types';

export type SlotKey = SingleSlotKey | MultiSlotKey;

interface Props {
  parts: Part[];
  slots: BuildSlots;
  onEquip: (part: Part, slot: SlotKey) => void;
  /** 装着中のボタンを押したとき外す。複数スロットは index 番目 */
  onRemove?: (slot: SlotKey, index?: number) => void;
  /** 指定するとそのスロットに付けられるパーツだけを出す */
  targetSlot?: SlotKey | null;
  category: PartCategory | 'all';
  onCategoryChange: (c: PartCategory | 'all') => void;
}

const SHORT: Partial<Record<SlotKey, string>> = {
  frontStays: '前に付ける',
  rearStays: '後ろに付ける',
  frontRollerUpper: '前・上段',
  frontRollerMiddle: '前・中段',
  frontRollerLower: '前・下段',
  rearRollerUpper: '後・上段',
  rearRollerMiddle: '後・中段',
  rearRollerLower: '後・下段',
  others: '追加',
};

export function PartShelf({ parts, slots, onEquip, onRemove, targetSlot, category, onCategoryChange }: Props) {
  const [query, setQuery] = useState('');

  // 装着中のパーツを先に、シャーシに付かないパーツを最後に並べる（それ以外は元の順）
  const chassis = slots.chassis ? parts.find((p) => p.id === slots.chassis) : undefined;
  const rank = (p: Part) => (equippedCount(slots, p.id) > 0 ? 0 : fitIssue(p, chassis) ? 2 : 1);
  const visible = filterParts(parts, { category, query })
    .filter((p) => !targetSlot || slotsForCategory(p.category).includes(targetSlot))
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i)
    .map((x) => x.p);
  const paged = usePaged(visible, `${category}|${query}|${targetSlot ?? ''}`, 50);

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
        {paged.shown.map((p) => {
          const count = equippedCount(slots, p.id);
          const targets = targetSlot ? [targetSlot] : slotsForCategory(p.category);
          const unfit = fitIssue(p, chassis);
          return (
            <li
              key={p.id}
              className={`shelf-item${count > 0 ? ' is-equipped' : ''}${unfit ? ' is-unfit' : ''}`}
              title={unfit ?? specSummary(p)}
            >
              <div className="shelf-main">
                <div className="shelf-name">{p.name}</div>
                {unfit && <div className="shelf-note">このシャーシには付きません</div>}
              </div>
              <div className={`shelf-actions${targets.length > 3 ? ' shelf-actions--grid' : ''}`}>
                {targets.map((t) => {
                  const single = !isMultiSlot(t);
                  const isStay = t === 'frontStays' || t === 'rearStays';
                  const active = single ? slots[t as SingleSlotKey] === p.id : isStay && slots[t].includes(p.id);
                  return (
                    <button
                      key={t}
                      type="button"
                      className={`btn btn--sm ${active ? 'btn--ghost shelf-on' : 'btn--outline'}`}
                      disabled={active ? !onRemove : !!unfit}
                      aria-pressed={active}
                      onClick={() =>
                        active ? onRemove?.(t, single ? undefined : slots[t as MultiSlotKey].indexOf(p.id)) : onEquip(p, t)
                      }
                      title={active ? `${slotLabel(t)}から外す` : `${slotLabel(t)}に装着`}
                    >
                      {active ? (targets.length > 1 ? `✓ ${SHORT[t] ?? '装着中'}` : '装着中') : targets.length > 1 || !single ? SHORT[t] ?? '装着' : '装着'}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
        {visible.length === 0 && <li className="empty">該当するパーツがありません</li>}
        {paged.rest > 0 && (
          <li className="shelf-more">
            <button type="button" className="btn btn--outline btn--sm" onClick={paged.more}>
              さらに表示（残り{paged.rest}件）
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}
