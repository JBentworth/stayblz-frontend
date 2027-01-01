/**
 * Keeps the phone tab bar, the Stayblz AI orb above it, and the sticky header where they belong.
 *
 * iPhone Safari has repeatedly anchored position:fixed / sticky bars to a box that scrolls with the
 * page (html/body/#root at height:100% before #494, the grid shell before #501, and again on
 * Jan 1, 2027 on the Overview page). Desktop WebKit does not reproduce it, so CSS-only fixes kept
 * slipping back. This watch measures where each bar really is and, only when it has drifted from
 * its place in the visible area, shifts it back with a transform. When CSS places it correctly
 * nothing is changed.
 */
const PHONE = "(max-width: 900px)";
const TOLERANCE = 2;
/** Same shrink viewport.ts uses to decide the keyboard is up. */
const KEYBOARD_PX = 120;
const SETTLE_MS = 1000;

let started = false;
let headerRestTop: number | null = null;

function isPhone(): boolean {
  return window.matchMedia(PHONE).matches;
}

function keyboardOpen(): boolean {
  const root = document.documentElement;
  if (root.classList.contains("kb-open")) return true;
  const vv = window.visualViewport;
  if (!vv || Math.abs(vv.scale - 1) > 0.01) return false;
  return window.innerHeight - vv.height > KEYBOARD_PX;
}

/** Bottom edge the tab bar should sit on. Layout viewport, unless iOS left the page drifted. */
function dockBottom(): number {
  const vv = window.visualViewport;
  if (
    document.documentElement.classList.contains("vv-drift") &&
    vv &&
    Math.abs(vv.scale - 1) <= 0.01
  ) {
    return Math.max(0, vv.offsetTop) + vv.height;
  }
  return window.innerHeight;
}

function shiftOf(el: HTMLElement): number {
  if (!el.dataset.pinShift) return 0;
  const inline = /translateY\((-?[\d.]+)px\)/.exec(el.style.transform);
  if (inline) return parseFloat(inline[1]);
  // WebKit can report the used value as a matrix even when we set translateY.
  const computed = getComputedStyle(el).transform;
  const matrix = /^matrix\(([-0-9eE.,\s]+)\)$/.exec(computed);
  if (matrix) {
    const parts = matrix[1].split(",").map((n) => parseFloat(n.trim()));
    if (parts.length === 6 && Number.isFinite(parts[5])) return parts[5];
  }
  const stored = parseFloat(el.dataset.pinShift);
  return Number.isFinite(stored) ? stored : 0;
}

function setShift(el: HTMLElement, dy: number) {
  if (Math.abs(dy) < 0.5) {
    // Only clear a transform this watch applied, so a correctly placed bar is left alone.
    if (el.dataset.pinShift) {
      el.style.removeProperty("transform");
      delete el.dataset.pinShift;
    }
    return;
  }
  const v = `translateY(${Math.round(dy * 100) / 100}px)`;
  if (el.style.transform !== v) el.style.transform = v;
  el.dataset.pinShift = String(Math.round(dy));
}

function shown(el: HTMLElement | null): el is HTMLElement {
  if (!el) return false;
  const cs = getComputedStyle(el);
  return cs.display !== "none" && cs.visibility !== "hidden";
}

function pinHeader(phone: boolean) {
  const header = document.querySelector<HTMLElement>(".gx-header");
  if (!header) return;
  if (!phone || keyboardOpen() || !shown(header) || getComputedStyle(header).position !== "sticky") {
    setShift(header, 0);
    return;
  }
  const naturalTop = header.getBoundingClientRect().top - shiftOf(header);
  // Remember where the header sits at the top of the page (8px + the status-bar inset on phones).
  if (window.scrollY <= 0 && naturalTop >= 0) headerRestTop = naturalTop;
  const rest = headerRestTop ?? Math.max(0, parseFloat(getComputedStyle(header).marginTop) || 0);
  const offset = document.documentElement.classList.contains("vv-drift")
    ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--vv-offset")) || 0
    : 0;
  const want = rest + offset;
  // Only pull it back when it has ridden up; never push it down past its resting place otherwise.
  const dy = want - naturalTop;
  setShift(header, dy > TOLERANCE ? dy : 0);
}

