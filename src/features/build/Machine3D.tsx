import { useEffect, useMemo, useRef, useState } from 'react';
import type { BuildStats } from '../../logic/build';
import { chassisLayout, type CenterOfGravity } from '../../logic/cog';
import { buildScene, type Face, type Vec3 } from '../../logic/scene3d';
import type { MachineBuild, Part } from '../../types';
import { Icon } from '../../components/Icon';
import type { SlotKey } from './PartShelf';

interface Props {
  build: MachineBuild;
  parts: Part[];
  stats: BuildStats;
  maxWidthMm: number | null;
  onSlotClick: (slot: SlotKey) => void;
  activeSlot: SlotKey | null;
  cog?: CenterOfGravity | null;
}

const DEG = Math.PI / 180;
const VIEWS = {
  side: { label: '横', yaw: 0, pitch: 8 * DEG },
  angle: { label: '斜め', yaw: -35 * DEG, pitch: 24 * DEG },
  front: { label: '前', yaw: 90 * DEG, pitch: 10 * DEG },
  top: { label: '上', yaw: -90 * DEG, pitch: 88 * DEG },
} as const;
type ViewKey = keyof typeof VIEWS;
/** 自動回転の速さ（ラジアン/秒）。約 25 秒で1周 */
const SPIN = 0.25;

interface Camera {
  yaw: number;
  pitch: number;
}

/** 回転させて画面に写す。X = 右、Y = 上、D = 手前 */
function project(p: Vec3, cam: Camera): [number, number, number] {
  const cy = Math.cos(cam.yaw);
  const sy = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);
  const X = p[0] * cy - p[2] * sy;
  const zr = p[0] * sy + p[2] * cy;
  return [X, p[1] * cp - zr * sp, p[1] * sp + zr * cp];
}

function normalOf(f: Face): Vec3 {
  // ニューウェル法（多角形の法線）
  let nx = 0;
  let ny = 0;
  let nz = 0;
  const n = f.pts.length;
  for (let i = 0; i < n; i++) {
    const a = f.pts[i];
    const b = f.pts[(i + 1) % n];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const len = Math.hypot(nx, ny, nz) || 1;
  let v: Vec3 = [nx / len, ny / len, nz / len];
  if (f.center) {
    const c = centroid(f.pts);
    const out = (c[0] - f.center[0]) * v[0] + (c[1] - f.center[1]) * v[1] + (c[2] - f.center[2]) * v[2];
    if (out < 0) v = [-v[0], -v[1], -v[2]];
  }
  return v;
}

function centroid(pts: Vec3[]): Vec3 {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of pts) {
    x += p[0];
    y += p[1];
    z += p[2];
  }
  return [x / pts.length, y / pts.length, z / pts.length];
}

const LIGHT = (() => {
  const v = [-0.35, 0.8, 0.5];
  const l = Math.hypot(...v);
  return v.map((x) => x / l) as Vec3;
})();


type RenderMode = 'skeleton' | 'solid';
const MODE_KEY = 'mini4wd-app/m3dMode';
function readPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writePref(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    // 保存できなくても表示は切り替える
  }
}

/** パーツの色を青いホログラムの色合いに寄せる（明るさの違いだけ残す） */
function holoTint(c: [number, number, number]): [number, number, number] {
  const lum = (0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]) / 255;
  const k = 0.55 + 0.6 * lum;
  return [Math.round(30 * k), Math.round(120 * k), Math.round(255 * Math.min(1, k))];
}

