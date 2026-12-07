import type { MachineBuild, Part, RollerSide, SingleSlotKey, MultiSlotKey } from '../types';
import { chassisLayout } from './cog';
import { chassisFamily, chassisShape } from './chassisShape';
import { rollerKey, sideRollers, specValue, TIER_HEIGHT_MM } from './parts';

/**
 * 立体図（横から回して見る図）の形。単位は mm。
 * x = 前後（前がプラス）、y = 高さ（地面が 0）、z = 左右（右がプラス）。
 * 形はすべて凸の多面体の面の集まりで、描画側で回転・陰影・奥から順に塗る。
 */
export type Vec3 = [number, number, number];
export type RGB = [number, number, number];

export interface Face {
  pts: Vec3[];
  color: RGB;
  /** 透明度（1 = 不透明） */
  alpha: number;
  /** クリックしたときに開くスロット */
  slot?: SingleSlotKey | MultiSlotKey;
  /** 裏向きの面も描く（薄い板・透明なボディ） */
  twoSided?: boolean;
  /** 説明（ツールチップ） */
  label?: string;
  /** その面を含む立体の中心。法線を外向きにそろえるのに使う */
  center?: Vec3;
}

export interface Scene {
  faces: Face[];
  /** 地面に描く線（レギュレーションの幅など） */
  groundLines: { a: Vec3; b: Vec3; color: RGB; dashed?: boolean }[];
  /** 回転しても収まる半径（水平） */
  radius: number;
  /** いちばん高いところ */
  topY: number;
}

const C = {
  chassis: [72, 120, 196] as RGB,
  chassisMid: [196, 92, 64] as RGB,
  chassisFront: [92, 160, 96] as RGB,
  tire: [34, 36, 42] as RGB,
  wheel: [214, 220, 228] as RGB,
  battery: [64, 160, 110] as RGB,
  motor: [176, 184, 196] as RGB,
  gear: [236, 196, 64] as RGB,
  stayPlain: [150, 168, 196] as RGB,
  stayFrp: [222, 190, 72] as RGB,
  stayCarbon: [44, 46, 54] as RGB,
  stayAlu: [190, 200, 214] as RGB,
  rollerAlu: [168, 196, 226] as RGB,
  rollerPla: [236, 238, 242] as RGB,
  rollerRubber: [70, 72, 80] as RGB,
  post: [200, 204, 212] as RGB,
  damper: [204, 170, 92] as RGB,
  brake: [214, 76, 76] as RGB,
  body: [120, 180, 255] as RGB,
  empty: [120, 130, 150] as RGB,
};

function materialColor(p: Part | undefined, kind: 'stay' | 'roller'): RGB {
  if (!p) return C.empty;
  if (kind === 'stay') {
    if (p.material === 'カーボン') return C.stayCarbon;
    if (p.material === 'FRP') return C.stayFrp;
    if (p.material === 'アルミ' || p.material === 'ステンレス') return C.stayAlu;
    return C.stayPlain;
  }
  if (p.material === 'プラ') return C.rollerPla;
  if (p.material === 'ゴム') return C.rollerRubber;
  return C.rollerAlu;
}

type Extra = Omit<Face, 'pts' | 'color' | 'alpha' | 'center'> & { alpha?: number };

/** 直方体（中心と各辺の長さ） */
export function box(c: Vec3, size: Vec3, color: RGB, extra: Extra = {}): Face[] {
  const [x, y, z] = c;
  const [a, b, d] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const v = (sx: number, sy: number, sz: number): Vec3 => [x + sx * a, y + sy * b, z + sz * d];
  const quads: Vec3[][] = [
    [v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), v(1, -1, 1)], // 前
    [v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1), v(-1, -1, -1)], // 後ろ
    [v(-1, 1, -1), v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1)], // 上
    [v(-1, -1, 1), v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1)], // 下
    [v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)], // 右
    [v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1)], // 左
  ];
  return quads.map((pts) => ({ pts, color, alpha: extra.alpha ?? 1, ...extra, center: c }));
}

