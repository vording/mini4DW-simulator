import type { BuildStats } from '../../logic/build';
import { DEFAULT_MOTOR_POS, type CenterOfGravity } from '../../logic/cog';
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

const CHASSIS_W = 62;
const VIEW_W = 130;

/** 上から見た簡易図（単位 mm、前が上） */
export function MachineDiagram({ build, parts, stats, maxWidthMm, maxLengthMm, onSlotClick, activeSlot, cog }: Props) {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const get = (id: string | null) => (id ? byId.get(id) : undefined);
  const s = build.slots;
  const chassisLen = (get(s.chassis) ? specValue(get(s.chassis)!.spec, 'lengthMm') : null) ?? 150;
  const tireD = (get(s.tire) && specValue(get(s.tire)!.spec, 'diameterMm')) || 26;

  const viewH = Math.max(chassisLen, maxLengthMm ?? 0) + 40;
  const cx = VIEW_W / 2;
  const top = (viewH - chassisLen) / 2;
  const bottom = top + chassisLen;
  const frontY = top + 4;
  const rearY = bottom - 4;
  const wheelY = [top + chassisLen * 0.2, top + chassisLen * 0.8];
  /** 前軸 0〜後軸 100 の % を図の y 座標にする */
  const axleY = (pct: number) => wheelY[0] + ((wheelY[1] - wheelY[0]) * pct) / 100;
  const motorPos = (get(s.chassis) && specValue(get(s.chassis)!.spec, 'motorPosPct')) ?? DEFAULT_MOTOR_POS;
  const motorH = chassisLen * 0.18;
  const motorY = Math.min(Math.max(axleY(motorPos) - motorH / 2, top + 6), bottom - motorH - 6);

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
              x={side < 0 ? cx - CHASSIS_W / 2 - 12 : cx + CHASSIS_W / 2 + 2}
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
        <rect x={cx - CHASSIS_W / 2} y={top} width={CHASSIS_W} height={chassisLen} rx={8} className={get(s.chassis) ? 'dg-chassis' : 'dg-empty'} />
      </g>

      {/* 電池 */}
      <g className={`dg-hit${activeSlot === 'battery' ? ' is-active' : ''}`} onClick={() => onSlotClick('battery')}>
        <title>{get(s.battery)?.name ?? '電池未装着'}</title>
        {[-1, 1].map((side) => (
          <rect key={side} x={cx + side * (motorPos > 25 && motorPos < 75 ? 19 : 8) - 7} y={top + chassisLen * 0.32} width={14} height={chassisLen * 0.34} rx={6} className={get(s.battery) ? 'dg-battery' : 'dg-empty'} />
        ))}
      </g>

      {/* モーター・ギア */}
      <g className={`dg-hit${activeSlot === 'motor' ? ' is-active' : ''}`} onClick={() => onSlotClick('motor')}>
        <title>{get(s.motor)?.name ?? 'モーター未装着'}</title>
        <rect x={cx - 10} y={motorY} width={20} height={motorH} rx={4} className={get(s.motor) ? 'dg-motor' : 'dg-empty'} />
      </g>
      <g className={`dg-hit${activeSlot === 'gear' ? ' is-active' : ''}`} onClick={() => onSlotClick('gear')}>
        <title>{get(s.gear)?.name ?? 'ギア未装着'}</title>
        <circle cx={cx + 17} cy={motorY + motorH / 2} r={6} className={get(s.gear) ? 'dg-gear' : 'dg-empty'} />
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