export function pinPhoneBars() {
  const phone = isPhone();
  pinHeader(phone);
  const bar = document.querySelector<HTMLElement>("body > .gx-tabbar");
  const safe = document.querySelector<HTMLElement>("body > .gx-tabbar-safe");
  const orbs = [...document.querySelectorAll<HTMLElement>("body > .ai-orb.ai-ask")];
  if (!phone || keyboardOpen() || !shown(bar) || getComputedStyle(bar).position !== "fixed") {
    for (const el of [bar, safe, ...orbs]) if (el) setShift(el, 0);
    return;
  }
  const safeH = safe && getComputedStyle(safe).display !== "none" ? safe.getBoundingClientRect().height : 0;
  // Where the bar's bottom edge belongs: just above the home-indicator strip.
  const wantBarBottom = dockBottom() - safeH;
  const naturalBarBottom = bar.getBoundingClientRect().bottom - shiftOf(bar);
  const dy = wantBarBottom - naturalBarBottom;
  const fix = Math.abs(dy) > TOLERANCE ? dy : 0;
  setShift(bar, fix);
  // The strip paints from the bar's bottom to the screen bottom; keep it with the bar.
  if (safe) setShift(safe, fix);
  for (const orb of orbs) {
    if (!shown(orb) || orb.classList.contains("is-docked") || getComputedStyle(orb).position !== "fixed") {
      setShift(orb, 0);
      continue;
    }
    const naturalOrbBottom = orb.getBoundingClientRect().bottom - shiftOf(orb);
    // Keep the orb's designed gap above the bar (both ride in the same containing block).
    let gap = naturalBarBottom - naturalOrbBottom;
    const barH = bar.getBoundingClientRect().height;
    // The orb belongs above the bar. If it sits on the bar (gap smaller than the bar), use the designed 16px gap.
    if (gap < barH + 4) gap = barH + 16;
    const d = wantBarBottom - gap - naturalOrbBottom;
    setShift(orb, Math.abs(d) > TOLERANCE ? d : 0);
  }
}

export function startTabbarPin() {
  if (started || typeof window === "undefined") return;
  started = true;
  let timer = 0;
  let raf = 0;
  let touching = false;
  let settleUntil = 0;

  const pinIfPhone = () => {
    if (document.hidden) return;
    pinPhoneBars();
  };

  const schedule = () => {
    if (timer) return;
    // setTimeout, not requestAnimationFrame: keep correcting even when frames are throttled.
    timer = window.setTimeout(() => {
      timer = 0;
      pinIfPhone();
      if (shifted()) bump();
    }, 16);
  };

  const shifted = () => !!document.querySelector("[data-pin-shift]");
  const keepAlive = () => touching || performance.now() < settleUntil || shifted();

  const tick = () => {
    raf = 0;
    if (document.hidden || !isPhone()) return;
    pinPhoneBars();
    // setTimeout, not rAF: WebKit can stall animation frames, and iOS can move fixed bars
    // without a scroll event. Run only while a finger/scroll is active, for 1s after, or
    // while a shift is holding a drifted bar. A correctly placed bar stays idle.
    if (keepAlive()) raf = window.setTimeout(tick, 16);
  };

  const bump = (ms = SETTLE_MS) => {
    if (!isPhone() || document.hidden) {
      touching = false;
      return;
    }
    settleUntil = Math.max(settleUntil, performance.now() + ms);
    if (!raf) raf = window.setTimeout(tick, 16);
  };

  window.addEventListener("scroll", () => {
    schedule();
    bump();
  }, { passive: true, capture: true });
  document.addEventListener("scroll", () => {
    schedule();
    bump();
  }, { passive: true, capture: true });
  window.addEventListener("resize", schedule);
  window.addEventListener("orientationchange", () => {
    headerRestTop = null;
    schedule();
    bump();
  });
  window.addEventListener("pageshow", schedule);
  window.addEventListener("touchstart", () => {
    touching = true;
    bump();
  }, { passive: true });
  const endTouch = () => {
    touching = false;
    schedule();
    bump();
  };
  window.addEventListener("touchend", endTouch, { passive: true });
  window.addEventListener("touchcancel", endTouch, { passive: true });
  window.visualViewport?.addEventListener("resize", () => {
    schedule();
    bump();
  });
  window.visualViewport?.addEventListener("scroll", () => {
    schedule();
    bump();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) schedule();
  });
  window.matchMedia(PHONE).addEventListener("change", () => {
    headerRestTop = null;
    schedule();
  });
  // Bars mount after sign-in and route changes; re-check when the DOM changes.
  const mo = new MutationObserver(schedule);
  mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  schedule();
}
