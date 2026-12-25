/** Keep the Stayblz AI sheet inside the visible visualViewport when the iPhone keyboard is up. */

export const KEYBOARD_SHRINK_PX = 120;
export const IOS_ACCESSORY_FALLBACK = 56;

export type VisualBox = {
  innerHeight: number;
  visualHeight: number;
  visualOffsetTop: number;
  accessory?: number;
};

export type OrbViewportFit = {
  keyboardOpen: boolean;
  bottom: number;
  height: number;
};

export function keyboardOpenForViewport(box: VisualBox) {
  const visibleBottom = box.visualOffsetTop + box.visualHeight;
  const bottomInset = Math.max(0, box.innerHeight - visibleBottom);
  return box.innerHeight - box.visualHeight > KEYBOARD_SHRINK_PX || bottomInset > 80;
}

/** Bottom offset and height that keep the sheet above the keyboard and the iOS ^ ˅ ✓ bar. */
export function orbViewportFit(box: VisualBox): OrbViewportFit {
  const visibleBottom = box.visualOffsetTop + box.visualHeight;
  const bottomInset = Math.max(0, box.innerHeight - visibleBottom);
  if (!keyboardOpenForViewport(box)) return { keyboardOpen: false, bottom: 0, height: 0 };
  const accessory = Math.max(0, box.accessory ?? 0);
  return {
    keyboardOpen: true,
    bottom: Math.round(bottomInset + accessory),
    height: Math.max(180, Math.round(box.visualHeight - accessory)),
  };
}

export function readOrbAccessory() {
  if (typeof document === "undefined") return 0;
  const root = document.documentElement;
  const raw = Number.parseFloat(getComputedStyle(root).getPropertyValue("--kb-accessory"));
  const measured = Number.isFinite(raw) ? raw : 0;
  if (root.classList.contains("ios")) return Math.max(measured, IOS_ACCESSORY_FALLBACK);
  return measured;
}

export function readOrbViewportFit(view: Window = window): OrbViewportFit {
  const vv = view.visualViewport;
  const visualHeight = vv?.height ?? view.innerHeight;
  const visualOffsetTop = vv?.offsetTop ?? 0;
  const open = keyboardOpenForViewport({
    innerHeight: view.innerHeight,
    visualHeight,
    visualOffsetTop,
  });
  return orbViewportFit({
    innerHeight: view.innerHeight,
    visualHeight,
    visualOffsetTop,
    accessory: open ? readOrbAccessory() : 0,
  });
}