/** ホログラムの背景：暗い背景に縦の光の筋（位置は固定の乱数） */
const STREAKS = Array.from({ length: 70 }, (_, i) => {
  const r = (n: number) => {
    const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  return { x: r(1) * 2 - 1, w: 0.4 + r(2) * 1.6, a: 0.04 + r(3) * 0.16, top: r(4) * 0.5, len: 0.4 + r(5) * 0.6 };
});
function drawHoloBackground(ctx: CanvasRenderingContext2D, W: number, H: number, cx: number, halfW: number, groundY: number, dpr: number) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#02050d');
  bg.addColorStop(1, '#050d1f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  for (const s of STREAKS) {
    const x = cx + s.x * halfW * 1.05;
    const y0 = H * s.top;
    const y1 = Math.min(H, y0 + H * s.len);
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, 'rgba(40, 120, 255, 0)');
    g.addColorStop(0.6, `rgba(40, 130, 255, ${s.a})`);
    g.addColorStop(1, 'rgba(40, 130, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y0, s.w * dpr, y1 - y0);
  }
  // 床から立ちのぼる光
  const glow = ctx.createRadialGradient(cx, groundY, 0, cx, groundY, halfW * 1.2);
  glow.addColorStop(0, 'rgba(50, 140, 255, 0.22)');
  glow.addColorStop(1, 'rgba(50, 140, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
}

/** 横から見て回る立体図。ドラッグで回転、パーツをタップするとそのスロットを選ぶ */
export function Machine3D({ build, parts, stats, maxWidthMm, onSlotClick, activeSlot, cog }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduceMotion = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const [spinning, setSpinning] = useState(!reduceMotion);
  const [showBody, setShowBody] = useState(true);
  const [hoverLabel, setHoverLabel] = useState<string | null>(null);
  const [mode, setMode] = useState<RenderMode>(() => (readPref(MODE_KEY) === 'solid' ? 'solid' : 'skeleton'));
  const changeMode = (m: RenderMode) => {
    setMode(m);
    writePref(MODE_KEY, m);
  };
  const hasBody = build.slots.others.some((id) => parts.find((p) => p.id === id)?.category === 'ボディ');

  const scene = useMemo(() => {
    const sc = buildScene(build, parts, { showBody, maxWidthMm });
    // 法線は回転しても変わらないので先に計算しておく
    return { ...sc, normals: sc.faces.map(normalOf), centroids: sc.faces.map((f) => centroid(f.pts)) };
  }, [build, parts, showBody, maxWidthMm]);
  const cogPoint = useMemo<Vec3 | null>(() => {
    if (!cog) return null;
    const lay = chassisLayout(parts.find((p) => p.id === build.slots.chassis));
    return [lay.wheelbaseMm / 2 - (cog.xPct / 100) * lay.wheelbaseMm, cog.heightMm, 0];
  }, [cog, build.slots.chassis, parts]);

  // 描画ループから最新の値を読むための ref
  const state = useRef({
    cam: { yaw: VIEWS.angle.yaw, pitch: VIEWS.angle.pitch } as Camera,
    spinning,
    scene,
    cogPoint,
    activeSlot,
    hoverSlot: null as SlotKey | null,
    mode,
    dirty: true,
    hits: [] as { path: Path2D; slot?: SlotKey; label?: string; see: boolean }[],
    drag: null as null | { x: number; y: number; yaw: number; pitch: number; moved: boolean },
  });
  state.current.spinning = spinning;
  state.current.scene = scene;
  state.current.cogPoint = cogPoint;
  state.current.activeSlot = activeSlot;
  state.current.mode = mode;
  state.current.dirty = true;

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    let visible = true;
    let size = { w: 0, h: 0, dpr: 1 };

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      size = { w: r.width, h: r.height, dpr };
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      state.current.dirty = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      state.current.dirty = true;
    });
    io.observe(wrap);

    const draw = () => {
      const st = state.current;
      const { w, h, dpr } = size;
      if (w === 0 || h === 0) return;
      const { faces, normals, centroids, groundLines, radius, topY } = st.scene;
      const cam = st.cam;
      const style = getComputedStyle(canvas);
      const accent = style.color || '#38bdf8';
      const sp = Math.sin(cam.pitch);
      const cp = Math.cos(cam.pitch);
      const top = topY * cp + radius * sp;
      const bottom = -radius * sp;
      const scale = Math.min((w * 0.94) / (2 * radius), (h * 0.84) / Math.max(top - bottom, 1)) * dpr;
      const ox = (w * dpr) / 2;
      const oy = (h * dpr) / 2 + ((top + bottom) / 2) * scale;
      const toScreen = (p: Vec3): [number, number, number] => {
        const [X, Y, D] = project(p, cam);
        return [ox + X * scale, oy - Y * scale, D];
      };

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const skeleton = st.mode === 'skeleton';
      if (skeleton) drawHoloBackground(ctx, canvas.width, canvas.height, ox, radius * scale, oy, dpr);

      // 回転台（地面）
      const disc: [number, number][] = [];
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const [x, y] = toScreen([Math.cos(a) * radius * 1.04, 0, Math.sin(a) * radius * 1.04]);
        disc.push([x, y]);
      }
      ctx.beginPath();
      disc.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      if (skeleton) {
        const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, radius * scale * 1.05);
        g.addColorStop(0, 'rgba(40, 130, 255, 0.28)');
        g.addColorStop(1, 'rgba(40, 130, 255, 0.02)');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = 'rgba(90, 170, 255, 0.25)';
        ctx.lineWidth = 4 * dpr;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(150, 210, 255, 0.8)';
        ctx.lineWidth = 1 * dpr;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(120, 160, 220, 0.08)';
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1 * dpr;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // 前の向きを示す印
      {
        const [x0, y0] = toScreen([radius * 0.9, 0, 0]);
        const [x1, y1] = toScreen([radius * 1.04, 0, 0]);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        const mark = skeleton ? '#9fd4ff' : accent;
        ctx.strokeStyle = mark;
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();
        ctx.fillStyle = mark;
        ctx.font = `${11 * dpr}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        const [xl, yl] = toScreen([radius * 1.12, 0, 0]);
        ctx.fillText('前', xl, yl + 4 * dpr);
      }
      // 影
      ctx.beginPath();
      const shadowHalf = radius * 0.32;
      const lenHalf = radius * 0.8;
      [[lenHalf, -shadowHalf], [lenHalf, shadowHalf], [-lenHalf, shadowHalf], [-lenHalf, -shadowHalf]].forEach(([x, z], i) => {
        const [sx, sy] = toScreen([x, 0, z]);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fillStyle = skeleton ? 'rgba(60, 150, 255, 0.10)' : 'rgba(0, 0, 0, 0.18)';
      ctx.fill();
      // レギュレーションの全幅
      for (const l of groundLines) {
        const [ax, ay] = toScreen(l.a);
        const [bx, by] = toScreen(l.b);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.setLineDash(l.dashed ? [5 * dpr, 4 * dpr] : []);
        ctx.strokeStyle = `rgb(${l.color.join(',')})`;
        ctx.lineWidth = 1.2 * dpr;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 面：奥から順に塗る
      const cyw = Math.cos(cam.yaw);
      const syw = Math.sin(cam.yaw);
      const order: { i: number; d: number; light: number }[] = [];
      for (let i = 0; i < faces.length; i++) {
        const n = normals[i];
        const nz = n[0] * syw + n[2] * cyw;
        const nX = n[0] * cyw - n[2] * syw;
        const nY = n[1] * cp - nz * sp;
        let nD = n[1] * sp + nz * cp;
        let lx = nX;
        let ly = nY;
        if (nD < -1e-6) {
          if (!faces[i].twoSided) continue;
          nD = -nD;
          lx = -lx;
          ly = -ly;
        }
        const light = Math.max(0, lx * LIGHT[0] + ly * LIGHT[1] + nD * LIGHT[2]);
        order.push({ i, d: project(centroids[i], cam)[2], light });
      }
      order.sort((a, b) => a.d - b.d);
      const hits: typeof st.hits = [];
      const highlight = st.hoverSlot ?? st.activeSlot;
      if (skeleton) {
        // スケルトン：裏の面も含めて全部の線を光らせる（加算合成なので描く順は関係ない）
        const paths = faces.map((f) => {
          const path = new Path2D();
          f.pts.forEach((p, k) => {
            const [x, y] = toScreen(p);
            if (k === 0) path.moveTo(x, y);
            else path.lineTo(x, y);
          });
          path.closePath();
          return path;
        });
        const front = new Map(order.map((o) => [o.i, o.light]));
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineJoin = 'round';
        for (let i = 0; i < faces.length; i++) {
          const f = faces[i];
          const light = front.get(i);
          const isFront = light !== undefined;
          const hot = !!highlight && f.slot === highlight;
          const [r, g, b] = hot ? [120, 230, 255] : holoTint(f.color);
          ctx.fillStyle = `rgba(${r},${g},${b},${isFront ? 0.03 + 0.06 * (light ?? 0) : 0.015})`;
          ctx.fill(paths[i]);
          // 光のにじみ（太く薄い線）と芯（細く明るい線）
          ctx.strokeStyle = `rgba(${r},${g},${b},${hot ? 0.35 : 0.09})`;
          ctx.lineWidth = (hot ? 5 : 3.2) * dpr;
          ctx.stroke(paths[i]);
          ctx.strokeStyle = `rgba(${Math.min(255, r + 90)},${Math.min(255, g + 70)},255,${hot ? 1 : isFront ? 0.5 : 0.2})`;
          ctx.lineWidth = (hot ? 1.3 : 0.7) * dpr;
          ctx.stroke(paths[i]);
        }
        ctx.globalCompositeOperation = 'source-over';
        for (const { i } of order) {
          const f = faces[i];
          if (f.slot) hits.push({ path: paths[i], slot: f.slot as SlotKey, label: f.label, see: f.alpha < 1 });
        }
      }
      for (const { i, light } of skeleton ? [] : order) {
        const f = faces[i];
        const path = new Path2D();
        f.pts.forEach((p, k) => {
          const [x, y] = toScreen(p);
          if (k === 0) path.moveTo(x, y);
          else path.lineTo(x, y);
        });
        path.closePath();
        const k = 0.42 + 0.68 * light;
        const [r, g, b] = f.color.map((c) => Math.min(255, Math.round(c * k)));
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fill(path);
        // 隙間が見えないように同じ色で縁取る
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 0.6 * dpr;
        if (f.alpha >= 1) ctx.stroke(path);
        if (highlight && f.slot === highlight) {
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.4 * dpr;
          ctx.stroke(path);
        }
        ctx.globalAlpha = 1;
        if (f.slot) hits.push({ path, slot: f.slot as SlotKey, label: f.label, see: f.alpha < 1 });
      }
      st.hits = hits;

      // 重心（透かして表示）
      if (st.cogPoint) {
        const [x, y] = toScreen(st.cogPoint);
        const r = 5 * dpr;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - r, y);
        ctx.lineTo(x + r, y);
        ctx.moveTo(x, y - r);
        ctx.lineTo(x, y + r);
        ctx.lineWidth = 1.2 * dpr;
        ctx.stroke();
        const [gx, gy] = toScreen([st.cogPoint[0], 0, 0]);
        ctx.beginPath();
        ctx.moveTo(x, y + r);
        ctx.lineTo(gx, gy);
        ctx.setLineDash([2 * dpr, 3 * dpr]);
        ctx.strokeStyle = 'rgba(225, 29, 72, 0.7)';
        ctx.stroke();
        ctx.setLineDash([]);
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = state.current;
      if (visible) {
        if (st.spinning && !st.drag) {
          st.cam.yaw += SPIN * dt;
          st.dirty = true;
        }
        if (st.dirty) {
          st.dirty = false;
          draw();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  const hitAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const r = canvas.getBoundingClientRect();
    const dpr = canvas.width / Math.max(r.width, 1);
    const x = (clientX - r.left) * dpr;
    const y = (clientY - r.top) * dpr;
    const hits = state.current.hits;
    // 半透明のボディは中のパーツを優先して選べるように、最後に調べる
    for (const see of [false, true]) {
      for (let i = hits.length - 1; i >= 0; i--) if (hits[i].see === see && ctx.isPointInPath(hits[i].path, x, y)) return hits[i];
    }
    return null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const cam = state.current.cam;
    state.current.drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, moved: false };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const st = state.current;
    const d = st.drag;
    if (d) {
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) > 4) {
        d.moved = true;
        setSpinning(false);
      }
      if (d.moved) {
        st.cam.yaw = d.yaw + dx * 0.012;
        st.cam.pitch = Math.max(-2 * DEG, Math.min(88 * DEG, d.pitch + dy * 0.008));
        st.dirty = true;
      }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    const hit = hitAt(e.clientX, e.clientY);
    const slot = hit?.slot ?? null;
    if (slot !== st.hoverSlot) {
      st.hoverSlot = slot;
      st.dirty = true;
      setHoverLabel(hit?.label ?? null);
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = state.current.drag;
    state.current.drag = null;
    if (d && !d.moved) {
      const hit = hitAt(e.clientX, e.clientY);
      if (hit?.slot) onSlotClick(hit.slot);
    }
  };
  const onPointerLeave = () => {
    if (state.current.hoverSlot) {
      state.current.hoverSlot = null;
      state.current.dirty = true;
      setHoverLabel(null);
    }
  };

  const setView = (v: ViewKey) => {
    setSpinning(false);
    state.current.cam = { yaw: VIEWS[v].yaw, pitch: VIEWS[v].pitch };
    state.current.dirty = true;
  };

  const width = stats.dims.widthMm.value;
  const widthNg = maxWidthMm !== null && width !== null && width > maxWidthMm;
  return (
    <div className="m3d">
      <div
        ref={wrapRef}
        className={`m3d-stage${mode === 'skeleton' ? ' is-skeleton' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (state.current.drag = null)}
        onPointerLeave={onPointerLeave}
      >
        <canvas ref={canvasRef} className="m3d-canvas" role="img" aria-label={`マシンの立体図：全幅 ${width ?? '不明'}mm`} />
        <div className="m3d-readout m3d-readout--left">
          <span className={widthNg ? 'is-ng' : ''}>
            全幅 {width ?? '—'}
            <small>mm</small>
          </span>
          {cog && (
            <span>
              重心 高さ {cog.heightMm.toFixed(1)}
              <small>mm</small>
            </span>
          )}
        </div>
        <div className="m3d-readout m3d-readout--right">
          <span className="m3d-speed">{stats.topSpeedKmh === null ? '—' : stats.topSpeedKmh.toFixed(1)}</span>
          <small>km/h</small>
        </div>
        {hoverLabel && <div className="m3d-tip">{hoverLabel}</div>}
      </div>
      <div className="m3d-controls">
        <button type="button" className="btn btn--sm btn--outline" onClick={() => setSpinning((x) => !x)} aria-pressed={spinning}>
          <Icon name="cyclone" size="1.1em" />
          {spinning ? '回転を止める' : '回す'}
        </button>
        <div className="seg" role="group" aria-label="表示">
          {(
            [
              ['skeleton', 'スケルトン'],
              ['solid', 'ソリッド'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" className={`chip chip--sm${mode === k ? ' is-active' : ''}`} aria-pressed={mode === k} onClick={() => changeMode(k)}>
              {label}
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="見る向き">
          {(Object.keys(VIEWS) as ViewKey[]).map((k) => (
            <button key={k} type="button" className="chip chip--sm" onClick={() => setView(k)}>
              {VIEWS[k].label}
            </button>
          ))}
        </div>
        {hasBody && (
          <label className="m3d-check">
            <input type="checkbox" checked={showBody} onChange={(e) => setShowBody(e.target.checked)} />
            ボディ
          </label>
        )}
        <span className="m3d-hint">ドラッグで回転・パーツをタップで選ぶ</span>
      </div>
    </div>
  );
}
