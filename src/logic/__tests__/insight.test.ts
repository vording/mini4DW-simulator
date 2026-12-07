import { describe, expect, it } from 'vitest';
import { adviseGear, evaluateBuild, planModification, rankEffects, sortEffects } from '../advisor';
import { centerOfGravity, describeCogX } from '../cog';
import { COURSE_PRESETS, DEFAULT_COURSE, courseOutRisk, jumpRisk, simulateLap, validCourse } from '../course';
import { computeBuildStats } from '../build';
import { buildFitIssues, fitIssue, requiredShafts, swapChassis } from '../compat';
import { createDefaultData, emptyBuild } from '../../storage/defaults';

const data = createDefaultData();
const base = data.builds.find((b) => b.id === data.baseBuildId)!;
const tuned = data.builds.find((b) => b.id === data.editingBuildId)!;
const byName = (n: string) => data.parts.find((p) => p.name === n)!;
const reg = data.regulationSets[0];

describe('1周タイム', () => {
  const params = computeBuildStats(tuned, data.parts).accelParams!;
  it('プリセットはすべて有効で、タイムが出る', () => {
    for (const c of COURSE_PRESETS) {
      expect(validCourse(c)).toBe(true);
      const lap = simulateLap(params, c, { corner: 70, stability: 60 })!;
      expect(lap.lapTime).toBeGreaterThan(0);
      expect(lap.straightTime + lap.cornerTime).toBeCloseTo(lap.lapTime, 6);
      expect(lap.avgSpeed).toBeCloseTo(c.lengthM / lap.lapTime, 6);
    }
  });
  it('レースタイムはスタートから全レーンを1周ずつ（1周目は加速ぶん遅い）', () => {
    const lap = simulateLap(params, DEFAULT_COURSE, { corner: 70, stability: 60 })!;
    expect(lap.firstLapTime).toBeGreaterThan(lap.lapTime);
    const approx = lap.firstLapTime + lap.lapTime * (DEFAULT_COURSE.laneCount - 1);
    expect(Math.abs(lap.raceTime - approx)).toBeLessThan(0.3);
    // 3レーンのジュニアサーキット（3周で約20m）
    const jr = COURSE_PRESETS.find((c) => c.laneCount === 3)!;
    const r = simulateLap(params, jr, { corner: 70, stability: 60 })!;
    expect(jr.lengthM * jr.laneCount).toBeCloseTo(20, 0);
    expect(r.raceTime).toBeGreaterThan(2);
  });
  it('素組みはジュニアサーキット3周（約20m）を実測例（5.35〜5.70秒）に近いタイムで走る', () => {
    const stock = { ...base, slots: { ...base.slots, motor: byName('ノーマルモーター').id } };
    const jr = COURSE_PRESETS.find((c) => c.laneCount === 3)!;
    const lap = evaluateBuild(stock, data.parts, jr).lap!;
    expect(lap.lapTime * 3).toBeGreaterThan(5.2);
    expect(lap.lapTime * 3).toBeLessThan(6.0);
  });
  it('コーナーと安定性が高いほど速い', () => {
    const low = simulateLap(params, DEFAULT_COURSE, { corner: 30, stability: 20 })!;
    const high = simulateLap(params, DEFAULT_COURSE, { corner: 90, stability: 90 })!;
    expect(high.lapTime).toBeLessThan(low.lapTime);
  });
  it('チューン構成はノーマルより速い', () => {
    expect(evaluateBuild(tuned, data.parts, DEFAULT_COURSE).lap!.lapTime).toBeLessThan(
      evaluateBuild(base, data.parts, DEFAULT_COURSE).lap!.lapTime,
    );
  });
  it('不正なコースは null', () => {
    expect(simulateLap(params, { ...DEFAULT_COURSE, cornerCount: 0 }, { corner: 50, stability: 50 })).toBeNull();
  });
});

