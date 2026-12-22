// Be Vietnam Pro has no figures of equal width, and in a ledger digits have to stand under digits. This takes its
// ten digits and gives all of them the same width, in every weight: narrow ones get room on both sides, wide ones
// become a little narrower. The result is a tiny font of its own that is only asked for digits.
import { deflateSync, inflateSync } from "node:zlib";

const DIGITS = Array.from({ length: 10 }, (_, i) => 0x30 + i);
const NAME = "Figures";
// Smooth edges at every size, and no thin line lost: what a font without hints says about itself.
const GASP = Buffer.from("00010001ffff000f", "hex");
const PREP = Buffer.from("b801ff85b0048d", "hex");

/** The tables of a WOFF file, unpacked. */
function readWoff(file) {
  if (file.toString("latin1", 0, 4) !== "wOFF") throw new Error("This is not a WOFF file.");
  const tables = new Map();
  for (let i = 0; i < file.readUInt16BE(12); i++) {
    const at = 44 + i * 20;
    const [offset, packed, size] = [4, 8, 12].map((n) => file.readUInt32BE(at + n));
    const data = file.subarray(offset, offset + packed);
    tables.set(file.toString("latin1", at, at + 4), Buffer.from(packed < size ? inflateSync(data) : data));
  }
  return tables;
}

/** The glyph of a letter, from the table for the letters of the basic plane. */
function glyphOf(cmap, code) {
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const at = cmap.readUInt32BE(4 + i * 8 + 4);
    if (cmap.readUInt16BE(at) !== 4) continue;
    const twice = cmap.readUInt16BE(at + 6);
    for (let n = 0; n < twice; n += 2) {
      if (cmap.readUInt16BE(at + 14 + n) < code) continue;
      const first = cmap.readUInt16BE(at + 16 + twice + n);
      if (first > code) break;
      const shift = cmap.readUInt16BE(at + 16 + 2 * twice + n);
      const place = at + 16 + 3 * twice + n;
      const range = cmap.readUInt16BE(place);
      const glyph = range ? cmap.readUInt16BE(place + range + 2 * (code - first)) : code;
      return (glyph + shift) & 0xffff;
    }
  }
  throw new Error(`The font has no letter ${String.fromCodePoint(code)}.`);
}

/** The outline of a glyph as points with whole coordinates. */
function readGlyph(tables, id) {
  const long = tables.get("head").readInt16BE(50) === 1;
  const loca = tables.get("loca");
  const start = long ? loca.readUInt32BE(id * 4) : loca.readUInt16BE(id * 2) * 2;
  const glyf = tables.get("glyf").subarray(start);
  const contours = glyf.readInt16BE(0);
  if (contours < 1) throw new Error("A digit is made of other glyphs, which this script does not take apart.");
  const ends = Array.from({ length: contours }, (_, i) => glyf.readUInt16BE(10 + i * 2));
  let at = 10 + contours * 2;
  at += 2 + glyf.readUInt16BE(at);
  const flags = [];
  while (flags.length <= ends[contours - 1]) {
    const flag = glyf[at++];
    const times = flag & 8 ? glyf[at++] + 1 : 1;
    for (let i = 0; i < times; i++) flags.push(flag);
  }
  const axis = (short, same) => {
    let value = 0;
    return flags.map((flag) => {
      if (flag & short) value += flag & same ? glyf[at++] : -glyf[at++];
      else if (!(flag & same)) {
        value += glyf.readInt16BE(at);
        at += 2;
      }
      return value;
    });
  };
  const xs = axis(2, 16);
  const ys = axis(4, 32);
  // On the curve or not, and whether the contours overlap.
  return { ends, points: flags.map((flag, i) => ({ kind: flag & 0x41, x: xs[i], y: ys[i] })) };
}

