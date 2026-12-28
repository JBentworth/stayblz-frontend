/** Compact QR encoder for short Barn View links. Byte mode, error correction M. */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function mul(a: number, b: number) {
  return a && b ? EXP[LOG[a] + LOG[b]] : 0;
}

function rsGenerator(degree: number) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= mul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: number[], degree: number) {
  const gen = rsGenerator(degree);
  const ecc = new Array(degree).fill(0);
  for (const value of data) {
    const factor = value ^ ecc[0];
    ecc.shift();
    ecc.push(0);
    for (let i = 0; i < degree; i++) ecc[i] ^= mul(gen[i + 1], factor);
  }
  return ecc;
}

const VERSIONS = [
  { version: 1, size: 21, data: 16, ecc: 10, blocks: 1 },
  { version: 2, size: 25, data: 28, ecc: 16, blocks: 1 },
  { version: 3, size: 29, data: 44, ecc: 26, blocks: 1 },
  { version: 4, size: 33, data: 64, ecc: 18, blocks: 2 },
  { version: 5, size: 37, data: 86, ecc: 24, blocks: 2 },
  { version: 6, size: 41, data: 108, ecc: 16, blocks: 4 },
];

function chooseVersion(byteLength: number) {
  for (const version of VERSIONS) {
    if (byteLength + 2 <= version.data) return version;
  }
  return VERSIONS[VERSIONS.length - 1];
}

function bitsToBytes(bits: number[]) {
  const bytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0;
    for (let j = 0; j < 8; j++) value = (value << 1) | (bits[i + j] ?? 0);
    bytes.push(value);
  }
  return bytes;
}

function encodeData(text: string, version: (typeof VERSIONS)[number]) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const bits: number[] = [0, 1, 0, 0];
  const len = bytes.length;
  for (let i = 7; i >= 0; i--) bits.push((len >> i) & 1);
  for (const value of bytes) {
    for (let i = 7; i >= 0; i--) bits.push((value >> i) & 1);
  }
  const capacity = version.data * 8;
  for (let i = 0; i < 4 && bits.length < capacity; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = bitsToBytes(bits);
  const pads = [0xec, 0x11];
  let pad = 0;
  while (data.length < version.data) data.push(pads[pad++ % 2]);
  return data.slice(0, version.data);
}

function interleave(data: number[], version: (typeof VERSIONS)[number]) {
  const blockData = Math.floor(version.data / version.blocks);
  const shortBlocks = version.blocks - (version.data % version.blocks);
  const blocks: number[][] = [];
  const eccs: number[][] = [];
  let offset = 0;
  for (let i = 0; i < version.blocks; i++) {
    const size = blockData + (i < shortBlocks ? 0 : 1);
    const block = data.slice(offset, offset + size);
    offset += size;
    blocks.push(block);
    eccs.push(rsEncode(block, version.ecc));
  }
  const out: number[] = [];
  const max = Math.max(...blocks.map((block) => block.length));
  for (let i = 0; i < max; i++) {
    for (const block of blocks) if (i < block.length) out.push(block[i]);
  }
  for (let i = 0; i < version.ecc; i++) {
    for (const ecc of eccs) out.push(ecc[i]);
  }
  return out;
}

function alignmentPositions(version: number) {
  if (version === 1) return [];
  const size = VERSIONS[version - 1].size;
  return [6, size - 7];
}

function reservedMask(size: number, version: number) {
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));
  const mark = (r: number, c: number) => {
    if (r >= 0 && c >= 0 && r < size && c < size) reserved[r][c] = true;
  };
  const finder = (r: number, c: number) => {
    for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) mark(r + y, c + x);
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);
  for (let i = 0; i < size; i++) {
    mark(6, i);
    mark(i, 6);
  }
  for (const r of alignmentPositions(version)) {
    for (const c of alignmentPositions(version)) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) mark(r + y, c + x);
    }
  }
  for (let i = 0; i < 9; i++) {
    mark(8, i);
    mark(i, 8);
  }
  for (let i = 0; i < 8; i++) {
    mark(8, size - 1 - i);
    mark(size - 1 - i, 8);
  }
  mark(size - 8, 8);
  return reserved;
}

