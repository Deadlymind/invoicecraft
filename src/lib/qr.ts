/**
 * Draws QR codes (ISO/IEC 18004): bytes, error correction level M, versions 1 to 13.
 * That is all a SEPA payment code may use, and it keeps this file small enough to read.
 */

/** Per version at level M: error correction bytes per block, blocks of the short kind, data bytes in one, blocks of the long kind. */
const BLOCKS: readonly (readonly [ecc: number, short: number, data: number, long: number])[] = [
  [10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0], [16, 4, 27, 0], [18, 4, 31, 0],
  [22, 2, 38, 2], [22, 3, 36, 2], [26, 4, 43, 1], [30, 1, 50, 4], [22, 6, 36, 2], [22, 8, 37, 1],
];
/** Centres of the small squares that help a camera with bent paper. */
const ALIGNMENT: readonly (readonly number[])[] = [
  [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62],
];

/* Arithmetic in the field with 256 elements that Reed and Solomon's codes live in. */
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x = x & 0x80 ? (x << 1) ^ 0x11d : x << 1;
}
const times = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** The bytes that let a reader repair up to 15 % of the code. */
function correction(data: readonly number[], length: number): number[] {
  let generator = [1];
  for (let i = 0; i < length; i += 1) {
    const next = new Array<number>(generator.length + 1).fill(0);
    generator.forEach((value, at) => {
      next[at] ^= value;
      next[at + 1] ^= times(value, EXP[i]);
    });
    generator = next;
  }
  const rest = new Array<number>(length).fill(0);
  for (const byte of data) {
    const factor = byte ^ (rest.shift() ?? 0);
    rest.push(0);
    for (let i = 0; i < length; i += 1) rest[i] ^= times(generator[i + 1], factor);
  }
  return rest;
}

const capacity = ([, short, data, long]: (typeof BLOCKS)[number]) => short * data + long * (data + 1);

/** All bytes of the code in the order they are drawn, or null when the text does not fit. */
function codewords(bytes: Uint8Array): { version: number; words: number[] } | null {
  const index = BLOCKS.findIndex((plan, at) => 4 + (at + 1 < 10 ? 8 : 16) + bytes.length * 8 <= capacity(plan) * 8);
  if (index < 0) return null;
  const plan = BLOCKS[index];
  const version = index + 1;
  const room = capacity(plan);

  const bits: number[] = [];
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >> i) & 1);
  };
  put(0b0100, 4); // the text is written in bytes
  put(bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) put(byte, 8);
  put(0, Math.min(4, room * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((byte, bit) => (byte << 1) | bit, 0));
  for (let pad = 0xec; data.length < room; pad ^= 0xec ^ 0x11) data.push(pad);

  const [ecc, short, size, long] = plan;
  const blocks: number[][] = [];
  for (let block = 0, at = 0; block < short + long; block += 1) {
    const length = block < short ? size : size + 1;
    blocks.push(data.slice(at, at + length));
    at += length;
  }
  const checks = blocks.map((block) => correction(block, ecc));
  // A scratch then hurts every block a little instead of one block a lot.
  const words: number[] = [];
  for (let i = 0; i <= size; i += 1) for (const block of blocks) if (i < block.length) words.push(block[i]);
  for (let i = 0; i < ecc; i += 1) for (const check of checks) words.push(check[i]);
  return { version, words };
}

