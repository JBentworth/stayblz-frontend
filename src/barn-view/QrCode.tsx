import { useMemo } from "react";
import { qrMatrix } from "./qr";

export default function QrCode({ text, size = 220 }: { text: string; size?: number }) {
  const matrix = useMemo(() => qrMatrix(text), [text]);
  const n = matrix.length || 21;
  const quiet = 2;
  const dim = n + quiet * 2;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${dim} ${dim}`} width={size} height={size} role="img" aria-label="QR code">
      {matrix.flatMap((row, r) =>
        row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={c + quiet} y={r + quiet} width={1} height={1} /> : null)),
      )}
    </svg>
  );
}
