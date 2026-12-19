/**
 * PixeoCommerce Stalls: a small, real QR encoder (byte mode, error level M, versions 1 to 6).
 * That holds up to 106 bytes, far more than any stall link needs.
 */

/** [data bytes per block, blocks, error-correction bytes per block] for versions 1 to 6 at level M. */
const VERSIONS: Array<[number, number, number]> = [
  [16, 1, 10],
  [28, 1, 16],
  [44, 1, 26],
  [32, 2, 18],
  [43, 2, 24],
  [27, 4, 16],
];

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x;
  LOG[x] = i;
  x = x & 0x80 ? (x << 1) ^ 0x11d : x << 1;
}
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function errorCorrection(data: number[], count: number): number[] {
  let generator = [1];
  for (let i = 0; i < count; i++) {
    const next = new Array<number>(generator.length + 1).fill(0);
    generator.forEach((g, j) => {
      next[j] ^= g;
      next[j + 1] ^= mul(g, EXP[i]);
    });
    generator = next;
  }
  const rest = [...data, ...new Array<number>(count).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const factor = rest[i];
    if (factor) generator.forEach((g, j) => (rest[i + j] ^= mul(g, factor)));
  }
  return rest.slice(data.length);
}

export function qrMaskBit(mask: number, r: number, c: number): boolean {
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

function penalty(m: boolean[][]): number {
  const size = m.length;
  let score = 0;
  let dark = 0;
  const lines = [...m, ...m.map((_, c) => m.map((row) => row[c]))];
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    const text = line.map((on) => (on ? "1" : "0")).join("");
    for (let i = 0; i + 11 <= size; i++) {
      const part = text.slice(i, i + 11);
      if (part === "10111010000" || part === "00001011101") score += 40;
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (m[r][c]) dark++;
      if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) score += 3;
    }
  }
  return score + Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
}

/** The QR squares for some text (true is dark), without the white border. Null when it is too long. */
export function encodeQr(text: string): boolean[][] | null {
  const bytes = Array.from(new TextEncoder().encode(text));
  const index = VERSIONS.findIndex(([per, blocks]) => per * blocks - 2 >= bytes.length);
  if (index < 0) return null;
  const [per, blocks, ecc] = VERSIONS[index];
  const size = 21 + index * 4;

  let stream = `0100${bytes.length.toString(2).padStart(8, "0")}`;
  for (const b of bytes) stream += b.toString(2).padStart(8, "0");
  stream += "0000";
  const data: number[] = [];
  for (let i = 0; i < stream.length; i += 8) data.push(parseInt(stream.slice(i, i + 8), 2));
  for (let pad = 0xec; data.length < per * blocks; pad ^= 0xec ^ 0x11) data.push(pad);

  const dataBlocks = Array.from({ length: blocks }, (_, b) => data.slice(b * per, (b + 1) * per));
  const eccBlocks = dataBlocks.map((block) => errorCorrection(block, ecc));
  const words: number[] = [];
  for (let i = 0; i < per; i++) for (const block of dataBlocks) words.push(block[i]);
  for (let i = 0; i < ecc; i++) for (const block of eccBlocks) words.push(block[i]);

  const grid: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const fixed: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const set = (r: number, c: number, on: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid[r][c] = on;
    fixed[r][c] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [r0, c0] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        set(r0 + r, c0 + c, ring !== 2 && ring !== 4);
      }
    }
  }
  if (index > 0) {
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) set(size - 7 + r, size - 7 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
    }
  }

  const writeFormat = (target: boolean[][] | null, mask: number) => {
    let rem = mask;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    const bits = ((mask << 10) | rem) ^ 0x5412;
    const put = (r: number, c: number, on: boolean) => {
      if (target) target[r][c] = on;
      else fixed[r][c] = true;
    };
    for (let i = 0; i < 15; i++) {
      const on = ((bits >> i) & 1) === 1;
      // Beside the top-left corner.
      if (i < 6) put(i, 8, on);
      else if (i < 8) put(i + 1, 8, on);
      else if (i === 8) put(8, 7, on);
      else put(8, 14 - i, on);
      // Split over the other two corners.
      if (i < 8) put(8, size - 1 - i, on);
      else put(size - 15 + i, 8, on);
    }
    put(size - 8, 8, true);
  };
  writeFormat(null, 0);

  const bitAt = (i: number) => (i >> 3 < words.length ? ((words[i >> 3] >> (7 - (i & 7))) & 1) === 1 : false);
  let position = 0;
  let up = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i++) {
      const r = up ? size - 1 - i : i;
      for (const c of [right, right - 1]) if (!fixed[r][c]) grid[r][c] = bitAt(position++);
    }
    up = !up;
  }

  let best: boolean[][] | null = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = grid.map((row, r) => row.map((on, c) => (fixed[r][c] ? on : on !== qrMaskBit(mask, r, c))));
    writeFormat(candidate, mask);
    const score = penalty(candidate);
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}