/** 円柱。axis の向きに長さ len、半径 r */
export function cylinder(c: Vec3, axis: 'x' | 'y' | 'z', r: number, len: number, side: RGB, cap: RGB, extra: Extra = {}, seg = 18): Face[] {
  const at = (ang: number, h: number): Vec3 => {
    const u = Math.cos(ang) * r;
    const w = Math.sin(ang) * r;
    if (axis === 'x') return [c[0] + h, c[1] + u, c[2] + w];
    if (axis === 'y') return [c[0] + w, c[1] + h, c[2] + u];
    return [c[0] + u, c[1] + w, c[2] + h];
  };
  const h = len / 2;
  const faces: Face[] = [];
  const angs = Array.from({ length: seg }, (_, i) => (i / seg) * Math.PI * 2);
  for (let i = 0; i < seg; i++) {
    const a0 = angs[i];
    const a1 = angs[(i + 1) % seg];
    faces.push({ pts: [at(a0, -h), at(a0, h), at(a1, h), at(a1, -h)], color: side, alpha: extra.alpha ?? 1, ...extra });
  }
  faces.push({ pts: angs.map((a) => at(a, h)), color: cap, alpha: extra.alpha ?? 1, ...extra });
  faces.push({ pts: angs.map((a) => at(a, -h)).reverse(), color: cap, alpha: extra.alpha ?? 1, ...extra });
  return faces.map((f) => ({ ...f, center: c }));
}

/** 上から見た輪郭（x, z の多角形、反時計回り）を y0〜y1 に押し出した柱 */
export function prism(outline: [number, number][], y0: number, y1: number, color: RGB, extra: Extra = {}): Face[] {
  const faces: Face[] = [];
  const n = outline.length;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = outline[i];
    const [x1, z1] = outline[(i + 1) % n];
    faces.push({ pts: [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], color, alpha: extra.alpha ?? 1, ...extra });
  }
  faces.push({ pts: outline.map(([x, z]) => [x, y1, z] as Vec3).reverse(), color, alpha: extra.alpha ?? 1, ...extra });
  faces.push({ pts: outline.map(([x, z]) => [x, y0, z] as Vec3), color, alpha: extra.alpha ?? 1, ...extra });
  const center: Vec3 = [outline.reduce((a, p) => a + p[0], 0) / n, (y0 + y1) / 2, outline.reduce((a, p) => a + p[1], 0) / n];
  return faces.map((f) => ({ ...f, center }));
}

export const ROLLER_THICKNESS_MM = 6.5;

