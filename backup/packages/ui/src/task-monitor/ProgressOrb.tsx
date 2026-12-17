import { useEffect, useRef } from "react";
import {
  drawMorphOrb,
  makeInitialOrbState,
  orbParticleTarget,
  type OrbShape,
} from "./orbGeometry.js";
export type { OrbShape } from "./orbGeometry.js";

const size = 40;
const channels = ["edge", "check", "stop", "err"] as const;
export function ProgressOrb({ shape }: { shape: OrbShape }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<ReturnType<typeof makeInitialOrbState> | null>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const scale = Math.min(2, window.devicePixelRatio);
    el.width = el.height = size * scale;
    ctx.scale(scale, scale);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const target = makeInitialOrbState(shape);
    const animated = shape !== "complete" && shape !== "stopped" && shape !== "error";
    // 只在帧回调中修改粒子，避免通过 React 状态逐帧触发监控栏和会话重绘。
    const st = (state.current ??= makeInitialOrbState(shape));
    st.mode = shape;
    st.targetX = st.targetY = 0;
    let frame = 0,
      last = 0,
      visible = false,
      disposed = false;
    function paint() {
      if (ctx)
        drawMorphOrb(
          ctx,
          size,
          st.particles,
          st.channels,
          st.t,
          document.documentElement.classList.contains("dark"),
          st.tiltX,
          st.tiltY,
        );
    }
    function tick(now: number) {
      if (disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      if (dt >= 1 / 60 - 0.001) {
        last = now;
        if (animated) st.t += dt;
        const k = 1 - Math.exp(-dt * 6.2);
        st.tiltX += (st.targetX - st.tiltX) * dt * 10;
        st.tiltY += (st.targetY - st.tiltY) * dt * 10;
        let delta = 0;
        st.particles.forEach((p, i) => {
          const to = orbParticleTarget(shape, i, st.t);
          for (const field of ["x", "y", "z", "a", "r"] as const) {
            const diff = to[field] - p[field];
            p[field] += diff * k;
            delta = Math.max(delta, Math.abs(diff));
          }
        });
        for (const field of channels) {
          const diff = target.channels[field] - st.channels[field];
          st.channels[field] += diff * k;
          delta = Math.max(delta, Math.abs(diff));
        }
        paint();
        if (!animated && delta < 0.004) return;
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (disposed) return;
      if (motion.matches || !document.hasFocus() || document.hidden || !visible) {
        if (motion.matches || !animated) Object.assign(st, target);
        paint();
        return;
      }
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      sync();
    });
    const theme = new MutationObserver(paint);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    observer.observe(el);
    window.addEventListener("focus", sync);
    window.addEventListener("blur", sync);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    sync();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      theme.disconnect();
      observer.disconnect();
      window.removeEventListener("focus", sync);
      window.removeEventListener("blur", sync);
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    };
  }, [shape]);
  return (
    <canvas
      ref={canvas}
      data-orb-shape={shape}
      aria-hidden="true"
      className="size-10 shrink-0"
      onPointerMove={(e) => {
        const st = state.current;
        if (!st) return;
        const rect = e.currentTarget.getBoundingClientRect();
        st.targetY = (((e.clientX - rect.left) / rect.width) * 2 - 1) * 0.28;
        st.targetX = -(((e.clientY - rect.top) / rect.height) * 2 - 1) * 0.28;
      }}
      onPointerLeave={() => {
        if (state.current) state.current.targetX = state.current.targetY = 0;
      }}
    />
  );
}
