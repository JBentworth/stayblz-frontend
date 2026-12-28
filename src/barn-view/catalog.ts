import type { CompatibleCamera } from "./types";

/** Verified Amazon picks. Used when the API is offline or still catching up. */
export const COMPATIBLE_CAMERAS: CompatibleCamera[] = [
  {
    id: "reolink-rlc-520a",
    name: "Reolink RLC-520A (2.8mm)",
    badge: "Best budget cable camera",
    price: "$62.99",
    amazonUrl: "https://www.amazon.com/dp/B08LKC9BJ8",
    filter: "cable",
    connection: "Plugs into barn internet cable (Most reliable)",
    nightVision: "Great night vision for dark stalls",
    barnProof: "Dust & barn-proof",
    setupSteps: [
      "Plug the camera into the barn internet cable.",
      "Plug in the Stayblz Barn Box.",
      "Enter the 6-digit code from the box in Add camera.",
    ],
  },
  {
    id: "reolink-rlc-810a",
    name: "Reolink RLC-810A",
    badge: "Best 4K cable camera",
    price: "$84.99",
    amazonUrl: "https://www.amazon.com/dp/B07K74GWX5",
    filter: "cable",
    connection: "Plugs into barn internet cable (Most reliable)",
    nightVision: "Great night vision for dark stalls",
    barnProof: "Dust & barn-proof",
    setupSteps: [
      "Plug the camera into the barn internet cable.",
      "Plug in the Stayblz Barn Box.",
      "Pick this camera when the Barn Box finds it.",
    ],
  },
  {
    id: "reolink-e1-zoom",
    name: "Reolink E1 Zoom",
    badge: "Best Wi-Fi stall cam",
    price: "$109.99",
    amazonUrl: "https://www.amazon.com/dp/B07Z841XYD",
    filter: "wifi",
    connection: "Connects to barn Wi-Fi",
    nightVision: "Great night vision for dark stalls",
    barnProof: "Indoor stall camera",
    setupSteps: [
      "Plug the camera in near the stall.",
      "Connect it to barn Wi-Fi in the Reolink app.",
      "Add it in Stayblz with the Barn Box code.",
    ],
  },
  {
    id: "reolink-e1-pro",
    name: "Reolink E1 Pro",
    badge: "Mid-range Wi-Fi",
    price: "$64.99",
    amazonUrl: "https://www.amazon.com/dp/B07THQDSBD",
    filter: "wifi",
    connection: "Connects to barn Wi-Fi",
    nightVision: "Great night vision for dark stalls",
    barnProof: "Indoor stall camera",
    setupSteps: [
      "Plug the camera in and connect it to barn Wi-Fi.",
      "Enter the Stayblz Barn Box code.",
      "Pick the camera Stayblz finds.",
    ],
  },
  {
    id: "tapo-c210",
    name: "TP-Link Tapo C210",
    badge: "Budget indoor Wi-Fi",
    price: "$28.99",
    amazonUrl: "https://www.amazon.com/dp/B09Y8TLP25",
    filter: "wifi",
    connection: "Connects to barn Wi-Fi",
    nightVision: "Great night vision for dark stalls",
    barnProof: "Indoor stall only",
    setupSteps: [
      "Plug the camera in and connect it to barn Wi-Fi.",
      "Enter the Stayblz Barn Box code.",
      "Pick the Tapo camera Stayblz finds.",
    ],
  },
  {
    id: "reolink-e1-outdoor-se",
    name: "Reolink E1 Outdoor SE PoE",
    badge: "Best cable pan-and-tilt",
    price: "$119.99",
    amazonUrl: "https://www.amazon.com/dp/B0CYGC7SCM",
    filter: "cable",
    connection: "Plugs into barn internet cable (Most reliable)",
    nightVision: "Great night vision for dark stalls",
    barnProof: "Dust & barn-proof",
    setupSteps: [
      "Mount it where it can see the stall or aisle.",
      "Plug it into the barn internet cable.",
      "Add it with the Stayblz Barn Box.",
    ],
  },
  {
    id: "reolink-duo-floodlight",
    name: "Reolink Duo Floodlight PoE",
    badge: "Wide 180° aisle / paddock",
    price: "$161.49",
    amazonUrl: "https://www.amazon.com/dp/B0BJQ9FT24",
    filter: "cable",
    connection: "Plugs into barn internet cable (Most reliable)",
    nightVision: "Great night vision for dark stalls",
    barnProof: "Dust & barn-proof",
    setupSteps: [
      "Mount it high on the aisle or paddock.",
      "Plug it into the barn internet cable.",
      "Add it with the Stayblz Barn Box.",
    ],
  },
  {
    id: "glinet-spitz-plus",
    name: "GL.iNet GL-X2000 Spitz Plus 4G LTE Router",
    badge: "No-Wi-Fi barn router",
    price: "$175.99",
    amazonUrl: "https://www.amazon.com/dp/B0DMNB4VZ3",
    filter: "no_wifi",
    connection: "For barns with no Wi-Fi (uses cell signal)",
    nightVision: "Works with the stall cameras above",
    barnProof: "Barn internet helper",
    setupSteps: [
      "Put a cell SIM card in the router.",
      "Plug the router in at the barn.",
      "Connect the Barn Box and cameras to this router.",
    ],
  },
  {
    id: "starlink-mini",
    name: "Starlink Mini",
    badge: "Remote barn satellite",
    price: "$199.00",
    amazonUrl: "https://www.amazon.com/dp/B0DH3PLZ6N",
    filter: "no_wifi",
    connection: "For barns with no Wi-Fi",
    nightVision: "Works with the stall cameras above",
    barnProof: "Remote barn internet",
    setupSteps: [
      "Set Starlink Mini where it can see the sky.",
      "Connect the Barn Box to Starlink.",
      "Add cameras in Stayblz as usual.",
    ],
  },
];

export const WONT_WORK =
  "Ring, Blink, Google Nest, Arlo, and battery/solar cameras lock their video inside their own app and will not work with Stayblz.";

export const WONT_WORK_DETAIL =
  "Also skip Reolink battery or cell cameras (including Go PT Ultra), the basic Reolink E1, and battery Tapo cameras.";

export function camerasForFilter(filter: string, cameras: CompatibleCamera[] = COMPATIBLE_CAMERAS) {
  if (!filter || filter === "all") return cameras;
  return cameras.filter((camera) => camera.filter === filter);
}
