import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { Sheet } from '../../components/Sheet';
import { NumberField } from '../../components/NumberField';
import { DESKTOP_QUERY, useMediaQuery } from '../../components/useMediaQuery';
import { useAppData } from '../../storage/AppDataContext';
import { emptyBuild } from '../../storage/defaults';
import { ACCEL_DISTANCE_M, toMachineSpec, type BuildStats } from '../../logic/build';
import { evaluateBuild } from '../../logic/advisor';
import { CostPanel, GearPanel, LapPanel, RankingPanel, RiskPanel } from './InsightPanels';
import { DEFAULT_ACCEL } from '../../logic/accel';
import { checkMachine, formatLimit, SPEC_META, summarize } from '../../logic/regulation';
import { chassisLayout } from '../../logic/cog';
import { swapChassis } from '../../logic/compat';
import { findTemplate, REGULATION_TEMPLATES } from '../../logic/regulationPresets';
import { chassisFamily, FAMILY_LABEL } from '../../logic/chassisShape';
import { buildScores, SCORE_AXES, weightBreakdown } from '../../logic/score';
import { parseNumberInput } from '../../logic/validation';
import { newId } from '../../logic/id';
import {
  equipPart,
  isMultiSlot,
  MAX_STAY_STACK, ROLLER_TIERS, SIDE_LABEL, TIER_LABEL, rollerKey, rollerIds,
  MULTI_SLOTS,
  SINGLE_SLOTS,
  slotLabel,
  unequip,
} from '../../logic/parts';
import type { DimensionOverrides, MachineBuild, Part, PartCategory } from '../../types';
import { PartShelf, type SlotKey } from './PartShelf';
import { MachineDiagram } from './MachineDiagram';
import { Machine3D } from './Machine3D';
import { StatTile } from './StatTile';
import { AccelChart } from './AccelChart';
import { RadarChart } from './RadarChart';
import { DonutChart } from './DonutChart';

/** 図の見せ方（立体・上から）を覚えておくキー */
const DIAGRAM_VIEW_KEY = 'mini4wd-app/diagramView';

const OFFICIAL_NOTICE = '初期値はタミヤの公認競技会規則を参考にしています。規則は改定されることがあるので、大会の前に最新の規則を確認してください。';

const SLOT_CATEGORY: Record<SlotKey, PartCategory | 'all'> = {
  chassis: 'シャーシ',
  motor: 'モーター',
  gear: 'ギア',
  tire: 'タイヤ',
  battery: '電池',
  frontStays: 'ステー',
  rearStays: 'ステー',
  frontRollerUpper: 'ローラー',
  frontRollerMiddle: 'ローラー',
  frontRollerLower: 'ローラー',
  rearRollerUpper: 'ローラー',
  rearRollerMiddle: 'ローラー',
  rearRollerLower: 'ローラー',
  others: 'all',
};

function OverrideEditor({ build, onChange }: { build: MachineBuild; onChange: (o: DimensionOverrides, extra: number) => void }) {
  const keys = ['lengthMm', 'widthMm', 'heightMm', 'groundClearanceMm'] as const;
  const [draft, setDraft] = useState(() => ({
    ...Object.fromEntries(keys.map((k) => [k, build.overrides[k] === null ? '' : String(build.overrides[k])])),
    extra: String(build.extraWeightG),
  }) as Record<(typeof keys)[number] | 'extra', string>);

  const commit = (next: typeof draft) => {
    setDraft(next);
    const o = {} as DimensionOverrides;
    for (const k of keys) {
      const r = parseNumberInput(next[k]);
      if (r.error) return;
      o[k] = r.value;
    }
    const extra = parseNumberInput(next.extra);
    if (extra.error) return;
    onChange(o, extra.value ?? 0);
  };

  return (
    <details className="add-box">
      <summary>実測値・追加重量</summary>
      <p className="note">空欄なら自動計算します。実際に測った値を入れると、そちらを優先します。</p>
      <div className="spec-grid">
        {keys.map((k) => (
          <NumberField
            key={k}
            label={SPEC_META[k].label}
            unit="mm"
            value={draft[k]}
            placeholder="自動"
            onChange={(v) => commit({ ...draft, [k]: v })}
            compact
          />
        ))}
        <NumberField
          label="追加重量（ネジ等）"
          unit="g"
          value={draft.extra}
          onChange={(v) => commit({ ...draft, extra: v })}
          compact
        />
      </div>
    </details>
  );
}

