// 점으로 된 3D 구슬 (thinking-orbs, MIT © Jakub Antalik — https://github.com/Jakubantalik/thinking-orbs).
// 라이브러리는 64px·20px 두 크기만 다듬어져 있어서, 큰 구슬은 64px 설계를 그대로 캔버스에서 확대해 그려요(점이 흐려지지 않게 벡터로).
// 작은 크기(갤러리)는 라이브러리의 ThinkingOrb 부품을 그대로 써요.
import { useEffect, useRef } from "react";
import { MODE_DRAWS, resolvePreset, type OrbState } from "thinking-orbs";

export type { OrbState };
export const DOT_STATES: { id: OrbState; label: string }[] = [
  { id: "breathing", label: "숨쉬기" },
  { id: "working", label: "작업 중" },
  { id: "searching", label: "찾는 중" },
  { id: "solving", label: "푸는 중" },
  { id: "listening", label: "듣는 중" },
  { id: "connecting", label: "잇는 중" },
  { id: "weaving", label: "엮는 중" },
  { id: "composing", label: "쓰는 중" },
  { id: "shaping", label: "모양 바꾸기" },
];

const isDarkPage = () => document.documentElement.dataset.theme === "dark";
const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 큰 점 구슬. dark를 주면 그 색으로 고정(밝은 점 = true), 안 주면 앱 밝기를 따라가요. */
export function DotOrb({ state, speed = 1, dark, className }: { state: OrbState; speed?: number; dark?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { mode, speed: base, opts } = resolvePreset(state, 64);
    const draw = MODE_DRAWS[mode];
    let css = 0;
    let dpr = 1;
    let useDark = dark ?? isDarkPage();
    const fit = () => {
      css = canvas.clientWidth || 300;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(css * dpr);
      canvas.height = Math.round(css * dpr);
    };
    const frame = (t: number) => {
      const k = (css / 64) * dpr;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, 64, 64);
      draw(ctx, 64, t, useDark, opts);
    };
    fit();
    const now = () => (performance.now() / 1000) * base * speed;
    if (reducedMotion()) {
      frame(0.6);
      return;
    }
    let raf = 0;
    let on = true;
    const loop = () => {
      frame(now());
      if (on) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        on = false;
        cancelAnimationFrame(raf);
      } else if (!on) {
        on = true;
        raf = requestAnimationFrame(loop);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    const mo = dark === undefined ? new MutationObserver(() => (useDark = isDarkPage())) : null;
    mo?.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      on = false;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
      mo?.disconnect();
    };
  }, [state, speed, dark]);
  return <canvas ref={ref} className={`dot-orb${className ? ` ${className}` : ""}`} aria-hidden="true" />;
}
