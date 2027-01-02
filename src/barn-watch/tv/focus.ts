const CONTROL = "[data-tv-control]:not([disabled])";

export function tvControls(root: ParentNode = document): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(CONTROL)].filter((node) => node.offsetParent !== null || node === document.activeElement);
}

export function moveTvFocus(direction: "next" | "prev" | "up" | "down" | "left" | "right", root: ParentNode = document): void {
  const nodes = tvControls(root);
  if (!nodes.length) return;
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const index = active ? nodes.indexOf(active) : -1;
  if (direction === "next" || direction === "right" || direction === "down") {
    nodes[(index + 1 + nodes.length) % nodes.length]?.focus();
    return;
  }
  nodes[(index - 1 + nodes.length) % nodes.length]?.focus();
}

export function activateTvControl(): void {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.matches(CONTROL)) active.click();
}