const MASKS: readonly ((row: number, column: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** Appends the remainder of a division by the given polynomial, as the standard asks for its small print. */
function withRemainder(value: number, generator: number, length: number): number {
  let rest = value << length;
  for (let bit = 31 - Math.clz32(rest); bit >= length; bit = 31 - Math.clz32(rest)) {
    rest ^= generator << (bit - length);
    if (!rest) break;
  }
  return (value << length) | rest;
}

/** How hard a pattern is for a camera: long runs, blocks, false corner marks, too dark or too light. */
function penalty(grid: readonly Uint8Array[]): number {
  const size = grid.length;
  let score = 0;
  let dark = 0;
  const lines = [...grid.map((row) => Array.from(row)), ...grid.map((_, c) => grid.map((row) => row[c]))];
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= size; i += 1) {
      if (i < size && line[i] === line[i - 1]) run += 1;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    const text = line.join("");
    for (const pattern of ["10111010000", "00001011101"]) for (let at = text.indexOf(pattern); at >= 0; at = text.indexOf(pattern, at + 1)) score += 40;
  }
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      dark += grid[r][c];
      if (r + 1 < size && c + 1 < size && grid[r][c] === grid[r][c + 1] && grid[r][c] === grid[r + 1][c] && grid[r][c] === grid[r + 1][c + 1]) score += 3;
    }
  }
  return score + Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
}

/** The code as rows of 0 and 1, without the white border around it. Null when the text is too long. */
export function qrMatrix(text: string): Uint8Array[] | null {
  const made = codewords(new TextEncoder().encode(text));
  if (!made) return null;
  const { version, words } = made;
  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () => new Uint8Array(size));
  const fixed = Array.from({ length: size }, () => new Uint8Array(size));
  const set = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid[r][c] = dark ? 1 : 0;
    fixed[r][c] = 1;
  };

  for (let i = 0; i < size; i += 1) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [top, left] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        set(top + r, left + c, ring !== 2 && ring !== 4);
      }
    }
  }
  const centres = ALIGNMENT[version - 1];
  const last = centres.at(-1);
  for (const r of centres) {
    for (const c of centres) {
      // The three corners already have their large squares.
      if ((r === 6 && c === 6) || (r === 6 && c === last) || (r === last && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr += 1) for (let dc = -2; dc <= 2; dc += 1) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }
  }
  if (version >= 7) {
    const info = withRemainder(version, 0x1f25, 12);
    for (let i = 0; i < 18; i += 1) {
      const dark = ((info >> i) & 1) === 1;
      set(Math.floor(i / 3), size - 11 + (i % 3), dark);
      set(size - 11 + (i % 3), Math.floor(i / 3), dark);
    }
  }
  const drawFormat = (mask: number) => {
    const info = withRemainder(mask, 0x537, 10) ^ 0x5412; // level M is 00, so only the mask is written
    for (let i = 0; i < 15; i += 1) {
      const dark = ((info >> i) & 1) === 1;
      if (i < 6) set(i, 8, dark);
      else if (i < 8) set(i + 1, 8, dark);
      else set(size - 15 + i, 8, dark);
      if (i < 8) set(8, size - 1 - i, dark);
      else if (i < 9) set(8, 7, dark);
      else set(8, 14 - i, dark);
    }
    set(size - 8, 8, true);
  };
  drawFormat(0);

  // Two columns at a time, from the right, up and down again.
  let bit = 0;
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right -= 1;
    for (let i = 0; i < size; i += 1) {
      const r = up ? size - 1 - i : i;
      for (const c of [right, right - 1]) {
        if (fixed[r][c]) continue;
        grid[r][c] = ((words[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1;
        bit += 1;
      }
    }
  }

  const flip = (mask: number) => {
    for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) if (!fixed[r][c] && MASKS[mask](r, c)) grid[r][c] ^= 1;
  };
  let best = 0;
  let lowest = Infinity;
  for (let mask = 0; mask < MASKS.length; mask += 1) {
    flip(mask);
    drawFormat(mask);
    const score = penalty(grid);
    if (score < lowest) [best, lowest] = [mask, score];
    flip(mask);
  }
  flip(best);
  drawFormat(best);
  return grid;
}

/** The dark modules as one path, drawn in a box of the given modules per side. Runs are joined, so no hairlines show between them. */
export function qrPath(grid: readonly Uint8Array[]): string {
  let path = "";
  grid.forEach((row, r) => {
    for (let c = 0; c < row.length; c += 1) {
      if (!row[c]) continue;
      let end = c;
      while (row[end + 1]) end += 1;
      path += `M${c} ${r}h${end - c + 1}v1H${c}z`;
      c = end;
    }
  });
  return path;
}