describe('危険度', () => {
  it('速いほどジャンプの危険度が上がり、安定性で下がる', () => {
    const slow = jumpRisk(5, DEFAULT_COURSE, 50, 15, 150)!;
    const fast = jumpRisk(10, DEFAULT_COURSE, 50, 15, 150)!;
    expect(fast.score).toBeGreaterThan(slow.score);
    expect(jumpRisk(10, DEFAULT_COURSE, 90, 15, 150)!.score).toBeLessThan(fast.score);
    expect(['低', '中', '高']).toContain(fast.level);
  });
  it('ジャンプのないコースは null', () => {
    expect(jumpRisk(10, { ...DEFAULT_COURSE, jumpCount: 0 }, 50, 15, 150)).toBeNull();
  });
  it('コースアウトはコーナー進入速度で上がり、コーナー性能で下がる', () => {
    expect(courseOutRisk(9, 50, 50)!.score).toBeGreaterThan(courseOutRisk(5, 50, 50)!.score);
    expect(courseOutRisk(7, 90, 50)!.score).toBeLessThan(courseOutRisk(7, 30, 50)!.score);
    expect(courseOutRisk(9, 0, 0)!.level).toBe('高');
    expect(courseOutRisk(null, 50, 50)).toBeNull();
  });
});

describe('重心', () => {
  it('リヤモーターのシャーシはリヤ寄り、フロントモーターはそれより前', () => {
    const rear = centerOfGravity(tuned, data.parts)!;
    const fm = byName('FM-Aシャーシ');
    const front = centerOfGravity({ ...tuned, slots: { ...tuned.slots, chassis: fm.id } }, data.parts)!;
    expect(rear.xPct).toBeGreaterThan(front.xPct);
    expect(rear.heightMm).toBeGreaterThan(0);
  });
  it('シャーシを変えると重心も変わる（電池の位置・高さ、ホイールベース）', () => {
    const on = (n: string) => centerOfGravity({ ...tuned, slots: { ...tuned.slots, chassis: byName(n).id } }, data.parts)!;
    const ar = on('ARシャーシ');
    const me = on('MEシャーシ');
    const ms = on('MSシャーシ');
    expect(me.xPct).toBeLessThan(ar.xPct); // ミッドシップはモーターが中央
    expect(me.heightMm).toBeLessThan(ms.heightMm); // ME は電池が低い
    expect(on('スーパーXXシャーシ').xPct).not.toBe(on('スーパーIIシャーシ').xPct); // ホイールベース違い
  });
  it('空の構成は null', () => expect(centerOfGravity(emptyBuild('空'), data.parts)).toBeNull());
  it('describeCogX', () => {
    expect(describeCogX(30)).toBe('フロント寄り');
    expect(describeCogX(50)).toBe('中央付近');
    expect(describeCogX(70)).toBe('リヤ寄り');
  });
});

describe('ギヤ比の最適値', () => {
  const g = adviseGear(tuned, data.parts, DEFAULT_COURSE);
  it('全ギヤを比べ、最速を選ぶ', () => {
    // 片軸シャーシ（AR）なので片軸シャーシ用のギヤだけを比べる
    expect(g.options.length).toBe(data.parts.filter((p) => p.category === 'ギア' && p.spec.kind === 'gear' && p.spec.shafts === 1).length);
    expect(g.options.filter((o) => o.current)).toHaveLength(1);
    const min = Math.min(...g.options.map((o) => o.lapTime!));
    expect(g.best!.lapTime).toBe(min);
  });
  it('理論上の最適ギヤ比は 3.0〜6.0 の範囲で、どのギヤより遅くない', () => {
    expect(g.idealRatio).toBeGreaterThanOrEqual(3);
    expect(g.idealRatio).toBeLessThanOrEqual(6);
    expect(g.idealLapTime!).toBeLessThanOrEqual(g.best!.lapTime! + 0.01);
  });
});