export function buildScene(build: MachineBuild, parts: Part[], opts: { showBody?: boolean; maxWidthMm?: number | null } = {}): Scene {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const get = (id: string | null) => (id ? byId.get(id) : undefined);
  const s = build.slots;
  const chassisPart = get(s.chassis);
  const lay = chassisLayout(chassisPart);
  const family = chassisFamily(lay.motorPosPct);
  const shape = chassisShape(chassisPart?.name, family);
  const L = lay.lengthMm;
  const WB = lay.wheelbaseMm;
  const W = lay.widthMm;
  const gc = (chassisPart && specValue(chassisPart.spec, 'groundClearanceMm')) ?? 3;
  /** 前軸 0〜後軸 100 の % を x にする */
  const px = (pct: number) => WB / 2 - (pct / 100) * WB;
  const front = L / 2;
  const rear = -L / 2;
  const faces: Face[] = [];
  const chassisColor = !chassisPart ? C.empty : family === 'mid' ? C.chassisMid : family === 'front' ? C.chassisFront : C.chassis;

  // シャーシ：床板（前後の形はシャーシごと）＋左右の側壁
  const half = W / 2;
  const nose = { flat: 1.0, round: 0.78, pointed: 0.5, wide: 1.05 }[shape.nose];
  const tail = { square: 1.0, round: 0.82, narrow: 0.68 }[shape.tail];
  const noseX = px(0) + 14;
  const tailX = px(100) - 14;
  const outline: [number, number][] = [
    [front, -half * nose],
    [front, half * nose],
    [noseX, half],
    [tailX, half],
    [rear, half * tail],
    [rear, -half * tail],
    [tailX, -half],
    [noseX, -half],
  ];
  faces.push(...prism(outline, gc, gc + 3, chassisColor, { slot: 'chassis', label: chassisPart?.name ?? 'シャーシ未装着' }));
  const wallH = 13;
  for (const side of [-1, 1]) {
    faces.push(...box([(noseX + tailX) / 2, gc + 3 + wallH / 2, side * (half - 1.5)], [noseX - tailX, wallH, 3], chassisColor, { slot: 'chassis', label: chassisPart?.name }));
  }
  if (shape.skirts) {
    for (const side of [-1, 1]) faces.push(...box([(noseX + tailX) / 2, gc + 5, side * (half + 1)], [noseX - tailX - 10, 6, 2], chassisColor, { slot: 'chassis' }));
  }

  // タイヤ
  const tire = get(s.tire);
  const tireD = (tire && specValue(tire.spec, 'diameterMm')) || 26;
  const tireW = (tire && specValue(tire.spec, 'widthMm')) || 9;
  for (const [pct, tread] of [[0, lay.treadFrontMm], [100, lay.treadRearMm]] as const) {
    for (const side of [-1, 1]) {
      const extra = { slot: 'tire' as const, label: tire?.name ?? 'タイヤ未装着' };
      const z = (side * tread) / 2;
      faces.push(...cylinder([px(pct), tireD / 2, z], 'z', tireD / 2, tireW, tire ? C.tire : C.empty, tire ? C.tire : C.empty, extra, 28));
      // ホイール（タイヤより少し外に出す）
      faces.push(...cylinder([px(pct), tireD / 2, z + side * 0.4], 'z', tireD * 0.3, tireW + 0.8, C.wheel, C.wheel, extra, 16));
    }
    // 車軸
    faces.push(...cylinder([px(pct), tireD / 2, 0], 'z', 1, tread - tireW, C.post, C.post, {}, 6));
  }

  // 電池（単3 2本：直径 14.5mm・長さ 50mm）
  const battery = get(s.battery);
  const mid = family === 'mid';
  const bz = mid ? Math.min(half - 9, 17) : 7.5;
  for (const side of [-1, 1]) {
    faces.push(
      ...cylinder([px(lay.batteryPosPct), Math.max(lay.batteryHeightMm, gc + 10), side * bz], 'x', 7.25, 50, battery ? C.battery : C.empty, C.motor, {
        slot: 'battery',
        label: battery?.name ?? '電池未装着',
      }, 12),
    );
  }

  // モーター・ギヤ
  const motor = get(s.motor);
  const motorFront = family === 'front';
  const mx = px(lay.motorPosPct) + (mid ? 0 : motorFront ? -9 : 9);
  const clampX = (x: number, m: number) => Math.min(front - m, Math.max(rear + m, x));
  const motorX = clampX(mx, 8);
  faces.push(
    ...box([motorX, gc + 3 + 7.5, 0], mid ? [26, 15, 13] : [13, 15, 26], motor ? C.motor : C.empty, { slot: 'motor', label: motor?.name ?? 'モーター未装着' }),
  );
  const gear = get(s.gear);
  faces.push(
    ...cylinder(mid ? [motorX + 17, gc + 11, 0] : [motorX, gc + 11, half - 6], mid ? 'x' : 'z', 7, 2.5, gear ? C.gear : C.empty, gear ? C.gear : C.empty, {
      slot: 'gear',
      label: gear?.name ?? 'ギア未装着',
    }, 14),
  );

  // ステー・ローラー
  const stayY0 = gc + 6;
  let maxHalf = Math.max(lay.treadFrontMm, lay.treadRearMm) / 2 + tireW / 2;
  let topY = Math.max(tireD, gc + 3 + wallH, lay.batteryHeightMm + 8);
  const side = (which: RollerSide) => {
    const dir = which === 'front' ? 1 : -1;
    const ids = which === 'front' ? s.frontStays : s.rearStays;
    const slot = which === 'front' ? 'frontStays' : 'rearStays';
    const endX = which === 'front' ? front : rear;
    const stays = ids.map((id) => get(id)).filter((p): p is Part => !!p);
    const mounts = stays.map((p) => specValue(p.spec, 'mountWidthMm') ?? 80);
    const mount = mounts.length > 0 ? Math.max(...mounts) : null;
    stays.forEach((p, i) => {
      const w = mounts[i];
      faces.push(...box([endX + dir * 5, stayY0 + i * 2.2, 0], [12, 2, w], materialColor(p, 'stay'), { slot, label: p.name }));
    });
    if (stays.length === 0) {
      faces.push(...box([endX + dir * 5, stayY0, 0], [10, 1.5, 50], C.empty, { slot, label: 'ステー未装着', alpha: 0.5, twoSided: true }));
      return;
    }
    const rx = endX + dir * 7;
    const rollers = sideRollers(s, which);
    const topTier = rollers.length > 0 ? Math.max(...rollers.map((r) => TIER_HEIGHT_MM[r.tier])) : 0;
    for (const zs of [-1, 1]) {
      const z = (zs * (mount ?? 0)) / 2;
      // ローラーを付ける軸（ビス）
      if (topTier > 0) {
        const y0 = Math.min(stayY0, ...rollers.map((r) => TIER_HEIGHT_MM[r.tier])) - 3;
        const y1 = topTier + 4;
        faces.push(...cylinder([rx, (y0 + y1) / 2, z], 'y', 1.2, y1 - y0, C.post, C.post, {}, 6));
      }
      for (const { tier, id } of rollers) {
        const p = get(id);
        const d = (p && specValue(p.spec, 'diameterMm')) || 13;
        faces.push(
          ...cylinder([rx, TIER_HEIGHT_MM[tier], z], 'y', d / 2, ROLLER_THICKNESS_MM, materialColor(p, 'roller'), materialColor(p, 'roller'), {
            slot: rollerKey(which, tier),
            label: p?.name,
          }),
        );
        maxHalf = Math.max(maxHalf, (mount ?? 0) / 2 + d / 2);
        topY = Math.max(topY, TIER_HEIGHT_MM[tier] + ROLLER_THICKNESS_MM / 2);
      }
    }
    // 上の段を付けたときは左右をつなぐプレート
    if (rollers.some((r) => r.tier !== 'Lower')) {
      faces.push(...box([rx, topTier + 4.5, 0], [8, 1.6, mount ?? 60], C.stayCarbon, { slot, label: '上段用のプレート' }));
    }
  };
  side('front');
  side('rear');

  // マスダンパー・ブレーキなど（付ける位置の目安があるもの）
  for (const id of s.others) {
    const p = get(id);
    if (!p) continue;
    const pos = specValue(p.spec, 'posPct');
    if (p.category === 'マスダンパー') {
      const x = clampX(px(pos ?? 70), 0) + (pos !== null && pos > 100 ? -6 : pos !== null && pos < 0 ? 6 : 0);
      const zs = p.name.includes('サイド') ? [-(half + 6), half + 6] : pos !== null && (pos < 0 || pos > 100) ? [-14, 14] : [0];
      for (const z of zs) faces.push(...cylinder([x, gc + 13, z], 'y', 6.5, 6, C.damper, C.damper, { slot: 'others', label: p.name }, 14));
    } else if (p.category === 'ブレーキ') {
      const x = pos === null ? rear - 2 : clampX(px(pos), 4);
      faces.push(...box([x, gc - 0.5, 0], [8, 1.2, 40], C.brake, { slot: 'others', label: p.name }));
    }
  }

  // ボディ（半透明）
  const body = s.others.map((id) => get(id)).find((p) => p?.category === 'ボディ');
  if (body && opts.showBody !== false) {
    const clear = body.name.includes('クリヤー') || body.material === 'その他';
    const bx0 = rear + 12;
    const bx1 = front - 8;
    const y0 = gc + 4;
    const y1 = 36;
    const v = (x: number, y: number, z: number): Vec3 => [x, y, z];
    const bw = half + 2;
    const tw2 = half * 0.55;
    const cabF = bx1 - (bx1 - bx0) * 0.45;
    const cabR = bx0 + (bx1 - bx0) * 0.12;
    const quads: Vec3[][] = [
      [v(bx1, y0, bw), v(bx1, y0 + 8, bw), v(bx1, y0 + 8, -bw), v(bx1, y0, -bw)],
      [v(bx1, y0 + 8, bw), v(cabF, y1, tw2), v(cabF, y1, -tw2), v(bx1, y0 + 8, -bw)],
      [v(cabF, y1, tw2), v(cabR, y1, tw2), v(cabR, y1, -tw2), v(cabF, y1, -tw2)],
      [v(cabR, y1, tw2), v(bx0, y0 + 14, bw), v(bx0, y0 + 14, -bw), v(cabR, y1, -tw2)],
      [v(bx0, y0 + 14, bw), v(bx0, y0, bw), v(bx0, y0, -bw), v(bx0, y0 + 14, -bw)],
      [v(bx0, y0, bw), v(bx0, y0 + 14, bw), v(cabR, y1, tw2), v(cabF, y1, tw2), v(bx1, y0 + 8, bw), v(bx1, y0, bw)],
      [v(bx1, y0, -bw), v(bx1, y0 + 8, -bw), v(cabF, y1, -tw2), v(cabR, y1, -tw2), v(bx0, y0 + 14, -bw), v(bx0, y0, -bw)],
    ];
    for (const pts of quads) faces.push({ pts, color: C.body, alpha: clear ? 0.16 : 0.3, slot: 'others', label: body.name, twoSided: true });
    topY = Math.max(topY, y1);
  }

  // 地面：レギュレーションの全幅（破線）
  const groundLines: Scene['groundLines'] = [];
  const gl = front + 30;
  if (opts.maxWidthMm) {
    for (const zs of [-1, 1]) {
      const z = (zs * opts.maxWidthMm) / 2;
      groundLines.push({ a: [gl, 0, z], b: [-gl, 0, z], color: [232, 140, 60], dashed: true });
    }
  }
  const radius = Math.hypot(Math.max(front, -rear) + 16, Math.max(maxHalf, (opts.maxWidthMm ?? 0) / 2));
  return { faces, groundLines, radius, topY };
}
