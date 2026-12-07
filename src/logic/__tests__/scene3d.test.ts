import { describe, expect, it } from 'vitest';
import { buildScene } from '../scene3d';
import { createDefaultData } from '../../storage/defaults';

const data = createDefaultData();
const [base, tuned] = data.builds;
const byName = (n: string) => data.parts.find((p) => p.name === n)!;

describe('立体図', () => {
  it('ローラーは段ごとの高さに置き、クリックでその段を選べる', () => {
    const small = byName('13mmベアリングローラー').id;
    const sc = buildScene({ ...tuned, slots: { ...tuned.slots, frontRollerUpper: small } }, data.parts);
    const upper = sc.faces.filter((f) => f.slot === 'frontRollerUpper');
    const lower = sc.faces.filter((f) => f.slot === 'frontRollerLower');
    expect(upper.length).toBeGreaterThan(0);
    const top = (fs: typeof upper) => Math.max(...fs.flatMap((f) => f.pts.map((p) => p[1])));
    expect(top(upper)).toBeGreaterThan(top(lower));
  });
  it('ローラーまで回転台の半径に収まる', () => {
    const sc = buildScene(tuned, data.parts, { maxWidthMm: 105 });
    for (const f of sc.faces) for (const p of f.pts) expect(Math.hypot(p[0], p[2])).toBeLessThanOrEqual(sc.radius + 1e-6);
  });
  it('ボディを隠せる', () => {
    const shown = buildScene(tuned, data.parts).faces.filter((f) => f.twoSided && f.alpha < 1).length;
    const hidden = buildScene(tuned, data.parts, { showBody: false }).faces.filter((f) => f.twoSided && f.alpha < 1).length;
    expect(shown).toBeGreaterThan(hidden);
  });
  it('シャーシがなくても描ける', () => {
    expect(buildScene({ ...base, slots: { ...base.slots, chassis: null } }, data.parts).faces.length).toBeGreaterThan(0);
  });
});
