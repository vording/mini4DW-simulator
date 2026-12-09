import { useMemo, useState } from 'react';
import { Panel } from '../../components/Panel';
import { Stepper } from '../../components/Stepper';
import { Icon } from '../../components/Icon';
import { useAppData } from '../../storage/AppDataContext';
import { adviseForCourse, applyAdvice, type Advice } from '../../logic/courseAdvice';
import { cloneCourse, COURSE_PRESETS } from '../../logic/course';
import { changeSection, DEMAND_LABEL, LEVEL_LABEL, MAX_SECTION_COUNT, SECTION_BY_ID, SECTION_TYPES, withSections } from '../../logic/sections';
import { BUILTIN_KNOWLEDGE } from '../../data/knowledge';
import { newId } from '../../logic/id';
import { CourseEditor } from '../build/InsightPanels';
import type { Course, Demand, KnowledgeNote, MachineBuild, SectionId } from '../../types';

const PRIORITY_LABEL = { 3: 'まずやる', 2: 'おすすめ', 1: '余裕があれば' } as const;
const DEMANDS: Demand[] = ['brake', 'landing', 'hold', 'corner', 'topSpeed', 'accel'];
const signed = (v: number, digits = 2, unit = '') => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(digits)}${unit}`;

function KnowledgeItem({ note, onDelete }: { note: KnowledgeNote; onDelete?: () => void }) {
  return (
    <details className="kn-item">
      <summary>
        <span className="kn-title">{note.title}</span>
        {!note.builtin && <span className="tag-plain">自分のメモ</span>}
        {note.sections.length === 0 ? (
          <span className="tag-plain tag-plain--dim">全般</span>
        ) : (
          note.sections.map((s) => (
            <span key={s} className="tag-plain tag-plain--dim">
              {SECTION_BY_ID[s].name}
            </span>
          ))
        )}
      </summary>
      {note.body && <p className="kn-body">{note.body}</p>}
      {note.sources.length > 0 && (
        <ul className="kn-sources">
          {note.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.label || s.url}
              </a>
            </li>
          ))}
        </ul>
      )}
      {onDelete && (
        <button type="button" className="btn btn--ghost btn--sm btn--danger" onClick={onDelete}>
          <Icon name="delete" size="1.1em" />
          このメモを削除
        </button>
      )}
    </details>
  );
}

function AdviceCard({
  advice,
  checked,
  onCheck,
  onApply,
  race,
}: {
  advice: Advice;
  checked: boolean;
  onCheck: (v: boolean) => void;
  onApply: () => void;
  race: number | null;
}) {
  const e = advice.effect;
  return (
    <li className={`advice advice--p${advice.priority}`}>
      <div className="advice-head">
        {advice.change && (
          <input type="checkbox" checked={checked} onChange={(ev) => onCheck(ev.target.checked)} aria-label={`${advice.title}をまとめて反映する`} />
        )}
        <span className={`advice-priority advice-priority--${advice.priority}`}>{PRIORITY_LABEL[advice.priority]}</span>
        <span className="tag-plain tag-plain--dim">{DEMAND_LABEL[advice.demand]}</span>
        {e?.regulationNg && <span className="badge badge--ng">車検NG</span>}
      </div>
      <div className="advice-title">{advice.title}</div>
      <p className="advice-reason">{advice.reason}</p>
      {e && (
        <div className="rank-effects">
          {e.dRace !== null && Math.abs(e.dRace) >= 0.005 && (
            <span className={e.dRace < 0 ? 'diff--good' : 'diff--bad'}>
              レース {signed(e.dRace, 2, '秒')}
              {race !== null && <small>（{(race + e.dRace).toFixed(2)}秒）</small>}
            </span>
          )}
          {Math.abs(e.dStability) >= 0.5 && <span className={e.dStability > 0 ? 'diff--good' : 'diff--bad'}>安定性 {signed(e.dStability, 0)}</span>}
          {e.dCorner !== null && Math.abs(e.dCorner) >= 0.5 && (
            <span className={e.dCorner > 0 ? 'diff--good' : 'diff--bad'}>コーナー {signed(e.dCorner, 0)}</span>
          )}
          {e.jumpRisk !== null && <span className="muted">飛びすぎ {Math.round(e.jumpRisk)}</span>}
          {e.courseOutRisk !== null && <span className="muted">コースアウト {Math.round(e.courseOutRisk)}</span>}
          {Math.abs(e.dWeight) >= 0.05 && <span className="muted">{signed(e.dWeight, 1, 'g')}</span>}
        </div>
      )}
      {advice.tips.length > 0 && (
        <ul className="advice-tips">
          {advice.tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {advice.knowledge.length > 0 && (
        <div className="advice-kn">
          <span className="advice-kn-label">根拠・参考</span>
          {advice.knowledge.map((n) => (
            <KnowledgeItem key={n.id} note={n} />
          ))}
        </div>
      )}
      {advice.change && (
        <div className="advice-actions">
          <button type="button" className="btn btn--sm btn--outline" onClick={onApply}>
            この構成に反映
          </button>
        </div>
      )}
    </li>
  );
}

function SectionEditor({ course, onChange }: { course: Course; onChange: (c: Course) => void }) {
  const count = (id: SectionId) => course.sections.find((s) => s.type === id)?.count ?? 0;
  return (
    <ul className="section-list">
      {SECTION_TYPES.map((t) => {
        const n = count(t.id);
        return (
          <li key={t.id} className={`section-row${n > 0 ? ' is-on' : ''}`}>
            <div className="section-info">
              <span className="section-name">
                {t.name}
                {t.jump && <span className="tag-plain tag-plain--dim">ジャンプ</span>}
              </span>
              <span className="section-desc">{t.examples}</span>
            </div>
            <Stepper
              label={t.name}
              value={n}
              onChange={(v) => v <= MAX_SECTION_COUNT && onChange(withSections(course, changeSection(course.sections, t.id, v - n)))}
            />
          </li>
        );
      })}
    </ul>
  );
}

function NoteForm({ onAdd }: { onAdd: (n: KnowledgeNote) => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('');
  const [sections, setSections] = useState<SectionId[]>([]);
  const urlOk = url.trim() === '' || /^https?:\/\/\S+$/.test(url.trim());
  const submit = () => {
    if (!title.trim() || !urlOk) return;
    onAdd({
      id: newId(),
      title: title.trim(),
      body: body.trim(),
      sections,
      sources: url.trim() ? [{ label: url.trim(), url: url.trim() }] : [],
      builtin: false,
    });
    setTitle('');
    setBody('');
    setUrl('');
    setSections([]);
  };
  return (
    <details className="add-box">
      <summary>自分のメモを追加（試走で分かったこと・見つけた記事など）</summary>
      <label className="field">
        <span>タイトル</span>
        <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="例：店のレーンチェンジは19mm上段で安定" />
      </label>
      <div className="field">
        <span>関係するセクション（なしなら全般）</span>
        <div className="chips">
          {SECTION_TYPES.map((t) => {
            const on = sections.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                className={`chip chip--sm${on ? ' is-active' : ''}`}
                aria-pressed={on}
                onClick={() => setSections(on ? sections.filter((x) => x !== t.id) : [...sections, t.id])}
              >
                {t.name}
              </button>
            );
          })}
        </div>
      </div>
      <label className="field">
        <span>内容</span>
        <textarea value={body} maxLength={2000} rows={3} onChange={(e) => setBody(e.target.value)} />
      </label>
      <label className="field">
        <span>出典のURL（任意）</span>
        <input value={url} maxLength={500} inputMode="url" onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
        {!urlOk && <small className="field-error">http:// か https:// で始まるURLを入れてください</small>}
      </label>
      <button type="button" className="btn btn--sm btn--outline" disabled={!title.trim() || !urlOk} onClick={submit}>
        <Icon name="add" size="1.1em" />
        追加
      </button>
    </details>
  );
}

export function CourseScreen() {
  const { data, update } = useAppData();
  const [buildId, setBuildId] = useState(data.editingBuildId);
  const build = data.builds.find((b) => b.id === buildId) ?? data.builds.find((b) => b.id === data.editingBuildId) ?? data.builds[0];
  const regSet = data.regulationSets.find((s) => s.id === data.activeRegulationSetId) ?? data.regulationSets[0];
  const course = data.course;
  const knowledge = useMemo(() => [...BUILTIN_KNOWLEDGE, ...data.knowledgeNotes], [data.knowledgeNotes]);
  const advice = useMemo(() => adviseForCourse(build, data.parts, course, regSet, knowledge), [build, data.parts, course, regSet, knowledge]);
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const [poolFilter, setPoolFilter] = useState<'course' | 'all'>('course');
  const [message, setMessage] = useState<string | null>(null);

  const setCourse = (c: Course) => update((d) => ({ ...d, course: c }));
  const presetIndex = COURSE_PRESETS.findIndex((p) => p.name === course.name);
  const ev = advice.evaluation;
  const race = ev.lap?.raceTime ?? null;
  const selected = advice.items.filter((a) => a.change && !unchecked.has(a.id) && !a.effect?.regulationNg);

  const applyTo = (b: MachineBuild, items: Advice[]) => applyAdvice(b.slots, items);
  const applyOne = (a: Advice) => {
    update((d) => ({ ...d, builds: d.builds.map((b) => (b.id === build.id ? { ...b, slots: applyTo(b, [a]) } : b)) }));
    setMessage(`「${build.name}」に反映しました：${a.change!.description}`);
  };
  const makeNewBuild = () => {
    const name = `${build.name}（${course.name === 'カスタム' ? 'コース' : course.name}対策）`;
    const nb: MachineBuild = { ...structuredClone(build), id: newId(), name, slots: applyTo(build, selected) };
    update((d) => ({ ...d, builds: [...d.builds, nb], editingBuildId: nb.id, baseBuildId: build.id }));
    setBuildId(nb.id);
    setMessage(`新しい構成「${name}」を作りました（試作画面で元の構成と比べられます）`);
  };

  const pool = poolFilter === 'course' ? advice.related : knowledge;
  const deleteNote = (id: string) => update((d) => ({ ...d, knowledgeNotes: d.knowledgeNotes.filter((n) => n.id !== id) }));

  return (
    <div className="screen lab course-screen">
      <header className="lab-header">
        <div className="lab-title">
          <span className="lab-kicker">COURSE</span>
          <h1>コース対策</h1>
        </div>
        <div className="lab-selectors">
          <label className="field field--inline">
            <span>対策するマシン</span>
            <select value={build.id} onChange={(e) => setBuildId(e.target.value)}>
              {data.builds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <div className="course-grid-layout">
        <Panel
          title="コース・大会のレイアウト"
          className="course-layout"
          right={
            <select
              className="select-sm"
              aria-label="コースのひな形"
              value={presetIndex >= 0 ? String(presetIndex) : 'custom'}
              onChange={(e) => e.target.value !== 'custom' && setCourse(cloneCourse(COURSE_PRESETS[Number(e.target.value)]))}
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
          <p className="note">走るコースのセクションを数で入れてください。ひな形から選んで、数を直してもOKです（試作画面のコースと共通です）。</p>
          <SectionEditor course={course} onChange={setCourse} />
          <details className="add-box">
            <summary>
              長さ・レーン数など（{course.laneCount}レーン・1周{course.lengthM}m・直線{course.straightPct}%・コーナー{course.cornerCount}）
            </summary>
            <CourseEditor key={JSON.stringify(course)} course={course} onChange={setCourse} />
          </details>
        </Panel>

        <Panel title="このコースが求めること" className="course-demands">
          <ul className="demand-list">
            {DEMANDS.map((d) => {
              const lv = advice.demands[d];
              const open = advice.items.filter((a) => a.demand === d && a.priority >= 2).length;
              return (
                <li key={d} className={`demand demand--${lv}`}>
                  <span className="demand-name">{DEMAND_LABEL[d]}</span>
                  <span className="demand-bar" aria-hidden>
                    {[1, 2, 3].map((i) => (
                      <span key={i} className={i <= lv ? 'is-on' : ''} />
                    ))}
                  </span>
                  <span className="demand-level">{LEVEL_LABEL[lv]}</span>
                  <span className="demand-state">{lv >= 2 ? (open > 0 ? `提案 ${open}件` : '対策できています') : ''}</span>
                </li>
              );
            })}
          </ul>
          <dl className="factor-list">
            <div>
              <dt>レースタイム</dt>
              <dd>{race === null ? '—' : `${race.toFixed(2)}秒`}</dd>
            </div>
            <div>
              <dt>飛びすぎ</dt>
              <dd>{ev.jump ? `${ev.jump.level}（${Math.round(ev.jump.score)}）` : 'ジャンプなし'}</dd>
            </div>
            <div>
              <dt>コースアウト</dt>
              <dd>{ev.courseOut ? `${ev.courseOut.level}（${Math.round(ev.courseOut.score)}）` : '—'}</dd>
            </div>
          </dl>
        </Panel>

        <Panel title={`交換・調整の提案（${advice.items.length}件）`} className="course-advice">
          {message && (
            <p className="banner" role="status">
              {message}
            </p>
          )}
          {advice.items.length === 0 ? (
            <p className="note">このコースに対して、今の構成で足りないところは見つかりませんでした。セクションの数や危険度を確かめてみてください。</p>
          ) : (
            <>
              <ol className="advice-list">
                {advice.items.map((a) => (
                  <AdviceCard
                    key={a.id}
                    advice={a}
                    race={race}
                    checked={!unchecked.has(a.id) && !a.effect?.regulationNg}
                    onCheck={(v) => {
                      const next = new Set(unchecked);
                      if (v) next.delete(a.id);
                      else next.add(a.id);
                      setUnchecked(next);
                    }}
                    onApply={() => applyOne(a)}
                  />
                ))}
              </ol>
              <div className="advice-bulk">
                <button type="button" className="btn btn--sm" disabled={selected.length === 0} onClick={makeNewBuild}>
                  <Icon name="content_copy" size="1.1em" />
                  チェックした{selected.length}件で新しい構成を作る
                </button>
                <span className="note">元の構成はそのまま残り、試作画面で比べられます。同じ所を替える提案は上のものを使います。</span>
              </div>
            </>
          )}
          <p className="note">
            提案はアプリの計算（目安）と知識プールのルールから出しています。ローラーの角度など計算に入らない調整は「パーツなし」の提案として出します。最後は試走で確かめてください。
          </p>
        </Panel>

        <Panel
          title="知識プール"
          className="course-pool"
          right={
            <div className="segmented segmented--sm" role="radiogroup" aria-label="表示する知識">
              {(
                [
                  ['course', `このコース（${advice.related.length}）`],
                  ['all', `すべて（${knowledge.length}）`],
                ] as const
              ).map(([k, label]) => (
                <button key={k} type="button" role="radio" aria-checked={poolFilter === k} className={`segment${poolFilter === k ? ' is-active' : ''}`} onClick={() => setPoolFilter(k)}>
                  {label}
                </button>
              ))}
            </div>
          }
        >
          <p className="note">公式ガイド・製品説明・大会レポート・記事から集めたセッティングの知識です（要約）。自分のメモも足せます。</p>
          <div className="kn-list">
            {pool.map((n) => (
              <KnowledgeItem key={n.id} note={n} onDelete={n.builtin ? undefined : () => deleteNote(n.id)} />
            ))}
          </div>
          <NoteForm onAdd={(n) => update((d) => ({ ...d, knowledgeNotes: [...d.knowledgeNotes, n] }))} />
        </Panel>
      </div>
    </div>
  );
}
