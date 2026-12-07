import { useEffect, useMemo, useRef } from 'react';
import { chassisLayout, type CenterOfGravity } from '../../logic/cog';
import { buildScene, type Face, type Vec3 } from '../../logic/scene3d';
import type { MachineBuild, Part } from '../../types';

interface Props {
  build: MachineBuild;
  parts: Part[];
  maxWidthMm: number | null;
  cog?: CenterOfGravity | null;
}

const DEG = Math.PI / 180;
/** 見る向き：斜め前から少し見下ろす（固定） */
const CAMERA = { yaw: -32 * DEG, pitch: 20 * DEG };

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

/** 斜めから見たスケルトン（ホログラム風）の立体図。見た目だけで操作はしない */
export function Machine3D({ build, parts, maxWidthMm, cog }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const scene = useMemo(() => {
    const sc = buildScene(build, parts, { maxWidthMm });
    return { ...sc, normals: sc.faces.map(normalOf) };
  }, [build, parts, maxWidthMm]);
  const cogPoint = useMemo<Vec3 | null>(() => {
    if (!cog) return null;
    const lay = chassisLayout(parts.find((p) => p.id === build.slots.chassis));
    return [lay.wheelbaseMm / 2 - (cog.xPct / 100) * lay.wheelbaseMm, cog.heightMm, 0];
  }, [cog, build.slots.chassis, parts]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = r.width;
      const h = r.height;
      if (w === 0 || h === 0) return;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const { faces, normals, groundLines, radius, topY } = scene;
      const cam = CAMERA;
      const sp = Math.sin(cam.pitch);
      const cp = Math.cos(cam.pitch);
      const top = topY * cp + radius * sp;
      const bottom = -radius * sp;
      const scale = Math.min((w * 0.94) / (2 * radius), (h * 0.86) / Math.max(top - bottom, 1)) * dpr;
      const ox = (w * dpr) / 2;
      const oy = (h * dpr) / 2 + ((top + bottom) / 2) * scale;
      const toScreen = (p: Vec3): [number, number] => {
        const [X, Y] = project(p, cam);
        return [ox + X * scale, oy - Y * scale];
      };

      drawHoloBackground(ctx, canvas.width, canvas.height, ox, radius * scale, oy, dpr);

      // 台座（地面の円）
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const [x, y] = toScreen([Math.cos(a) * radius * 1.04, 0, Math.sin(a) * radius * 1.04]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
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

      // 面：裏の面も含めて全部の線を光らせる（加算合成なので描く順は関係ない）
      const cyw = Math.cos(cam.yaw);
      const syw = Math.sin(cam.yaw);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineJoin = 'round';
      faces.forEach((f: Face, i) => {
        const n = normals[i];
        const nz = n[0] * syw + n[2] * cyw;
        const nX = n[0] * cyw - n[2] * syw;
        const nY = n[1] * cp - nz * sp;
        const nD = n[1] * sp + nz * cp;
        const isFront = nD >= -1e-6;
        const light = isFront ? Math.max(0, nX * LIGHT[0] + nY * LIGHT[1] + nD * LIGHT[2]) : 0;
        const path = new Path2D();
        f.pts.forEach((p, k) => {
          const [x, y] = toScreen(p);
          if (k === 0) path.moveTo(x, y);
          else path.lineTo(x, y);
        });
        path.closePath();
        const [cr, cg, cb] = holoTint(f.color);
        ctx.fillStyle = `rgba(${cr},${cg},${cb},${isFront ? 0.03 + 0.06 * light : 0.015})`;
        ctx.fill(path);
        // 光のにじみ（太く薄い線）と芯（細く明るい線）
        ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.09)`;
        ctx.lineWidth = 3.2 * dpr;
        ctx.stroke(path);
        ctx.strokeStyle = `rgba(${Math.min(255, cr + 90)},${Math.min(255, cg + 70)},255,${isFront ? 0.5 : 0.2})`;
        ctx.lineWidth = 0.7 * dpr;
        ctx.stroke(path);
      });
      ctx.globalCompositeOperation = 'source-over';

      // 重心
      if (cogPoint) {
        const [x, y] = toScreen(cogPoint);
        const rr = 4 * dpr;
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 1.6 * dpr;
        ctx.stroke();
      }
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [scene, cogPoint]);

  return (
    <div ref={wrapRef} className="m3d-stage">
      <canvas ref={canvasRef} className="m3d-canvas" role="img" aria-label="マシンの立体図（スケルトン表示）" />
    </div>
  );
}
