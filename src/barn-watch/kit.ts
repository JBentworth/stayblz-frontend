/** Recommended Barn Watch kit. Update prices and Amazon links here. */
export const KIT_PRICE_NOTE = "Prices as of Dec 31, 2026, may change";

export type KitItem = {
  id: string;
  name: string;
  price: number;
  href: string;
  note?: string;
  optional?: boolean;
  perCamera?: boolean;
};

export const BARN_WATCH_KIT: KitItem[] = [
  {
    id: "camera",
    name: "Reolink RLC-810A camera",
    price: 84.99,
    href: "https://www.amazon.com/dp/B07K74GWX5",
    perCamera: true,
  },
  {
    id: "switch-8",
    name: "TP-Link TL-SG1210MP 8-port PoE switch",
    price: 119.99,
    href: "https://www.amazon.com/dp/B09HGQN8TJ",
    note: "Up to 8 cameras",
  },
  {
    id: "switch-16",
    name: "TP-Link TL-SG1218MP 16-port",
    price: 169.99,
    href: "https://www.amazon.com/dp/B0897WD95L",
    note: "Up to 16 cameras",
  },
  {
    id: "box",
    name: "Beelink MINI S12 Pro N100 barn box",
    price: 299,
    href: "https://www.amazon.com/dp/B08RYYZSZQ",
  },
  {
    id: "ups",
    name: "APC BE600M1 UPS",
    price: 83.99,
    href: "https://www.amazon.com/dp/B01FWAZEIU",
    optional: true,
  },
  {
    id: "cat6",
    name: "Outdoor Cat6 100ft",
    price: 53.98,
    href: "https://www.amazon.com/dp/B0873WMNPG",
    optional: true,
  },
];

export function kitForCameraCount(count: number, extras: { ups?: boolean; cat6?: boolean } = {}) {
  const cameras = Math.min(16, Math.max(1, Math.round(count)));
  const camera = BARN_WATCH_KIT.find((item) => item.id === "camera")!;
  const sw = BARN_WATCH_KIT.find((item) => item.id === (cameras > 8 ? "switch-16" : "switch-8"))!;
  const box = BARN_WATCH_KIT.find((item) => item.id === "box")!;
  const ups = BARN_WATCH_KIT.find((item) => item.id === "ups")!;
  const cat6 = BARN_WATCH_KIT.find((item) => item.id === "cat6")!;
  const lines = [
    { ...box, qty: 1, lineTotal: box.price },
    { ...camera, qty: cameras, lineTotal: camera.price * cameras },
    { ...sw, qty: 1, lineTotal: sw.price },
  ];
  if (extras.ups) lines.push({ ...ups, qty: 1, lineTotal: ups.price });
  if (extras.cat6) lines.push({ ...cat6, qty: cameras, lineTotal: cat6.price * cameras });
  const total = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  return { cameras, lines, total };
}

export function money(amount: number): string {
  return `$${amount.toFixed(2)}`;
}