describe('パーツごとの効果ランキング', () => {
  const list = rankEffects(base, data.parts, DEFAULT_COURSE, reg);
  it('装着中のものは候補にしない', () => {
    expect(list.some((c) => c.part.id === base.slots.motor)).toBe(false);
    expect(list.length).toBeGreaterThan(10);
  });
  it('1周タイム順はタイムが縮むものだけ、速い順', () => {
    const sorted = sortEffects(list, 'lap');
    expect(sorted.length).toBeGreaterThan(0);
    expect(sorted.every((c) => c.dLap! < 0)).toBe(true);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i].dLap!).toBeGreaterThanOrEqual(sorted[i - 1].dLap!);
  });
  it('安定性順はマスダンパーなどの追加が上がる', () => {
    const sorted = sortEffects(list, 'stability');
    expect(sorted.every((c) => c.dStability > 0)).toBe(true);
    expect(sorted.some((c) => c.part.category === 'マスダンパー' && c.action === '追加')).toBe(true);
  });
});

describe('改造の手間・費用', () => {
  it('同じ構成なら変更なし', () => {
    const p = planModification(base, base, data.parts);
    expect(p.changes).toEqual([]);
    expect(p.minutes).toBe(0);
    expect(p.effort).toBe(1);
  });
  it('モーター交換は5分、費用はモーターの価格', () => {
    const hd3 = byName('ハイパーダッシュ3モーター');
    const b = { ...base, slots: { ...base.slots, motor: hd3.id } };
    const p = planModification(b, base, data.parts);
    expect(p.changes).toHaveLength(1);
    expect(p.changes[0]).toMatchObject({ category: 'モーター', to: hd3.name, minutes: 5, qty: 1 });
    expect(p.cost).toBe(hd3.unitPrice ?? 0);
  });
  it('外すだけは半分の時間・費用 0', () => {
    const b = { ...base, slots: { ...base.slots, battery: null } };
    const p = planModification(b, base, data.parts);
    expect(p.changes[0]).toMatchObject({ to: null, cost: 0, minutes: 1 });
  });
  it('ベースなしなら全部が追加', () => {
    const p = planModification(tuned, null, data.parts);
    expect(p.changes.every((c) => c.from === null)).toBe(true);
    expect(p.effort).toBe(3);
  });
});

describe('シャーシとモーター・ギヤの取り付け', () => {
  const ma = byName('MAシャーシ');
  const ar = byName('ARシャーシ');
  const hd3 = byName('ハイパーダッシュ3モーター');
  it('ミッドシップには片軸モーター・片軸用ギヤが付かない', () => {
    expect(fitIssue(hd3, ma)).toContain('付きません');
    expect(fitIssue(hd3, ar)).toBeNull();
    expect(fitIssue(byName('ハイパーダッシュPROモーター'), ar)).toContain('片軸');
    expect(requiredShafts(ma)).toBe(2);
    expect(requiredShafts(byName('FM-Aシャーシ'))).toBe(1);
  });
  it('シャーシを替えると、付かなくなるモーター・ギヤを近いものに付け替える', () => {
    const slots = swapChassis(tuned.slots, ma.id, data.parts);
    const motor = data.parts.find((p) => p.id === slots.motor)!;
    const gear = data.parts.find((p) => p.id === slots.gear)!;
    expect(motor.name).toBe('ハイパーダッシュPROモーター');
    expect(gear.name).toBe('超速ギヤ（両軸用・3.5:1）');
    expect(buildFitIssues({ ...tuned, slots }, data.parts)).toEqual([]);
    expect(buildFitIssues({ ...tuned, slots: { ...tuned.slots, chassis: ma.id } }, data.parts)).toHaveLength(2);
  });
  it('ランキングに付かないパーツは出さず、シャーシの交換はモーター・ギヤも付け替えて比べる', () => {
    const list = rankEffects(tuned, data.parts, DEFAULT_COURSE, reg);
    expect(list.some((c) => c.part.name === 'ハイパーダッシュPROモーター')).toBe(false);
    const toMa = list.find((c) => c.part.id === ma.id)!;
    expect(toMa.action).toContain('付け替え');
    expect(toMa.regulationNg).toBe(false);
  });
});