/** Written plainly, two bytes for every step. */
function writeGlyph({ ends, points }) {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const size = 10 + ends.length * 2 + 2 + points.length * 5;
  const glyph = Buffer.alloc(size + (-size & 3));
  glyph.writeInt16BE(ends.length, 0);
  box.forEach((side, i) => glyph.writeInt16BE(side, 2 + i * 2));
  ends.forEach((end, i) => glyph.writeUInt16BE(end, 10 + i * 2));
  let at = 10 + ends.length * 2 + 2;
  for (const { kind } of points) glyph[at++] = kind;
  for (const values of [xs, ys]) {
    let last = 0;
    for (const value of values) {
      glyph.writeInt16BE(value - last, at);
      last = value;
      at += 2;
    }
  }
  return { data: glyph, box };
}

const sum = (data) => {
  let total = 0;
  for (let at = 0; at < data.length; at += 4) total = (total + (at + 4 <= data.length ? data.readUInt32BE(at) : Buffer.concat([data.subarray(at), Buffer.alloc(3)]).readUInt32BE(0))) >>> 0;
  return total;
};
const padded = (data) => Buffer.concat([data, Buffer.alloc(-data.length & 3)]);

function writeWoff(tables) {
  const tags = [...tables.keys()].sort();
  const head = tables.get("head");
  head.writeUInt32BE(0, 8);
  // The checksum of the whole font, as it would be without compression.
  const directory = Buffer.alloc(12 + tags.length * 16);
  const power = 2 ** Math.floor(Math.log2(tags.length));
  directory.writeUInt32BE(0x00010000, 0);
  [tags.length, power * 16, Math.log2(power), (tags.length - power) * 16].forEach((value, i) => directory.writeUInt16BE(value, 4 + i * 2));
  let offset = directory.length;
  for (const [i, tag] of tags.entries()) {
    const data = tables.get(tag);
    directory.write(tag, 12 + i * 16, "latin1");
    [sum(data), offset, data.length].forEach((value, n) => directory.writeUInt32BE(value, 16 + i * 16 + n * 4));
    offset += padded(data).length;
  }
  const whole = tags.reduce((total, tag) => (total + sum(tables.get(tag))) >>> 0, sum(directory));
  const sums = tags.map((tag) => sum(tables.get(tag)));
  head.writeUInt32BE((0xb1b0afba - whole) >>> 0, 8);

  const list = Buffer.alloc(44 + tags.length * 20);
  const packed = tags.map((tag) => {
    const data = tables.get(tag);
    const small = deflateSync(data, { level: 9 });
    return small.length < data.length ? small : data;
  });
  let at = list.length;
  for (const [i, tag] of tags.entries()) {
    list.write(tag, 44 + i * 20, "latin1");
    [at, packed[i].length, tables.get(tag).length, sums[i]].forEach((value, n) => list.writeUInt32BE(value, 48 + i * 20 + n * 4));
    at += padded(packed[i]).length;
  }
  list.write("wOFF", 0, "latin1");
  list.writeUInt32BE(0x00010000, 4);
  list.writeUInt32BE(at, 8);
  list.writeUInt16BE(tags.length, 12);
  list.writeUInt32BE(offset, 16);
  list.writeUInt16BE(1, 20);
  return Buffer.concat([list, ...packed.map(padded)]);
}

/** Only what every system asks for: family, style, a number, the full name and the name for PostScript. */
function nameTable(weight) {
  const names = [
    [1, `${NAME} ${weight}`],
    [2, "Regular"],
    [3, `InvoiceCraft ${NAME} ${weight}`],
    [4, `${NAME} ${weight}`],
    [6, `${NAME}-${weight}`],
  ].map(([id, text]) => [id, Buffer.from(text, "utf16le").swap16()]);
  const table = Buffer.alloc(6 + names.length * 12);
  table.writeUInt16BE(names.length, 2);
  table.writeUInt16BE(table.length, 4);
  let at = 0;
  names.forEach(([id, text], i) => {
    [3, 1, 0x409, id, text.length, at].forEach((value, n) => table.writeUInt16BE(value, 6 + i * 12 + n * 2));
    at += text.length;
  });
  return Buffer.concat([table, ...names.map(([, text]) => text)]);
}

