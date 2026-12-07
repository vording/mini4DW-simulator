import type { BuildStats } from '../../logic/build';
import { chassisLayout, type CenterOfGravity } from '../../logic/cog';
import { specValue } from '../../logic/parts';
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

  /** シャーシの輪郭：前端は細く、モーターのある側は幅いっぱい */
  const outline = (() => {
    const half = W / 2;
    const nose = half * (motorFront ? 0.85 : 0.62);
    const tail = half * (mid ? 0.7 : 0.92);
    const fy = wheelY[0];
    const ry = wheelY[1];
    const tw = 11; // タイヤの切り欠きの半分
    const inset = 4;
    return [
      `M ${cx - nose} ${top + 3}`,
      `Q ${cx - nose} ${top} ${cx - nose + 3} ${top}`,
      `H ${cx + nose - 3}`,
      `Q ${cx + nose} ${top} ${cx + nose} ${top + 3}`,
      `L ${cx + half - inset} ${fy - tw - 4}`,
      `V ${fy + tw}`,
      `L ${cx + half} ${fy + tw + 6}`,
      `V ${ry - tw - 6}`,
      `L ${cx + half - inset} ${ry - tw}`,
      `V ${ry + tw}`,
      `L ${cx + tail} ${bottom - 3}`,
      `Q ${cx + tail} ${bottom} ${cx + tail - 3} ${bottom}`,
      `H ${cx - tail + 3}`,
      `Q ${cx - tail} ${bottom} ${cx - tail} ${bottom - 3}`,
      `L ${cx - half + inset} ${ry + tw}`,
      `V ${ry - tw}`,
      `L ${cx - half} ${ry - tw - 6}`,
      `V ${fy + tw + 6}`,
      `L ${cx - half + inset} ${fy + tw}`,
      `V ${fy - tw - 4}`,
      'Z',
    ].join(' ');
  })();

  const stay = (id: string | null, y: number, rollerIds: string[], key: SlotKey, rollerKey: SlotKey) => {
    const st = get(id);
    const mount = st ? specValue(st.spec, 'mountWidthMm') : null;
    const half = (mount ?? 0) / 2;
    const diameters = rollerIds.map((r) => (get(r) && specValue(get(r)!.spec, 'diameterMm')) || 13);
    return (
      <g>
        <g className={`dg-hit${activeSlot === key ? ' is-active' : ''}`} onClick={() => onSlotClick(key)}>
          <title>{st ? st.name : 'ステー未装着（クリックで選択）'}</title>
          {mount !== null ? (
            <rect x={cx - half} y={y - 3} width={half * 2} height={6} rx={2} className="dg-stay" />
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
        {wheelY.flatMap((y) =>
          [-1, 1].map((side) => (
            <rect
              key={`${y}-${side}`}
              x={side < 0 ? cx - W / 2 - 12 : cx + W / 2 + 2}
              y={y - tireD / 2}
              width={10}
              height={tireD}
              rx={3}
              className={get(s.tire) ? 'dg-tire' : 'dg-empty'}
            />
          )),
        )}
      </g>

      {/* シャーシ */}
      <g className={`dg-hit${activeSlot === 'chassis' ? ' is-active' : ''}`} onClick={() => onSlotClick('chassis')}>
        <title>{get(s.chassis)?.name ?? 'シャーシ未装着'}</title>
        <path d={outline} className={chassisPart ? 'dg-chassis' : 'dg-empty'} />
        {/* 車軸（ミッドシップは両軸モーターからのシャフトも） */}
        {wheelY.map((y) => (
          <line key={y} x1={cx - W / 2 - 2} y1={y} x2={cx + W / 2 + 2} y2={y} className="dg-axle" />
        ))}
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

      {stay(s.frontStay, frontY, s.frontRollers, 'frontStay', 'frontRollers')}
      {stay(s.rearStay, rearY, s.rearRollers, 'rearStay', 'rearRollers')}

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