function SlotList({
  build,
  parts,
  activeSlot,
  onSelect,
  onRemove,
}: {
  build: MachineBuild;
  parts: Part[];
  activeSlot: SlotKey | null;
  onSelect: (k: SlotKey) => void;
  onRemove: (k: SlotKey, index?: number) => void;
}) {
  const byId = new Map(parts.map((p) => [p.id, p]));

  return (
    <ul className="slot-list">
      {SINGLE_SLOTS.map((s) => {
        const p = byId.get(build.slots[s.key] ?? '');
        return (
          <li key={s.key} className={`slot${activeSlot === s.key ? ' is-active' : ''}${p ? '' : ' is-empty'}`}>
            <button type="button" className="slot-main" onClick={() => onSelect(s.key)}>
              <span className="slot-label">{s.label}</span>
              <span className="slot-part">{p ? p.name : '未装着 — タップして選ぶ'}</span>
            </button>
            {p && (
              <button type="button" className="icon-btn slot-remove" aria-label={`${s.label}を外す`} onClick={() => onRemove(s.key)}>
                <Icon name="close" size="1.1em" />
              </button>
            )}
          </li>
        );
      })}
      {(['front', 'rear'] as const).map((side) => {
        const count = rollerIds(build.slots, side).length;
        return (
          <li key={side} className={`slot slot--multi${count ? '' : ' is-empty'}`}>
            <div className="slot-main slot-main--static">
              <span className="slot-label">
                {SIDE_LABEL[side]}ローラー（{count}段・{count * 2}個）
              </span>
            </div>
            {ROLLER_TIERS.map((tier) => {
              const key = rollerKey(side, tier);
              const p = byId.get(build.slots[key] ?? '');
              return (
                <div key={key} className={`slot-sub slot-sub--tier${activeSlot === key ? ' is-active' : ''}${p ? '' : ' is-empty'}`}>
                  <button type="button" className="slot-tier" onClick={() => onSelect(key)}>
                    <span className="slot-tier-label">{TIER_LABEL[tier]}</span>
                    <span className="slot-part">{p ? p.name : tier === 'Middle' ? 'なし（普通は使わない）' : 'なし — タップして選ぶ'}</span>
                  </button>
                  {p && (
                    <button type="button" className="icon-btn slot-remove" aria-label={`${SIDE_LABEL[side]}${TIER_LABEL[tier]}のローラーを外す`} onClick={() => onRemove(key)}>
                      <Icon name="close" size="1.1em" />
                    </button>
                  )}
                </div>
              );
            })}
          </li>
        );
      })}
      {MULTI_SLOTS.map((s) => {
        const ids = build.slots[s.key];
        const isStay = s.key === 'frontStays' || s.key === 'rearStays';
        return (
          <li key={s.key} className={`slot slot--multi${activeSlot === s.key ? ' is-active' : ''}${ids.length ? '' : ' is-empty'}`}>
            <button type="button" className="slot-main" onClick={() => onSelect(s.key)}>
              <span className="slot-label">
                {s.label}
                {isStay && ids.length > 0 && `（${ids.length}/${MAX_STAY_STACK}枚）`}
              </span>
              {ids.length === 0 && <span className="slot-part">なし — タップして追加</span>}
            </button>
            {ids.map((id, i) => {
              const p = byId.get(id);
              return (
                <div key={`${id}-${i}`} className="slot-sub">
                  <span className="slot-part">
                    {isStay && ids.length > 1 ? `${i + 1}枚目：` : ''}
                    {p?.name ?? '（削除されたパーツ）'}
                  </span>
                  <button type="button" className="icon-btn slot-remove" aria-label={`${p?.name ?? 'パーツ'}を外す`} onClick={() => onRemove(s.key, i)}>
                    <Icon name="close" size="1.1em" />
                  </button>
                </div>
              );
            })}
          </li>
        );
      })}
    </ul>
  );
}

function ChassisCaption({ chassis }: { chassis: Part | undefined }) {
  if (!chassis) return null;
  const lay = chassisLayout(chassis);
  const family = chassisFamily(lay.motorPosPct);
  return (
    <p className="chassis-caption">
      <span className={`chassis-chip chassis-chip--${family}`}>{FAMILY_LABEL[family]}</span>
      <span>
        ホイールベース {lay.wheelbaseMm}mm・トレッド {lay.treadFrontMm === lay.treadRearMm ? lay.treadFrontMm : `前${lay.treadFrontMm}/後${lay.treadRearMm}`}mm
        {lay.kitGearRatio !== null && `・標準ギヤ比 ${lay.kitGearRatio}:1`}
      </span>
      {/* メモの2文目が特徴（1文目はモーター配置） */}
      {chassis.memo.split('。')[1] && <span>{chassis.memo.split('。')[1]}</span>}
    </p>
  );
}

