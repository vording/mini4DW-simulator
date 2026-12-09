import { useEffect, useRef } from 'react';

/** 背景の星空。軽くするため動かさず、画面サイズが変わったときだけ描き直す */
export function Starfield() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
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
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const a = 0.25 + s.z * 0.55 + Math.sin(s.tw) * 0.15;
        ctx.fillStyle = `rgba(${120 + s.z * 100}, ${210 + s.z * 45}, 255, ${a})`;
        ctx.fillRect(s.x, s.y, 0.6 + s.z * 1.4, 0.6 + s.z * 1.4);
      }
    };
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        resize();
        draw();
      }, 150);
    };
    resize();
    draw();
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  return <canvas ref={ref} className="starfield" aria-hidden />;
}
