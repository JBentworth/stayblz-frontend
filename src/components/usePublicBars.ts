import { useEffect } from "react";
import { setBarColours } from "../theme";

/**
 * The phone's status bar takes the colour at the top of the page: white (or its dark twin) on account pages,
 * the page colour on the other public pages. The signed-in app gets its own colours back afterwards.
 */
const BARS = {
  panel: { light: "#ffffff", dark: "#141d1a" },
  page: { light: "#f4f6f5", dark: "#0e1513" },
};
export default function usePublicBars(kind: keyof typeof BARS) {
  useEffect(() => {
    setBarColours(BARS[kind]);
    return () => setBarColours(null);
  }, [kind]);
}
