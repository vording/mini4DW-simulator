import type React from 'react';
import type { BuildStats } from '../../logic/build';
import { chassisLayout, type CenterOfGravity } from '../../logic/cog';
import { chassisFamily, chassisShape } from '../../logic/chassisShape';
import { rollerIds, specValue } from '../../logic/parts';
import type { MachineBuild, Part } from '../../types';
import type { SlotKey } from './PartShelf';

interface Props {
  build: MachineBuild;
  parts: Part[];
  stats: BuildStats;
  /** レギュレーションの全幅・全長の上限（破線で表示） */
  maxWidthMm: number | null;
  maxLengthMm: number | null;
  onSlotClick: (slot: SlotKey) => void;
  activeSlot: SlotKey | null;
  /** 重心（前軸 0〜後軸 100 の %） */
  cog?: CenterOfGravity | null;
}

const VIEW_W = 130;

/** 上から見た簡易図（単位 mm、前が上） */
export function MachineDiagram({ build, parts, stats, maxWidthMm, maxLengthMm, onSlotClick, activeSlot, cog }: Props) {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const get = (id: string | null) => (id ? byId.get(id) : undefined);
  const s = build.slots;
  const chassisPart = get(s.chassis);
  const lay = chassisLayout(chassisPart);
  const chassisLen = lay.lengthMm;
  const W = lay.widthMm;
  const tireD = (get(s.tire) && specValue(get(s.tire)!.spec, 'diameterMm')) || 26;
  const tireW = (get(s.tire) && specValue(get(s.tire)!.spec, 'widthMm')) || 9;

  const viewH = Math.max(chassisLen, maxLengthMm ?? 0) + 40;
  const cx = VIEW_W / 2;
  const top = (viewH - chassisLen) / 2;
  const bottom = top + chassisLen;
  const frontY = top + 4;
  const rearY = bottom - 4;
  const overhang = (chassisLen - lay.wheelbaseMm) / 2;
  const wheelY = [top + overhang, bottom - overhang];
  /** 前軸 0〜後軸 100 の % を図の y 座標にする */
  const axleY = (pct: number) => wheelY[0] + ((wheelY[1] - wheelY[0]) * pct) / 100;
  const motorPos = lay.motorPosPct;
  const mid = motorPos > 25 && motorPos < 75;
  const motorFront = motorPos <= 25;
  // モーター：リヤ・フロントは横置き、ミッドシップは縦置き（両軸）
  const motorW = mid ? 13 : 26;
  const motorH = mid ? 26 : 13;
  const motorCY = Math.min(Math.max(axleY(motorPos) + (mid ? 0 : motorFront ? 9 : -9), top + motorH / 2 + 4), bottom - motorH / 2 - 4);
  const motorY = motorCY - motorH / 2;
  const gearCX = mid ? cx : cx + motorW / 2 + 6;
  const gearCY = mid ? motorY - 6 : motorCY;
  // 電池：ミッドシップはモーターの左右、それ以外は中央に2本並べる
  const batteryLen = 50;
  const batteryCY = Math.min(Math.max(axleY(lay.batteryPosPct), top + batteryLen / 2 + 6), bottom - batteryLen / 2 - 6);
  const batteryX = mid ? Math.min(W / 2 - 9, 17) : 8;

  const family = chassisFamily(motorPos);
  const shape = chassisShape(chassisPart?.name, family);
  const half = W / 2;
  const fy = wheelY[0];
  const ry = wheelY[1];
  const tw = 11; // タイヤの切り欠きの半分

  /** シャーシの輪郭：前端・後端の形はシャーシごと */
  const outline = (() => {
    const nose = { flat: 1.05, round: 0.8, pointed: 0.5, wide: 1.1 }[shape.nose];
    const noseR = { flat: 2, round: 9, pointed: 3, wide: 5 }[shape.nose];
    const tail = { square: 1.05, round: 0.85, narrow: 0.7 }[shape.tail];
    const tailR = { square: 2, round: 9, narrow: 4 }[shape.tail];
    // 尖った前端は前軸のすぐ手前まで細いまま
    const noseEnd = shape.nose === 'pointed' ? fy - tw - 1 : fy - tw - 4;
    const nh = half * nose;
    const th = half * tail;
    const inset = shape.split ? 6 : 4;
    return [
      `M ${cx - nh} ${top + noseR}`,
      `Q ${cx - nh} ${top} ${cx - nh + noseR} ${top}`,
      `H ${cx + nh - noseR}`,
      `Q ${cx + nh} ${top} ${cx + nh} ${top + noseR}`,
      `L ${cx + half - inset} ${noseEnd}`,
      `V ${fy + tw}`,
      `L ${cx + half} ${fy + tw + 6}`,
      `V ${ry - tw - 6}`,
      `L ${cx + half - inset} ${ry - tw}`,
      `V ${ry + tw}`,
      `L ${cx + th} ${bottom - tailR}`,
      `Q ${cx + th} ${bottom} ${cx + th - tailR} ${bottom}`,
      `H ${cx - th + tailR}`,
      `Q ${cx - th} ${bottom} ${cx - th} ${bottom - tailR}`,
      `L ${cx - half + inset} ${ry + tw}`,
      `V ${ry - tw}`,
      `L ${cx - half} ${ry - tw - 6}`,
      `V ${fy + tw + 6}`,
      `L ${cx - half + inset} ${fy + tw}`,
      `V ${noseEnd}`,
      'Z',
    ].join(' ');
  })();

  /** 肉抜き穴・分割線・サイドガードなどの特徴 */
  const features = (() => {
    const out: React.ReactNode[] = [];
    const sideX = half - 7;
    const y0 = fy + tw + 10;
    const y1 = ry - tw - 10;
    const span = y1 - y0;
    if (shape.skirts) {
      for (const side of [-1, 1]) out.push(<rect key={`sk${side}`} x={cx + side * (half + 0.5) - 1.5} y={y0 - 4} width={3} height={span + 8} rx={1.5} className="dg-skirt" />);
    }
    if (shape.window) {
      out.push(<rect key="win" x={cx - 16} y={axleY(30)} width={32} height={axleY(70) - axleY(30)} rx={4} className="dg-window" />);
    }
    if (shape.split) {
      for (const y of [fy + tw + 3, ry - tw - 3]) {
        out.push(<line key={`sp${y}`} x1={cx - half + 3} y1={y} x2={cx + half - 3} y2={y} className="dg-split" />);
        for (const side of [-1, 1]) out.push(<circle key={`sc${y}${side}`} cx={cx + side * (half - 6)} cy={y} r={1.6} className="dg-screw" />);
      }
    }
    const n = Math.max(2, Math.floor(span / 14));
    const ys = Array.from({ length: n }, (_, i) => y0 + (span * (i + 0.5)) / n);
    for (const side of [-1, 1]) {
      const x = cx + side * sideX;
      ys.forEach((y, i) => {
        const k = `h${side}${i}`;
        if (shape.holes === 'round') out.push(<circle key={k} cx={x} cy={y} r={2.4} className="dg-hole" />);
        if (shape.holes === 'hex') {
          const pts = Array.from({ length: 6 }, (_, j) => `${x + 2.8 * Math.cos((Math.PI / 3) * j)},${y + 2.8 * Math.sin((Math.PI / 3) * j)}`).join(' ');
          out.push(<polygon key={k} points={pts} className="dg-hole" />);
        }
        if (shape.holes === 'triangle') {
          const d = i % 2 === 0 ? 1 : -1;
          out.push(<polygon key={k} points={`${x - 3},${y - 3 * d} ${x + 3},${y - 3 * d} ${x},${y + 3 * d}`} className="dg-hole" />);
        }
      });
      if (shape.holes === 'slot') out.push(<rect key={`sl${side}`} x={x - 1.6} y={y0} width={3.2} height={span} rx={1.6} className="dg-hole" />);
    }
    // 前後の張り出し部分の穴
    if (shape.holes !== 'none') {
      for (const y of [top + (fy - top) * 0.45, bottom - (bottom - ry) * 0.45]) {
        out.push(<rect key={`oh${y}`} x={cx - 8} y={y - 1.8} width={16} height={3.6} rx={1.8} className="dg-hole" />);
      }
    }
    if (shape.nose === 'flat') out.push(<rect key="bumper" x={cx - half * 1.05 - 3} y={top - 2.5} width={half * 2.1 + 6} height={4} rx={2} className="dg-bumper" />);
    return out;
  })();

  /** dir: 前 = −1（上へ）、後ろ = +1。重ねたステーは少しずつずらして描く */
  const stay = (ids: string[], y: number, dir: number, rollerIds: string[], key: SlotKey, rollerKey: SlotKey) => {
    const stays = ids.map((id) => get(id)).filter((p): p is Part => !!p);
    const mounts = stays.map((p) => specValue(p.spec, 'mountWidthMm')).filter((m): m is number => m !== null);
    const mount = mounts.length > 0 ? Math.max(...mounts) : null;
    const half = (mount ?? 0) / 2;
    const diameters = rollerIds.map((r) => (get(r) && specValue(get(r)!.spec, 'diameterMm')) || 13);
    return (
      <g>
        <g className={`dg-hit${activeSlot === key ? ' is-active' : ''}`} onClick={() => onSlotClick(key)}>
          <title>{stays.length > 0 ? stays.map((p) => p.name).join(' ＋ ') : 'ステー未装着（クリックで選択）'}</title>
          {mount !== null ? (
            stays.map((p, i) => {
              const h = (specValue(p.spec, 'mountWidthMm') ?? mount) / 2;
              return <rect key={`${p.id}-${i}`} x={cx - h} y={y - 3 + dir * i * 3} width={h * 2} height={6} rx={2} className={`dg-stay dg-stay--${p.material === 'カーボン' ? 'carbon' : p.material === 'FRP' ? 'frp' : 'plain'}`} />;
            })
          ) : (
            <rect x={cx - 30} y={y - 3} width={60} height={6} rx={2} className="dg-empty" />
          )}
        </g>
        {mount !== null && (
          <g className={`dg-hit${activeSlot === rollerKey ? ' is-active' : ''}`} onClick={() => onSlotClick(rollerKey)}>
            <title>{rollerIds.length > 0 ? `ローラー ${rollerIds.length}段` : 'ローラー未装着（クリックで選択）'}</title>
            {[-1, 1].map((side) =>
              diameters.length === 0 ? (
                <circle key={side} cx={cx + side * half} cy={y} r={5} className="dg-empty" />
              ) : (
                diameters.map((d, i) => (
                  <circle key={`${side}-${i}`} cx={cx + side * half} cy={y} r={d / 2 - i * 0.8} className="dg-roller" />
                ))
              ),
            )}
          </g>
        )}
      </g>
    );
  };

  const widthOk = maxWidthMm === null || stats.dims.widthMm.value === null || stats.dims.widthMm.value <= maxWidthMm;

  return (
    <svg
      className="diagram"
      viewBox={`0 0 ${VIEW_W} ${viewH}`}
      role="img"
      aria-label={`マシンの上面図：全幅 ${stats.dims.widthMm.value ?? '不明'}mm`}
    >
      {/* レギュレーションの枠 */}
      {maxWidthMm !== null && (
        <g className="dg-limit">
          <line x1={cx - maxWidthMm / 2} y1={4} x2={cx - maxWidthMm / 2} y2={viewH - 4} />
          <line x1={cx + maxWidthMm / 2} y1={4} x2={cx + maxWidthMm / 2} y2={viewH - 4} />
          <text x={cx + maxWidthMm / 2 - 1} y={10} textAnchor="end">
            規定 {maxWidthMm}mm
          </text>
        </g>
      )}

      {/* タイヤ */}
      <g className={`dg-hit${activeSlot === 'tire' ? ' is-active' : ''}`} onClick={() => onSlotClick('tire')}>
        <title>{get(s.tire)?.name ?? 'タイヤ未装着'}</title>
        {wheelY.flatMap((y, axle) =>
          [-1, 1].map((side) => {
            const tread = axle === 0 ? lay.treadFrontMm : lay.treadRearMm;
            return (
              <rect
                key={`${axle}-${side}`}
                x={cx + (side * tread) / 2 - tireW / 2}
                y={y - tireD / 2}
                width={tireW}
                height={tireD}
                rx={3}
                className={get(s.tire) ? 'dg-tire' : 'dg-empty'}
              />
            );
          }),
        )}
      </g>

      {/* シャーシ */}
      <g className={`dg-hit${activeSlot === 'chassis' ? ' is-active' : ''}`} onClick={() => onSlotClick('chassis')}>
        <title>{get(s.chassis)?.name ?? 'シャーシ未装着'}</title>
        <path d={outline} className={chassisPart ? `dg-chassis dg-chassis--${family}` : 'dg-empty'} />
        {chassisPart && features}
        {/* 車軸（ミッドシップは両軸モーターからのシャフトも） */}
        {wheelY.map((y, axle) => {
          const t = (axle === 0 ? lay.treadFrontMm : lay.treadRearMm) / 2;
          return <line key={y} x1={cx - t} y1={y} x2={cx + t} y2={y} className="dg-axle" />;
        })}
        {mid && <line x1={cx} y1={wheelY[0]} x2={cx} y2={wheelY[1]} className="dg-axle" />}
        {chassisPart && (
          <text x={cx} y={motorFront ? bottom - 8 : top + 12} textAnchor="middle" className="dg-chassis-name">
            {chassisPart.name.replace(/シャーシ$/, '')}
          </text>
        )}
      </g>

      {/* 電池 */}
      <g className={`dg-hit${activeSlot === 'battery' ? ' is-active' : ''}`} onClick={() => onSlotClick('battery')}>
        <title>{get(s.battery)?.name ?? '電池未装着'}</title>
        {[-1, 1].map((side) => (
          <rect key={side} x={cx + side * batteryX - 7} y={batteryCY - batteryLen / 2} width={14} height={batteryLen} rx={6} className={get(s.battery) ? 'dg-battery' : 'dg-empty'} />
        ))}
      </g>

      {/* モーター・ギア */}
      <g className={`dg-hit${activeSlot === 'motor' ? ' is-active' : ''}`} onClick={() => onSlotClick('motor')}>
        <title>{get(s.motor)?.name ?? 'モーター未装着'}</title>
        <rect x={cx - motorW / 2} y={motorY} width={motorW} height={motorH} rx={4} className={get(s.motor) ? 'dg-motor' : 'dg-empty'} />
      </g>
      <g className={`dg-hit${activeSlot === 'gear' ? ' is-active' : ''}`} onClick={() => onSlotClick('gear')}>
        <title>{get(s.gear)?.name ?? 'ギア未装着'}</title>
        <circle cx={gearCX} cy={gearCY} r={5} className={get(s.gear) ? 'dg-gear' : 'dg-empty'} />
      </g>

      {stay(s.frontStays, frontY, -1, rollerIds(s, 'front'), 'frontStays', 'frontRollerLower')}
      {stay(s.rearStays, rearY, 1, rollerIds(s, 'rear'), 'rearStays', 'rearRollerLower')}

      {/* 全幅 */}
      {stats.dims.widthMm.value !== null && (
        <g className={`dg-dim${widthOk ? '' : ' is-ng'}`}>
          <line x1={cx - stats.dims.widthMm.value / 2} y1={viewH - 12} x2={cx + stats.dims.widthMm.value / 2} y2={viewH - 12} />
          <text x={cx} y={viewH - 4} textAnchor="middle">
            全幅 {stats.dims.widthMm.value}mm
          </text>
        </g>
      )}
      {/* 重心 */}
      {cog && (
        <g className="dg-cog" aria-label={`重心 前軸から${cog.xPct}%`}>
          <title>{`重心：前軸から ${cog.xPct}%・高さ ${cog.heightMm}mm`}</title>
          <circle cx={cx} cy={axleY(cog.xPct)} r={5.5} />
          <path d={`M ${cx - 9} ${axleY(cog.xPct)} H ${cx + 9} M ${cx} ${axleY(cog.xPct) - 9} V ${axleY(cog.xPct) + 9}`} />
          <text x={cx + 8} y={axleY(cog.xPct) - 6}>重心</text>
        </g>
      )}
      <text x={cx} y={top - 4} textAnchor="middle" className="dg-front">
        ▲ 前
      </text>
    </svg>
  );
}