function drawFinders(grid: number[][], size: number) {
  const place = (r: number, c: number) => {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const edge = y === 0 || y === 6 || x === 0 || x === 6;
        const core = y >= 2 && y <= 4 && x >= 2 && x <= 4;
        grid[r + y][c + x] = edge || core ? 1 : 0;
      }
    }
  };
  place(0, 0);
  place(0, size - 7);
  place(size - 7, 0);
  for (let i = 8; i < size - 8; i++) {
    grid[6][i] = i % 2 === 0 ? 1 : 0;
    grid[i][6] = i % 2 === 0 ? 1 : 0;
  }
}

function drawAlignments(grid: number[][], version: number, size: number) {
  for (const r of alignmentPositions(version)) {
    for (const c of alignmentPositions(version)) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
      for (let y = -2; y <= 2; y++) {
        for (let x = -2; x <= 2; x++) {
          grid[r + y][c + x] = Math.max(Math.abs(y), Math.abs(x)) !== 1 ? 1 : 0;
        }
      }
    }
  }
}

function maskBit(mask: number, r: number, c: number) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function formatBits(mask: number) {
  let data = (0b00 << 3) | mask; // M
  let bits = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((bits >> i) & 1) bits ^= 0x537 << (i - 10);
  }
  return ((data << 10) | bits) ^ 0x5412;
}

function drawFormat(grid: number[][], size: number, mask: number) {
  const bits = formatBits(mask);
  const put = (r: number, c: number, i: number) => {
    grid[r][c] = (bits >> i) & 1;
  };
  for (let i = 0; i < 6; i++) put(8, i, 14 - i);
  put(8, 7, 8);
  put(8, 8, 7);
  put(7, 8, 6);
  for (let i = 0; i < 6; i++) put(5 - i, 8, 5 - i);
  for (let i = 0; i < 8; i++) put(size - 1 - i, 8, 14 - i);
  for (let i = 0; i < 7; i++) put(8, size - 7 + i, 6 - i);
  grid[size - 8][8] = 1;
}

function placeData(grid: number[][], reserved: boolean[][], data: number[], mask: number) {
  const size = grid.length;
  const bits: number[] = [];
  for (const value of data) for (let i = 7; i >= 0; i--) bits.push((value >> i) & 1);
  const version = size === 21 ? 1 : size === 25 ? 2 : size === 29 ? 3 : size === 33 ? 4 : size === 37 ? 5 : 6;
  if (version >= 2) for (let i = 0; i < 7; i++) bits.push(0);
  let bit = 0;
  let upward = true;
  for (let c = size - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let i = 0; i < size; i++) {
      const r = upward ? size - 1 - i : i;
      for (const dc of [0, -1]) {
        const cc = c + dc;
        if (reserved[r][cc]) continue;
        const value = bits[bit++] ?? 0;
        grid[r][cc] = maskBit(mask, r, cc) ? value ^ 1 : value;
      }
    }
    upward = !upward;
  }
}

function penalty(grid: number[][]) {
  const size = grid.length;
  let score = 0;
  for (let r = 0; r < size; r++) {
    let run = 1;
    for (let c = 1; c < size; c++) {
      if (grid[r][c] === grid[r][c - 1]) run++;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    if (run >= 5) score += run - 2;
  }
  return score;
}

export function qrMatrix(text: string): boolean[][] {
  const version = chooseVersion(new TextEncoder().encode(text).length);
  const data = interleave(encodeData(text, version), version);
  const size = version.size;
  let best: number[][] | null = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const grid = Array.from({ length: size }, () => Array(size).fill(0));
    const reserved = reservedMask(size, version.version);
    drawFinders(grid, size);
    drawAlignments(grid, version.version, size);
    placeData(grid, reserved, data, mask);
    drawFormat(grid, size, mask);
    const score = penalty(grid);
    if (score < bestScore) {
      bestScore = score;
      best = grid;
    }
  }
  return (best ?? []).map((row) => row.map((cell) => cell === 1));
}

export function qrSvg(text: string, size = 220) {
  const matrix = qrMatrix(text);
  const n = matrix.length || 21;
  const quiet = 2;
  const dim = n + quiet * 2;
  const cells = matrix
    .flatMap((row, r) => row.map((on, c) => (on ? `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>` : "")))
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" role="img" aria-label="QR code">${cells}</svg>`;
}