function Hub({ children, stats }: { children: React.ReactNode; stats: BuildStats }) {
  return (
    <div className="hub">
      <svg className="hub-rings" viewBox="0 0 400 400" aria-hidden>
        <g className="ring ring--1">
          <circle cx="200" cy="200" r="188" strokeDasharray="4 10" />
        </g>
        <g className="ring ring--2">
          <circle cx="200" cy="200" r="170" strokeDasharray="120 40 20 40" />
        </g>
        <g className="ring ring--3">
          <circle cx="200" cy="200" r="152" strokeDasharray="2 6" />
          <circle cx="200" cy="48" r="4" className="ring-dot" />
        </g>
      </svg>
      <div className="hub-content">{children}</div>
      <div className="hub-readout">
        <span>{stats.topSpeedKmh === null ? '—' : stats.topSpeedKmh.toFixed(1)}</span>
        <small>km/h</small>
      </div>
    </div>
  );
}

export function BuildScreen() {
  const { data, update } = useAppData();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [activeSlot, setActiveSlot] = useState<SlotKey | null>(null);
  const [shelfCategory, setShelfCategory] = useState<PartCategory | 'all'>('all');
  const [sheetSlot, setSheetSlot] = useState<SlotKey | null>(null);

  const build = data.builds.find((b) => b.id === data.editingBuildId) ?? data.builds[0];
  const baseBuild = data.baseBuildId && data.baseBuildId !== build.id ? data.builds.find((b) => b.id === data.baseBuildId) ?? null : null;
  const regSet = data.regulationSets.find((s) => s.id === data.activeRegulationSetId) ?? data.regulationSets[0];

  const evaluation = useMemo(() => evaluateBuild(build, data.parts, data.course), [build, data.parts, data.course]);
  const baseEvaluation = useMemo(
    () => (baseBuild ? evaluateBuild(baseBuild, data.parts, data.course) : null),
    [baseBuild, data.parts, data.course],
  );
  const stats = evaluation.stats;
  const baseStats = baseEvaluation?.stats ?? null;
  const checks = checkMachine(toMachineSpec(stats), regSet);
  const templatesToAdd = REGULATION_TEMPLATES.filter((t) => !data.regulationSets.some((s) => s.name === t.name));
  /** 登録済みのセットを選ぶ。テンプレートを選んだらセットを作って選ぶ */
  const selectRegulation = (value: string) => {
    const t = value.startsWith('template:') ? findTemplate(value.slice('template:'.length)) : undefined;
    if (t) {
      const set = t.create(data.parts);
      update((d) => ({ ...d, regulationSets: [...d.regulationSets, set], activeRegulationSetId: set.id }));
    } else update((d) => ({ ...d, activeRegulationSetId: value }));
  };
  const regTemplate = findTemplate(regSet.name);
  const checkSum = summarize(checks);
  const scores = buildScores(stats);
  const baseScores = baseStats ? buildScores(baseStats) : null;
  const chassisList = data.parts.filter((p) => p.category === 'シャーシ');
  const breakdown = weightBreakdown(build, data.parts);

  const setBuild = (fn: (b: MachineBuild) => MachineBuild) =>
    update((d) => ({ ...d, builds: d.builds.map((b) => (b.id === build.id ? fn(b) : b)) }));

  const onEquip = (part: Part, slot: SlotKey) => {
    // シャーシを替えたら、付かなくなるモーター・ギヤは付くものに自動で付け替える
    setBuild((b) => ({ ...b, slots: slot === 'chassis' ? swapChassis(b.slots, part.id, data.parts) : equipPart(b.slots, slot, part.id) }));
    if (!isMultiSlot(slot)) setSheetSlot(null);
  };
  const onRemove = (slot: SlotKey, index?: number) => setBuild((b) => ({ ...b, slots: unequip(b.slots, slot, index) }));
  const [diagramView, setDiagramView] = useState<'3d' | 'top'>(() => (localStorage.getItem(DIAGRAM_VIEW_KEY) === 'top' ? 'top' : '3d'));
  const changeDiagramView = (v: '3d' | 'top') => {
    setDiagramView(v);
    try {
      localStorage.setItem(DIAGRAM_VIEW_KEY, v);
    } catch {
      // 保存できなくても表示は切り替える
    }
  };
  const selectSlot = (slot: SlotKey) => {
    setActiveSlot(slot);
    if (isDesktop) setShelfCategory(SLOT_CATEGORY[slot]);
    else setSheetSlot(slot);
  };

  const addBuild = (copy: boolean) => {
    const name = window.prompt('新しい構成の名前', copy ? `${build.name}のコピー` : `構成${data.builds.length + 1}`);
    if (!name?.trim()) return;
    const nb: MachineBuild = copy ? { ...structuredClone(build), id: newId(), name: name.trim() } : emptyBuild(name.trim());
    update((d) => ({
      ...d,
      builds: [...d.builds, nb],
      editingBuildId: nb.id,
      // 複製したら元の構成を比較ベースにする
      baseBuildId: copy ? build.id : d.baseBuildId,
    }));
  };
  const renameBuild = () => {
    const name = window.prompt('構成の名前', build.name);
    if (name?.trim()) setBuild((b) => ({ ...b, name: name.trim() }));
  };
  const deleteBuild = () => {
    if (data.builds.length <= 1 || !window.confirm(`構成「${build.name}」を削除しますか？`)) return;
    update((d) => {
      const rest = d.builds.filter((b) => b.id !== build.id);
      return {
        ...d,
        builds: rest,
        editingBuildId: rest[0].id,
        baseBuildId: d.baseBuildId === build.id || d.baseBuildId === rest[0].id ? null : d.baseBuildId,
      };
    });
  };

  const shelf = (
    <PartShelf
      parts={data.parts}
      slots={build.slots}
      onEquip={onEquip}
      category={shelfCategory}
      onCategoryChange={(c) => {
        setShelfCategory(c);
        setActiveSlot(null);
      }}
    />
  );

  const b = baseStats;
  return (
    <div className="screen lab">
      <header className="lab-header">
        <div className="lab-title">
          <span className="lab-kicker">BUILD</span>
          <h1>マシン試作</h1>
        </div>
        <div className="lab-selectors">
          <label className="field field--inline">
            <span>試作する構成</span>
            <select value={build.id} onChange={(e) => update((d) => ({ ...d, editingBuildId: e.target.value }))}>
              {data.builds.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field field--inline">
            <span>比べるベース</span>
            <select
              value={baseBuild?.id ?? ''}
              onChange={(e) => update((d) => ({ ...d, baseBuildId: e.target.value || null }))}
            >
              <option value="">比較しない</option>
              {data.builds
                .filter((x) => x.id !== build.id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          <div className="row-gap row-wrap">
            <button type="button" className="btn btn--sm btn--outline" onClick={() => addBuild(true)}>
              <Icon name="content_copy" size="1.1em" />
              複製して試す
            </button>
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => addBuild(false)}>
              <Icon name="add" size="1.1em" />
              新規
            </button>
            <button type="button" className="btn btn--sm btn--ghost" onClick={renameBuild}>
              <Icon name="edit" size="1.1em" />
              名前変更
            </button>
            <button type="button" className="btn btn--sm btn--ghost btn--danger" onClick={deleteBuild} disabled={data.builds.length <= 1}>
              <Icon name="delete" size="1.1em" />
              削除
            </button>
          </div>
        </div>
      </header>

      <div className="dash">
        {isDesktop && (
          <Panel title="パーツ棚" className="dash-shelf lab-shelf">
            {shelf}
          </Panel>
        )}

          <Panel
            title={build.name}
            className="dash-diagram"
            right={
              <select
                className="select-sm"
                aria-label="シャーシの種類"
                value={build.slots.chassis ?? ''}
                onChange={(e) => setBuild((x) => ({ ...x, slots: swapChassis(x.slots, e.target.value || null, data.parts) }))}
              >
                <option value="">シャーシを選ぶ</option>
                {chassisList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            }
          >
            <div className="seg diagram-tabs" role="tablist" aria-label="図の見せ方">
              {(
                [
                  ['3d', '立体（回転）'],
                  ['top', '上から'],
                ] as const
              ).map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={diagramView === k} className={`chip chip--sm${diagramView === k ? ' is-active' : ''}`} onClick={() => changeDiagramView(k)}>
                  {label}
                </button>
              ))}
            </div>
            {diagramView === '3d' ? (
              <Machine3D
                build={build}
                parts={data.parts}
                stats={stats}
                maxWidthMm={regSet.limits.widthMm.max}
                onSlotClick={selectSlot}
                activeSlot={activeSlot}
                cog={evaluation.cog}
              />
            ) : (
              <Hub stats={stats}>
                <MachineDiagram
                  build={build}
                  parts={data.parts}
                  stats={stats}
                  maxWidthMm={regSet.limits.widthMm.max}
                  maxLengthMm={regSet.limits.lengthMm.max}
                  onSlotClick={selectSlot}
                  activeSlot={activeSlot}
                  cog={evaluation.cog}
                />
              </Hub>
            )}
            <ChassisCaption chassis={data.parts.find((p) => p.id === build.slots.chassis)} />
          </Panel>
          <Panel title="装着パーツ" className="dash-slots">
            <SlotList build={build} parts={data.parts} activeSlot={activeSlot} onSelect={selectSlot} onRemove={onRemove} />
            <OverrideEditor
              key={build.id}
              build={build}
              onChange={(overrides, extraWeightG) => setBuild((x) => ({ ...x, overrides, extraWeightG }))}
            />
          </Panel>

          <Panel title="性能" className="dash-stats">
            <div className="stat-grid">
              <StatTile label="理論最高速" value={stats.topSpeedKmh} unit="km/h" base={b?.topSpeedKmh} better="up" accent />
              <StatTile
                label={`${ACCEL_DISTANCE_M}m 到達（目安）`}
                value={stats.accel?.timeToDistance ?? null}
                unit="秒"
                digits={2}
                base={b?.accel?.timeToDistance}
                better="down"
                accent
              />
              <StatTile
                label={`レースタイム（${data.course.laneCount}周・目安）`}
                value={evaluation.lap?.raceTime ?? null}
                unit="秒"
                digits={2}
                base={baseEvaluation ? baseEvaluation.lap?.raceTime ?? null : undefined}
                better="down"
                accent
              />
              <StatTile label="総重量" value={stats.weightG > 0 ? stats.weightG : null} unit="g" base={b ? b.weightG : null} better="down" />
              <StatTile label="コーナー" value={stats.corner} unit="/100" digits={0} base={b?.corner} better="up" />
              <StatTile label="安定性" value={stats.stability} unit="/100" digits={0} base={b?.stability} better="up" />
              <StatTile label="全幅" value={stats.dims.widthMm.value} unit="mm" base={b?.dims.widthMm.value} />
              <StatTile label="ローラー" value={stats.rollerCount} unit="個" digits={0} base={b?.rollerCount} />
            </div>
            {stats.accel?.slipAtStart && !stats.accel.cannotStart && (
              <p className="note">発進時はタイヤのグリップが足りず空転する計算です（グリップの高いタイヤや重量で改善）。</p>
            )}
            {stats.accel?.cannotStart && <p className="banner banner--error">駆動力が抵抗に負けて発進できない計算です（トルク・重量を確認してください）。</p>}
            {stats.warnings.length > 0 && (
              <ul className="warn-list">
                {stats.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="加速シミュレーション（目安）" className="dash-accel">
            <AccelChart
              distanceM={ACCEL_DISTANCE_M}
              series={[
                ...(baseBuild && b ? [{ label: baseBuild.name, result: b.accel, className: 's-base' }] : []),
                { label: build.name, result: stats.accel, className: 's-main' },
              ]}
            />
            <dl className="factor-list">
              <div>
                <dt>駆動効率</dt>
                <dd>{Math.round(stats.factors.efficiency * 100)}%</dd>
              </div>
              <div>
                <dt>転がり抵抗</dt>
                <dd>{Math.round((stats.factors.rollingResistance / DEFAULT_ACCEL.rollingResistance) * 100)}%</dd>
              </div>
              <div>
                <dt>空気抵抗</dt>
                <dd>{Math.round((stats.factors.dragArea / DEFAULT_ACCEL.dragArea) * 100)}%</dd>
              </div>
              <div>
                <dt>グリップ</dt>
                <dd>{stats.factors.grip === null ? '—' : `μ ${stats.factors.grip}`}</dd>
              </div>
            </dl>
            <p className="note">
              モーター・ギア比・タイヤ・重量・電池に加え、シャーシとベアリングの駆動効率、タイヤの転がり抵抗とグリップ、ボディの空気抵抗を反映した直線
              {ACCEL_DISTANCE_M}mの理論値です。コースの起伏は含みません。
            </p>
          </Panel>

            <Panel title="バランス" className="dash-radar">
              <RadarChart
                axes={[...SCORE_AXES]}
                series={[
                  ...(baseScores && baseBuild ? [{ label: baseBuild.name, values: baseScores, className: 's-base' }] : []),
                  { label: build.name, values: scores, className: 's-main' },
                ]}
              />
            </Panel>
            <Panel title="重量内訳" className="dash-weight">
              {breakdown.length > 0 ? (
                <DonutChart items={breakdown} unit="g" center={`${stats.weightG}g`} />
              ) : (
                <p className="note">重量のわかるパーツが装着されていません。</p>
              )}
            </Panel>

          <Panel
            title="車検"
            className="dash-check"
            right={
              <select
                className="select-sm"
                aria-label="使用するレギュレーション"
                value={regSet.id}
                onChange={(e) => selectRegulation(e.target.value)}
              >
                <optgroup label="登録済み">
                  {data.regulationSets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </optgroup>
                {templatesToAdd.length > 0 && (
                  <optgroup label="テンプレートから追加">
                    {templatesToAdd.map((t) => (
                      <option key={t.name} value={`template:${t.name}`}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            }
          >
            {regTemplate && <p className="reg-desc">{regTemplate.description}</p>}
            <div className={`summary summary--${checkSum.ng > 0 ? 'ng' : checkSum.allOk ? 'ok' : 'pending'}`}>
              {checkSum.ng > 0 ? `NG ${checkSum.ng}件` : checkSum.allOk ? 'すべてOK' : `${checkSum.pending}項目が不明`}
              <span className="summary-sub">
                OK {checkSum.ok} / NG {checkSum.ng} / 不明 {checkSum.pending}
              </span>
            </div>
            <ul className="check-list check-list--compact">
              {checks.map((r) => (
                <li key={r.key} className={`check-item check-item--${r.status}`}>
                  <span className={`badge badge--${r.status}`}>{r.status === 'ok' ? 'OK' : r.status === 'ng' ? 'NG' : '不明'}</span>
                  <div className="check-main">
                    <div className="check-label">
                      {r.label}
                      <span className="check-value">{r.value ? `${r.value}${r.unit ?? ''}` : '—'}</span>
                    </div>
                    <div className="check-limit">
                      規定：
                      {r.key === 'motor' || r.key === 'battery'
                        ? '使用可能リスト'
                        : r.key === 'fit'
                          ? 'モーター・ギヤの軸がシャーシに合うこと'
                          : formatLimit(regSet.limits[r.key], SPEC_META[r.key].unit)}
                    </div>
                    {r.status !== 'ok' && r.reason && <div className="check-reason">{r.reason}</div>}
                  </div>
                  {r.status === 'ng' && r.excess !== undefined && (
                    <span className="excess">
                      {r.excess > 0 ? '+' : ''}
                      {r.excess}
                      {r.unit}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <p className="note">
              <Icon name="warning" size="1.1em" /> {OFFICIAL_NOTICE}
            </p>
          </Panel>

          <LapPanel
            evaluation={evaluation}
            base={baseEvaluation}
            course={data.course}
            onCourseChange={(course) => update((d) => ({ ...d, course }))}
          />
          <RiskPanel evaluation={evaluation} course={data.course} />
          <GearPanel
            build={build}
            parts={data.parts}
            course={data.course}
            onUseGear={(id) => setBuild((x) => ({ ...x, slots: { ...x.slots, gear: id } }))}
          />
          <RankingPanel
            build={build}
            parts={data.parts}
            course={data.course}
            reg={regSet}
            onApply={(slots) => setBuild((x) => ({ ...x, slots }))}
          />
          <CostPanel build={build} base={baseBuild} parts={data.parts} evaluation={evaluation} />
      </div>

      {!isDesktop && sheetSlot && (
        <Sheet title={`${slotLabel(sheetSlot)}を選ぶ`} onClose={() => setSheetSlot(null)}>
          <PartShelf
            parts={data.parts}
            slots={build.slots}
            onEquip={onEquip}
            targetSlot={sheetSlot === 'others' ? null : sheetSlot}
            category={sheetSlot === 'others' ? shelfCategory : SLOT_CATEGORY[sheetSlot]}
            onCategoryChange={setShelfCategory}
          />
        </Sheet>
      )}
    </div>
  );
}
