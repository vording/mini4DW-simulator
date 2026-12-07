import { useEffect, useRef } from 'react';

/** 背景の星空（ゆっくり流れる粒子）。視差効果を減らす設定では静止 */
export function Starfield() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    let stars: { x: number; y: number; z: number; tw: number }[] = [];
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((w * h) / 9000);
      stars = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, z: Math.random(), tw: Math.random() * Math.PI * 2 }));
    };
    resize();
    window.addEventListener('resize', resize);
    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(64, now - last) / 1000;
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        if (!reduce) {
          s.x -= (4 + s.z * 18) * dt;
          s.tw += dt * (1 + s.z * 2);
          if (s.x < 0) {
            s.x = w;
            s.y = Math.random() * h;
          }
        }
        const a = 0.25 + s.z * 0.55 + Math.sin(s.tw) * 0.15;
        ctx.fillStyle = `rgba(${120 + s.z * 100}, ${210 + s.z * 45}, 255, ${a})`;
        ctx.fillRect(s.x, s.y, 0.6 + s.z * 1.4, 0.6 + s.z * 1.4);
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);
  return <canvas ref={ref} className="starfield" aria-hidden />;
}
