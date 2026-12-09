import { useMemo, useState } from 'react';
import { Panel } from '../../components/Panel';
import { NumberField } from '../../components/NumberField';
import { Icon } from '../../components/Icon';
import {
  adviseGear,
  planModification,
  rankEffects,
  sortEffects,
  type Evaluation,
  type RankMetric,
} from '../../logic/advisor';
import { describeCogX } from '../../logic/cog';
import { cloneCourse, COURSE_LIMITS, COURSE_PRESETS, validCourse, type Risk } from '../../logic/course';
import { formatYen } from '../../logic/inventory';
import { parseNumberInput } from '../../logic/validation';
import type { BuildSlots, Course, MachineBuild, Part, RegulationSet } from '../../types';

const sec = (t: number | null | undefined, digits = 2) => (t === null || t === undefined ? '—' : `${t.toFixed(digits)}秒`);
const signed = (v: number, digits = 2, unit = '') => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(digits)}${unit}`;

// ---------- コース・1周タイム ----------
const COURSE_FIELDS: { key: keyof typeof COURSE_LIMITS; label: string; unit: string; integer?: boolean }[] = [
  { key: 'lengthM', label: '1周の長さ（1レーン）', unit: 'm' },
  { key: 'laneCount', label: 'レーン数', unit: 'レーン', integer: true },
  { key: 'straightPct', label: '直線の割合', unit: '%', integer: true },
  { key: 'cornerCount', label: 'コーナーの数', unit: '個', integer: true },
  { key: 'jumpCount', label: 'ジャンプの数', unit: '個', integer: true },
  { key: 'jumpAngleDeg', label: 'ジャンプ台の角度', unit: '度' },
];

export function CourseEditor({ course, onChange }: { course: Course; onChange: (c: Course) => void }) {
  const [text, setText] = useState<Record<string, string>>(() =>
    Object.fromEntries(COURSE_FIELDS.map((f) => [f.key, String(course[f.key])])),
  );
  const set = (key: string, v: string) => {
    const next = { ...text, [key]: v };
    setText(next);
    const values = { ...course, name: 'カスタム' } as Course;
    for (const f of COURSE_FIELDS) {
      const r = parseNumberInput(next[f.key] ?? '', { integer: f.integer, min: COURSE_LIMITS[f.key].min, max: COURSE_LIMITS[f.key].max });
      if (r.value === null || r.error) return;
      (values as unknown as Record<string, number>)[f.key] = r.value;
    }
    if (validCourse(values)) onChange(values);
  };
  return (
    <div className="spec-grid course-grid">
      {COURSE_FIELDS.map((f) => (
        <NumberField
          key={f.key}
          compact
          label={f.label}
          unit={f.unit}
          value={text[f.key] ?? ''}
          options={{ integer: f.integer, min: COURSE_LIMITS[f.key].min, max: COURSE_LIMITS[f.key].max }}
          onChange={(v) => set(f.key, v)}
        />
      ))}
    </div>
  );
}

export function LapPanel({
  evaluation,
  base,
  course,
  onCourseChange,
}: {
  evaluation: Evaluation;
  base: Evaluation | null;
  course: Course;
  onCourseChange: (c: Course) => void;
}) {
  const lap = evaluation.lap;
  const presetIndex = COURSE_PRESETS.findIndex((p) => p.name === course.name);
  const d = lap && base?.lap ? lap.raceTime - base.lap.raceTime : null;
  return (
    <Panel
      title="レースタイム（目安）"
      className="dash-lap"
      right={
        <select
          className="select-sm"
          aria-label="コース"
          value={presetIndex >= 0 ? String(presetIndex) : 'custom'}
          onChange={(e) => e.target.value !== 'custom' && onCourseChange(cloneCourse(COURSE_PRESETS[Number(e.target.value)]))}
        >
          {COURSE_PRESETS.map((p, i) => (
            <option key={p.name} value={i}>
              {p.name}
            </option>
          ))}
          {presetIndex < 0 && <option value="custom">カスタム</option>}
        </select>
      }
    >
      {lap ? (
        <>
          <div className="lap-main">
            <span className="lap-time">{lap.raceTime.toFixed(2)}</span>
            <span className="lap-unit">
              秒（{course.laneCount}周・{(course.lengthM * course.laneCount).toFixed(course.lengthM * course.laneCount < 30 ? 1 : 0)}m）
            </span>
            {d !== null && (
              <span className={`lap-diff ${Math.abs(d) < 0.005 ? '' : d < 0 ? 'diff--good' : 'diff--bad'}`}>
                {Math.abs(d) < 0.005 ? '±0' : signed(d)}（ベース {base!.lap!.raceTime.toFixed(2)}）
              </span>
            )}
          </div>
          <p className="lap-sub">
            1周 {sec(lap.lapTime)}（スタート直後の1周目 {sec(lap.firstLapTime)}）・走行中の{course.laneCount}周{' '}
            {sec(lap.lapTime * course.laneCount)}
          </p>
          <div className="lap-bar" aria-hidden>
            <span className="lap-bar-straight" style={{ flexGrow: lap.straightTime }} />
            <span className="lap-bar-corner" style={{ flexGrow: lap.cornerTime }} />
          </div>
          <dl className="factor-list">
            <div>
              <dt>直線</dt>
              <dd>{sec(lap.straightTime)}</dd>
            </div>
            <div>
              <dt>コーナー</dt>
              <dd>{sec(lap.cornerTime)}</dd>
            </div>
            <div>
              <dt>最高速</dt>
              <dd>{(lap.maxSpeed * 3.6).toFixed(1)}km/h</dd>
            </div>
            <div>
              <dt>平均</dt>
              <dd>{(lap.avgSpeed * 3.6).toFixed(1)}km/h</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="note">モーター・ギヤ・タイヤ・電池を付けると計算できます。</p>
      )}
      <details className="add-box">
        <summary>
          コースを設定（{course.laneCount}レーン・1周{course.lengthM}m・コーナー{course.cornerCount}・ジャンプ{course.jumpCount}）
        </summary>
        <CourseEditor key={JSON.stringify(course)} course={course} onChange={onCourseChange} />
      </details>
      <p className="note">直線は加速の計算、コーナーはローラーの摩擦による減速、ジャンプは着地での失速から見積もった目安です。坂やレーンチェンジは含みません。レースはスタートから全レーンを1周ずつ（5レーンなら5周）走ったタイムです。</p>
    </Panel>
  );
}

// ---------- 危険度・重心 ----------
function RiskMeter({ label, risk }: { label: string; risk: Risk | null }) {
  return (
    <div className="risk">
      <div className="risk-head">
        <span>{label}</span>
        {risk ? <span className={`risk-level risk-level--${risk.level}`}>{risk.level}</span> : <span className="muted">—</span>}
      </div>
      <div className="risk-track" aria-hidden>
        <span className={`risk-fill risk-fill--${risk?.level ?? 'none'}`} style={{ width: `${risk?.score ?? 0}%` }} />
      </div>
      {risk && risk.reasons.length > 0 && (
        <ul className="risk-reasons">
          {risk.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function RiskPanel({ evaluation, course }: { evaluation: Evaluation; course: Course }) {
  const cog = evaluation.cog;
  return (
    <Panel title="危険度・重心" className="dash-risk">
      <RiskMeter label="ジャンプでの飛びすぎ" risk={evaluation.jump} />
      {course.jumpCount === 0 && <p className="note">コースにジャンプがありません。</p>}
      <RiskMeter label="コーナーでのコースアウト" risk={evaluation.courseOut} />
      <div className="cog-box">
        <div className="cog-gauge" aria-hidden>
          <span className="cog-axle">前軸</span>
          <span className="cog-track">
            {cog && <span className="cog-dot" style={{ left: `${Math.max(0, Math.min(100, cog.xPct))}%` }} />}
          </span>
          <span className="cog-axle">後軸</span>
        </div>
        <p className="cog-text">
          重心：
          {cog ? (
            <>
              <strong>{describeCogX(cog.xPct)}</strong>（前軸から {cog.xPct}%）・高さ <strong>{cog.heightMm}mm</strong>
            </>
          ) : (
            '重量のわかるパーツがありません'
          )}
        </p>
      </div>
      <p className="note">速度・安定性・重心の高さ・重さから出した目安です（0〜34 低 / 35〜64 中 / 65〜 高）。</p>
    </Panel>
  );
}

// ---------- ギヤ比の最適値 ----------
export function GearPanel({
  build,
  parts,
  course,
  onUseGear,
}: {
  build: MachineBuild;
  parts: Part[];
  course: Course;
  onUseGear: (id: string) => void;
}) {
  const advice = useMemo(() => adviseGear(build, parts, course), [build, parts, course]);
  const current = advice.options.find((o) => o.current) ?? null;
  return (
    <Panel title="ギヤ比の最適値" className="dash-gear">
      {advice.options.length === 0 ? (
        <p className="note">ギヤが登録されていません。</p>
      ) : advice.best === null ? (
        <p className="note">モーター・タイヤ・電池を付けると計算できます。</p>
      ) : (
        <>
          <p className="gear-best">
            このコースでは <strong>{advice.best.part.name}</strong> が最速
            {current && current.part.id !== advice.best.part.id && current.lapTime !== null && (
              <span className="diff--good">（今より {(current.lapTime - advice.best.lapTime!).toFixed(2)}秒 速い）</span>
            )}
            {current?.part.id === advice.best.part.id && <span className="muted">（装着中）</span>}
          </p>
          <table className="gear-table">
            <thead>
              <tr>
                <th>ギヤ</th>
                <th>1周</th>
                <th>20m</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {advice.options.map((o) => (
                <tr key={o.part.id} className={`${o.part.id === advice.best!.part.id ? 'is-best' : ''}${o.current ? ' is-current' : ''}`}>
                  <td>{o.ratio}:1</td>
                  <td>{sec(o.lapTime)}</td>
                  <td>{sec(o.time20)}</td>
                  <td>
                    {o.current ? (
                      <span className="muted small">装着中</span>
                    ) : (
                      <button type="button" className="btn btn--sm btn--outline" onClick={() => onUseGear(o.part.id)}>
                        試す
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {advice.idealRatio !== null && (
            <p className="note">
              {advice.idealRatio <= 3
                ? `理論上はギヤ比 3.0:1 より低いほど速い計算です（3.0:1 で 1周 ${sec(advice.idealLapTime)}）。モーターのトルクに余裕があります。`
                : `理論上の最適ギヤ比は ${advice.idealRatio.toFixed(2)}:1（1周 ${sec(advice.idealLapTime)}）です。`}
            </p>
          )}
        </>
      )}
    </Panel>
  );
}

// ---------- パーツごとの効果ランキング ----------
const METRICS: { id: RankMetric; label: string }[] = [
  { id: 'lap', label: 'タイム' },
  { id: 'corner', label: 'コーナー' },
  { id: 'stability', label: '安定性' },
];

export function RankingPanel({
  build,
  parts,
  course,
  reg,
  onApply,
}: {
  build: MachineBuild;
  parts: Part[];
  course: Course;
  reg: RegulationSet;
  onApply: (slots: BuildSlots) => void;
}) {
  const [metric, setMetric] = useState<RankMetric>('lap');
  const [showAll, setShowAll] = useState(false);
  const all = useMemo(() => rankEffects(build, parts, course, reg), [build, parts, course, reg]);
  const sorted = sortEffects(all, metric);
  const shown = showAll ? sorted : sorted.slice(0, 8);
  return (
    <Panel
      title="効果ランキング"
      className="dash-rank"
      right={
        <div className="segmented segmented--sm" role="radiogroup" aria-label="並べ替えの基準">
          {METRICS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={metric === m.id}
              className={`segment${metric === m.id ? ' is-active' : ''}`}
              onClick={() => setMetric(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
      }
    >
      <p className="note">今の構成からパーツを1つ替える・足したときに、{METRICS.find((m) => m.id === metric)!.label}が良くなる順です。</p>
      {shown.length === 0 ? (
        <p className="note">良くなるパーツはありません（または計算に必要なパーツが未装着です）。</p>
      ) : (
        <ol className="rank-list">
          {shown.map((c, i) => (
            <li key={c.part.id} className="rank-item">
              <span className="rank-no">{i + 1}</span>
              <div className="rank-main">
                <div className="rank-name">
                  {c.part.name}
                  <span className="tag-plain">
                    {c.part.category}を{c.action}
                  </span>
                  {c.regulationNg && <span className="badge badge--ng">車検NG</span>}
                </div>
                <div className="rank-effects">
                  {c.dLap !== null && Math.abs(c.dLap) >= 0.005 && (
                    <span className={c.dLap < 0 ? 'diff--good' : 'diff--bad'}>1周 {signed(c.dLap, 2, '秒')}</span>
                  )}
                  {c.dCorner !== null && Math.abs(c.dCorner) >= 0.5 && (
                    <span className={c.dCorner > 0 ? 'diff--good' : 'diff--bad'}>コーナー {signed(c.dCorner, 0)}</span>
                  )}
                  {Math.abs(c.dStability) >= 0.5 && (
                    <span className={c.dStability > 0 ? 'diff--good' : 'diff--bad'}>安定性 {signed(c.dStability, 0)}</span>
                  )}
                  {Math.abs(c.dWeight) >= 0.05 && <span className="muted">{signed(c.dWeight, 1, 'g')}</span>}
                </div>
              </div>
              <button type="button" className="btn btn--sm btn--outline" onClick={() => onApply(c.slots)}>
                試す
              </button>
            </li>
          ))}
        </ol>
      )}
      {sorted.length > 8 && (
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowAll(!showAll)}>
          {showAll ? '上位だけ表示' : `すべて表示（${sorted.length}件）`}
        </button>
      )}
    </Panel>
  );
}

// ---------- 改造の手間・費用 ----------
const STARS = ['', '★☆☆ 手軽', '★★☆ ふつう', '★★★ 大がかり'];

export function CostPanel({
  build,
  base,
  parts,
  evaluation,
}: {
  build: MachineBuild;
  base: MachineBuild | null;
  parts: Part[];
  evaluation: Evaluation;
}) {
  const plan = planModification(build, base, parts);
  const stats = evaluation.stats;
  return (
    <Panel title="改造の手間・費用" className="dash-cost">
      <div className="cost-summary">
        <div>
          <span className="muted small">{base ? `「${base.name}」からの改造` : 'ゼロから組む場合'}</span>
          <strong>{formatYen(plan.cost)}</strong>
          <span className="muted small">
            作業 約{plan.minutes}分 ・ {STARS[plan.effort]}
          </span>
        </div>
        <div>
          <span className="muted small">この構成のパーツ代（合計）</span>
          <strong>{formatYen(stats.cost)}</strong>
          {stats.unpriced > 0 && <span className="warn-text small">単価未入力 {stats.unpriced}種類を除く</span>}
        </div>
      </div>
      {plan.changes.length === 0 ? (
        <p className="note">{base ? 'ベースと同じ構成です。' : 'パーツが装着されていません。'}</p>
      ) : (
        <ul className="change-list">
          {plan.changes.map((c, i) => (
            <li key={i}>
              <span className="tag-plain">{c.category}</span>
              <span className="change-text">
                {c.from && c.to ? (
                  <>
                    {c.from} <Icon name="arrow_back_ios_new" size="0.8em" className="change-arrow" /> {c.to}
                  </>
                ) : c.to ? (
                  <>＋ {c.to}</>
                ) : (
                  <>− {c.from}</>
                )}
                {c.qty > 1 && ` ×${c.qty}`}
              </span>
              <span className="muted small change-meta">
                {c.minutes}分{c.to && ` / ${c.cost === null ? '単価未入力' : formatYen(c.cost)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {plan.unpriced > 0 && <p className="note">単価未入力のパーツ {plan.unpriced}件は費用に含まれていません。</p>}
      <p className="note">作業時間はカテゴリごとの目安（シャーシ60分・ステー20分・モーター5分など）です。</p>
    </Panel>
  );
}
