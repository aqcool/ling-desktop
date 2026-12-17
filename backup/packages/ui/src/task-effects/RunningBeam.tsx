import { useEffect, useRef, useState, useId, useEffectEvent } from "react";
import { useLingStore } from "@/store/StoreProvider.js";
import { palettes, type Palette } from "./appearance.js";
import { initBeamGl } from "./beamShader.js";

function uploadPalette(palette: Palette, el: HTMLElement) {
  const colors = new Float32Array(32);
  const stops = palettes[palette];
  if (palette === "accent") {
    const probe = document.createElement("canvas").getContext("2d");
    if (!probe) return colors;
    probe.fillStyle = getComputedStyle(el).color;
    probe.fillRect(0, 0, 1, 1);
    const rgb = probe.getImageData(0, 0, 1, 1).data;
    for (let i = 0; i < 3; i++) {
      const channel = rgb[i]! / 255;
      colors[i] = colors[i + 8] = channel;
      colors[i + 4] = Math.min(1, channel * 1.18 + 0.12);
    }
    colors[3] = colors[11] = 0.32;
    colors[7] = 1;
  } else {
    for (const [i, hex] of stops.entries()) {
      const rgb = parseInt(hex.slice(1), 16);
      colors.set([(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, 1], i * 4);
    }
  }
  return colors;
}

// 光弧与输入壳同级，避免 overflow-hidden 切掉边缘光晕，定位不包含引用和队列。
export function ComposerBeam({ active }: { active: boolean }) {
  const {
    composerPalette: palette,
    composerSpeed: speed,
    thickness,
  } = useLingStore((state) => state.beamAppearance);
  const [mounted, setMounted] = useState(active);
  const [fallback, setFallback] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const id = useId();
  const visible = active || mounted;
  const refresh = useRef<() => void>(undefined);
  useEffect(() => {
    // 切换任务时保留同一个着色器和相位，淡出结束再释放。无动画时不会有 transitionend。
    if (active) setMounted(true);
    else if (!host.current?.getAnimations().length) setMounted(false);
  }, [active]);
  const pad = Math.max(6, Math.ceil((4.4 * thickness) / 100 + 1.6));
  const settings = useEffectEvent(() => ({ palette, speed, thickness, pad }));
  useEffect(() => {
    refresh.current?.();
  }, [palette, speed, thickness]);
  useEffect(() => {
    const layer = host.current;
    const shell = layer?.previousElementSibling;
    if (!visible || !layer || !shell) return;
    const motion = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)");
    let frame = 0,
      last = 0,
      phase = 0.62;
    let inView = false,
      disposed = false;
    let velocity = 1;
    let shader: ReturnType<typeof initBeamGl> = null;
    const canvas = layer.querySelector("canvas");
    const arc = layer.querySelector("rect");
    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    }
    function lost() {
      stop();
      setFallback(true);
    }
    function tick(now: number) {
      if (!shader || disposed) return;
      const interval = document.hasFocus() ? 1000 / 60 : 100;
      if (last && now - last < interval - 1) {
        frame = requestAnimationFrame(tick);
        return;
      }
      const { gl, loc } = shader;
      phase = (phase + (Math.min(100, now - (last || now)) * velocity) / 2800) % 1;
      last = now;
      gl.uniform1f(loc.phase, phase);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      if (disposed) return;
      stop();
      const play = inView && motion.matches && !document.hidden;
      if (!play && layer?.dataset.active === "false") setMounted(false);
      if (arc) arc.style.animationPlayState = play ? "running" : "paused";
      if (!layer || !shell || !play) return;
      const { palette, speed, thickness, pad } = settings();
      velocity = speed / 100;
      const { width: w, height: h } = shell.getBoundingClientRect();
      if (!w || !h) return;
      const radius = Math.min(
        parseFloat(getComputedStyle(shell).borderTopLeftRadius) || 0,
        w / 2,
        h / 2,
      );
      if (arc) {
        arc.setAttribute("rx", String(radius));
        layer.dataset.renderer = "svg";
        return;
      }
      if (!canvas) return;
      shader ??= initBeamGl(canvas);
      if (!shader) {
        lost();
        return;
      }
      const { gl, loc } = shader;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round((w + 2 * pad) * dpr);
      canvas.height = Math.round((h + 2 * pad) * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const dark = document.documentElement.classList.contains("dark");
      gl.uniform2f(loc.res, canvas.width, canvas.height);
      gl.uniform2f(loc.size, w, h);
      gl.uniform1f(loc.dpr, dpr);
      gl.uniform1f(loc.pad, pad);
      gl.uniform1f(loc.radius, radius);
      gl.uniform1f(loc.arc, 0.34);
      gl.uniform1f(loc.glow, ((dark ? 12.5 : 9) * thickness) / 100);
      gl.uniform1f(loc.thickness, thickness / 100);
      gl.uniform1f(loc.intensity, dark ? 0.96 : 0.9);
      gl.uniform1f(loc.fade, 1);
      gl.uniform1f(loc.dark, dark ? 1 : 0);
      gl.uniform4fv(loc.colors, uploadPalette(palette, layer));
      gl.uniform1i(loc.count, palettes[palette].length);
      layer.dataset.renderer = "webgl";
      frame = requestAnimationFrame(tick);
    }
    refresh.current = sync;
    const resize = new ResizeObserver(sync);
    resize.observe(shell);
    const view = new IntersectionObserver(([entry]) => {
      inView = !!entry?.isIntersecting;
      sync();
    });
    view.observe(layer);
    const theme = new MutationObserver(sync);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    canvas?.addEventListener("webglcontextlost", lost);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      disposed = true;
      refresh.current = undefined;
      stop();
      view.disconnect();
      resize.disconnect();
      theme.disconnect();
      canvas?.removeEventListener("webglcontextlost", lost);
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
      if (shader) {
        const { gl, prog, buf } = shader;
        gl.deleteBuffer(buf);
        gl.deleteProgram(prog);
      }
    };
  }, [visible, fallback]);
  if (!visible) return null;
  return (
    <div
      ref={host}
      aria-hidden="true"
      data-composer-beam=""
      data-active={active}
      data-palette={palette}
      className="pointer-events-none absolute inset-0 z-[1] text-icon-blue"
      onTransitionEnd={(event) => {
        if (!active && event.propertyName === "opacity") setMounted(false);
      }}
    >
      {fallback ? (
        <svg className="absolute inset-0 size-full overflow-visible">
          <defs>
            <linearGradient id={id}>
              {palettes[palette].map((color, i, all) => (
                <stop key={i} offset={i / (all.length - 1)} stopColor={color} />
              ))}
            </linearGradient>
          </defs>
          <rect
            width="100%"
            height="100%"
            pathLength={100}
            strokeDasharray="34 66"
            fill="none"
            stroke={`url(#${id})`}
            strokeWidth={(1.5 * thickness) / 100}
            style={{ animationDuration: 280 / speed + "s" }}
          />
        </svg>
      ) : (
        <canvas
          className="absolute"
          style={{
            inset: -pad,
            width: `calc(100% + ${pad * 2}px)`,
            height: `calc(100% + ${pad * 2}px)`,
          }}
        />
      )}
    </div>
  );
}