/** Glyph 0 is empty, and the ten digits follow it. */
function cmapTable() {
  const table = Buffer.alloc(12 + 32);
  const values = [0, 1, 3, 1, 0, 12, 4, 32, 0, 4, 4, 1, 0, 0x39, 0xffff, 0, 0x30, 0xffff, (1 - 0x30) & 0xffff, 1, 0, 0];
  values.forEach((value, i) => table.writeUInt16BE(value, i * 2));
  return table;
}

/** `files` are the same typeface in several weights. All digits of all of them come out equally wide. */
export function figureFonts(files, weights) {
  const fonts = files.map((file) => {
    const tables = readWoff(file);
    const metrics = tables.get("hmtx");
    const last = tables.get("hhea").readUInt16BE(34) - 1;
    const digits = DIGITS.map((code) => {
      const id = glyphOf(tables.get("cmap"), code);
      return { ...readGlyph(tables, id), advance: metrics.readUInt16BE(Math.min(id, last) * 4) };
    });
    return { tables, digits };
  });
  // The 1 is far narrower than the others and says nothing about how wide a digit should be.
  const usual = fonts.flatMap(({ digits }) => digits.filter((_, digit) => digit !== 1).map(({ advance }) => advance));
  const width = Math.round(usual.reduce((total, advance) => total + advance, 0) / usual.length);

  return fonts.map(({ tables, digits }, i) => {
    const glyphs = digits.map(({ ends, points, advance }) => {
      const scale = Math.min(1, width / advance);
      const shift = (width - advance * scale) / 2;
      return writeGlyph({ ends, points: points.map(({ kind, x, y }) => ({ kind, x: Math.round(x * scale + shift), y })) });
    });
    const boxes = glyphs.map(({ box }) => box);
    const head = Buffer.from(tables.get("head"));
    [Math.min(...boxes.map((box) => box[0])), Math.min(...boxes.map((box) => box[1])), Math.max(...boxes.map((box) => box[2])), Math.max(...boxes.map((box) => box[3]))].forEach((side, n) => head.writeInt16BE(side, 36 + n * 2));
    head.writeInt16BE(0, 50);
    const hhea = Buffer.from(tables.get("hhea"));
    hhea.writeUInt16BE(width, 10);
    hhea.writeUInt16BE(glyphs.length + 1, 34);
    const maxp = Buffer.from(tables.get("maxp"));
    maxp.writeUInt16BE(glyphs.length + 1, 4);
    maxp.writeUInt16BE(Math.max(1, maxp.readUInt16BE(24)), 24);
    const hmtx = Buffer.alloc((glyphs.length + 1) * 4);
    hmtx.writeUInt16BE(width, 0);
    const loca = Buffer.alloc((glyphs.length + 2) * 2);
    let end = 0;
    glyphs.forEach(({ data, box }, n) => {
      hmtx.writeUInt16BE(width, (n + 1) * 4);
      hmtx.writeInt16BE(box[0], (n + 1) * 4 + 2);
      end += data.length;
      loca.writeUInt16BE(end / 2, (n + 2) * 2);
    });
    const os2 = Buffer.from(tables.get("OS/2"));
    os2.writeUInt16BE(DIGITS[0], 64);
    os2.writeUInt16BE(DIGITS[9], 66);
    const post = Buffer.from(tables.get("post").subarray(0, 32));
    post.writeUInt32BE(0x00030000, 0);
    return writeWoff(
      new Map([
        ["OS/2", os2],
        ["cmap", cmapTable()],
        ["gasp", GASP],
        ["glyf", Buffer.concat(glyphs.map(({ data }) => data))],
        ["head", head],
        ["hhea", hhea],
        ["hmtx", hmtx],
        ["loca", loca],
        ["maxp", maxp],
        ["name", nameTable(weights[i])],
        ["post", post],
        ["prep", PREP],
      ]),
    );
  });
}
