import { useEffect, useRef } from "react";

export type OrbMotion = "idle" | "listening" | "thinking" | "speaking";

const EMERALD = "13, 159, 116";
const MINT = "95, 227, 169";
const TEAL = "67, 198, 192";
const COBALT = "59, 108, 246";
const AQUA = "6, 182, 212";

function motionOf(state: OrbMotion) {
  if (state === "listening") return { speed: 1.28, orbit: 0.32, bloom: 1.04, pulse: true, tight: false };
  if (state === "thinking") return { speed: 2.7, orbit: 0.18, bloom: 0.94, pulse: false, tight: true };
  if (state === "speaking") return { speed: 1.02, orbit: 0.4, bloom: 1.2, pulse: true, tight: false };
  return { speed: 0.52, orbit: 0.3, bloom: 1.02, pulse: false, tight: false };
}

function paint(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, state: OrbMotion, reduced: boolean) {
  const cx = width / 2;
  const cy = height / 2;
  const pad = Math.min(width, height) * 0.12;
  const radius = Math.min(width, height) / 2 - pad;
  const motion = motionOf(state);
  const t = reduced ? 0.85 : time;
  const orbit = reduced ? 0.7 : t * motion.speed;
  const breath = reduced ? 1 : 1 + Math.sin(t * (state === "idle" ? 1.35 : 2.4)) * (state === "thinking" ? 0.05 : 0.035);

  ctx.clearRect(0, 0, width, height);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  const base = ctx.createRadialGradient(cx - radius * 0.18, cy - radius * 0.22, radius * 0.08, cx, cy, radius);
  base.addColorStop(0, "#147a62");
  base.addColorStop(0.48, "#0b4f45");
  base.addColorStop(1, "#06241f");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  const lobes = [
    { rgb: EMERALD, phase: 0.15, dist: motion.orbit, size: motion.tight ? 0.4 : 0.6 },
    { rgb: COBALT, phase: 2.25, dist: motion.orbit * 1.08, size: motion.tight ? 0.38 : 0.52 },
    { rgb: AQUA, phase: 4.35, dist: motion.orbit * 0.92, size: motion.tight ? 0.42 : 0.56 },
    { rgb: MINT, phase: 1.4, dist: motion.orbit * 0.55, size: motion.tight ? 0.28 : 0.38 },
    { rgb: TEAL, phase: 3.4, dist: motion.orbit * 0.72, size: motion.tight ? 0.3 : 0.44 },
    { rgb: EMERALD, phase: 5.2, dist: motion.orbit * 0.4, size: motion.tight ? 0.22 : 0.3 },
  ];

  ctx.globalCompositeOperation = "lighter";
  for (const lobe of lobes) {
    const angle = orbit + lobe.phase;
    const wobble = reduced ? 0 : Math.sin(t * (motion.tight ? 3.2 : 1.6) + lobe.phase) * radius * 0.05;
    const dist = radius * lobe.dist * motion.bloom * breath + wobble;
    const x = cx + Math.cos(angle) * dist;
    const y = cy + Math.sin(angle * 1.08 + lobe.phase * 0.2) * dist;
    const rad = radius * lobe.size * breath;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, rad);
    glow.addColorStop(0, `rgba(${lobe.rgb}, ${state === "thinking" ? 0.98 : 0.92})`);
    glow.addColorStop(0.45, `rgba(${lobe.rgb}, 0.55)`);
    glow.addColorStop(1, `rgba(${lobe.rgb}, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";

  const sheen = ctx.createRadialGradient(cx - radius * 0.32, cy - radius * 0.42, 0, cx - radius * 0.18, cy - radius * 0.28, radius * 0.78);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.62)");
  sheen.addColorStop(0.28, "rgba(255, 255, 255, 0.16)");
  sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);

  const shade = ctx.createRadialGradient(cx, cy + radius * 0.35, radius * 0.1, cx, cy, radius);
  shade.addColorStop(0, "rgba(2, 12, 18, 0)");
  shade.addColorStop(1, "rgba(2, 12, 18, 0.28)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, radius - 0.8, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.46)";
  ctx.lineWidth = Math.max(1.2, width * 0.028);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius + 1.4, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(13, 159, 116, 0.34)";
  ctx.lineWidth = Math.max(1, width * 0.018);
  ctx.stroke();

  if (!reduced && motion.pulse) {
    for (let i = 0; i < 2; i += 1) {
      const wave = ((t * (state === "speaking" ? 1.35 : 0.95) + i * 0.48) % 1);
      const ringR = radius + pad * (0.15 + wave * 0.95);
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = i === 0 ? `rgba(${EMERALD}, ${0.55 * (1 - wave)})` : `rgba(${COBALT}, ${0.48 * (1 - wave)})`;
      ctx.lineWidth = Math.max(1.2, width * 0.02);
      ctx.stroke();
    }
  }
}

export default function OrbGlass({ state, className }: { state: OrbMotion; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let running = true;
    const started = performance.now();

    const resize = () => {
      const css = Math.max(canvas.clientWidth, canvas.clientHeight, 24);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const next = Math.round(css * dpr);
      if (canvas.width !== next || canvas.height !== next) {
        canvas.width = next;
        canvas.height = next;
      }
    };

    const draw = (now: number) => {
      if (!running) return;
      resize();
      paint(ctx, canvas.width, canvas.height, (now - started) / 1000, stateRef.current, reduced);
      if (!reduced && !document.hidden) frame = window.requestAnimationFrame(draw);
    };

    const onVis = () => {
      if (!document.hidden && !reduced) {
        window.cancelAnimationFrame(frame);
        frame = window.requestAnimationFrame(draw);
      }
    };

    resize();
    draw(performance.now());
    const observer = new ResizeObserver(() => {
      resize();
      if (reduced) draw(performance.now());
    });
    observer.observe(canvas);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      running = false;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={canvasRef} className={className ?? "ai-orb-canvas"} aria-hidden="true" />;
}
