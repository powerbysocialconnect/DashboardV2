/**
 * Checks an uploaded photo by its real bytes and rebuilds it without hidden data (location, camera, comments,
 * anything after the end of the picture). The picture itself is copied as is, so quality does not change.
 */

export interface CleanImage {
  mime: "image/jpeg" | "image/png" | "image/webp";
  width: number;
  height: number;
  data: Buffer;
}

const MAX_PIXELS = 64_000_000;
const MAX_SIDE = 16_384;

/** Null when the file is not a complete, sensible JPEG, PNG or WebP. */
export function cleanImage(input: Buffer): CleanImage | null {
  try {
    const image = input.readUInt16BE(0) === 0xffd8 ? jpeg(input) : input.subarray(0, 8).equals(PNG) ? png(input) : webp(input);
    if (!image || image.width < 1 || image.height < 1) return null;
    if (image.width > MAX_SIDE || image.height > MAX_SIDE || image.width * image.height > MAX_PIXELS) return null;
    return image;
  } catch {
    // Reading past the end: the file is cut short or its lengths are wrong.
    return null;
  }
}

function jpeg(b: Buffer): CleanImage | null {
  const out: Buffer[] = [b.subarray(0, 2)];
  let width = 0;
  let height = 0;
  let orientation = 1;
  let scanned = false;
  let i = 2;
  while (true) {
    if (b[i] !== 0xff) return null;
    while (b[i + 1] === 0xff) i++;
    const marker = b[i + 1];
    if (marker === undefined) return null;
    if (marker === 0xd9) break;
    const length = b.readUInt16BE(i + 2);
    const end = i + 2 + length;
    if (length < 2 || end > b.length) return null;
    const segment = b.subarray(i, end);
    const body = b.subarray(i + 4, end);
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      height = body.readUInt16BE(1);
      width = body.readUInt16BE(3);
      out.push(segment);
    } else if (marker === 0xc4 || marker === 0xdb || marker === 0xdd) {
      out.push(segment);
    } else if (marker === 0xe2 && body.subarray(0, 12).toString("latin1") === "ICC_PROFILE\0") {
      out.push(segment);
    } else if (marker === 0xee && body.subarray(0, 5).toString("latin1") === "Adobe") {
      out.push(segment);
    } else if (marker === 0xe1 && body.subarray(0, 6).toString("latin1") === "Exif\0\0") {
      orientation = readOrientation(body.subarray(6));
    } else if (marker === 0xda) {
      if (!width) return null;
      // Picture data runs until the next real marker (not a stuffed 00 or a restart marker).
      let j = end;
      while (j < b.length - 1 && !(b[j] === 0xff && b[j + 1] !== 0 && b[j + 1] !== 0xff && !(b[j + 1] >= 0xd0 && b[j + 1] <= 0xd7))) j++;
      if (j >= b.length - 1) return null;
      out.push(b.subarray(i, j));
      scanned = true;
      i = j;
      continue;
    } else if (!((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe)) {
      return null;
    }
    i = end;
  }
  if (!scanned) return null;
  // Phones save photos sideways and note which way is up. Keep only that one number.
  if (orientation > 1) out.splice(1, 0, orientationSegment(orientation));
  out.push(Buffer.from([0xff, 0xd9]));
  return { mime: "image/jpeg", width, height, data: Buffer.concat(out) };
}

function readOrientation(tiff: Buffer): number {
  try {
    const little = tiff.toString("latin1", 0, 2) === "II";
    const u16 = (at: number) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
    const ifd = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
    const count = Math.min(u16(ifd), 200);
    for (let n = 0; n < count; n++) {
      const at = ifd + 2 + n * 12;
      if (u16(at) === 0x0112) {
        const value = u16(at + 8);
        return value >= 1 && value <= 8 ? value : 1;
      }
    }
  } catch {
    // Broken camera data: show the picture as stored.
  }
  return 1;
}

const orientationSegment = (value: number) =>
  Buffer.concat([
    Buffer.from([0xff, 0xe1, 0x00, 0x22]),
    Buffer.from("Exif\0\0MM\0*\0\0\0\x08", "latin1"),
    Buffer.from([0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, value, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
  ]);

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "pHYs"]);

function png(b: Buffer): CleanImage | null {
  const out: Buffer[] = [PNG];
  let width = 0;
  let height = 0;
  let data = false;
  for (let i = 8; ; ) {
    const length = b.readUInt32BE(i);
    const type = b.toString("latin1", i + 4, i + 8);
    const end = i + 12 + length;
    if (end > b.length || (i === 8) !== (type === "IHDR")) return null;
    if (type === "IHDR") {
      width = b.readUInt32BE(i + 8);
      height = b.readUInt32BE(i + 12);
    }
    if (type === "IDAT") data = true;
    if (PNG_KEEP.has(type)) out.push(b.subarray(i, end));
    if (type === "IEND") break;
    i = end;
  }
  return data ? { mime: "image/png", width, height, data: Buffer.concat(out) } : null;
}

const WEBP_KEEP = new Set(["VP8X", "VP8 ", "VP8L", "ALPH", "ICCP"]);

function webp(b: Buffer): CleanImage | null {
  if (b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WEBP") return null;
  const stop = 8 + b.readUInt32LE(4);
  if (stop > b.length) return null;
  const out: Buffer[] = [];
  let width = 0;
  let height = 0;
  let data = false;
  for (let i = 12; i < stop; ) {
    const type = b.toString("latin1", i, i + 4);
    const length = b.readUInt32LE(i + 4);
    const end = i + 8 + length + (length % 2);
    if (i + 8 + length > stop) return null;
    const chunk = Buffer.alloc(8 + length + (length % 2));
    b.copy(chunk, 0, i, i + 8 + length);
    if (type === "VP8X") {
      // Moving pictures are not evidence photos.
      if (chunk[8] & 0x02) return null;
      chunk[8] &= ~(0x08 | 0x04);
      width = 1 + chunk.readUIntLE(12, 3);
      height = 1 + chunk.readUIntLE(15, 3);
    } else if (type === "VP8 " || type === "VP8L") {
      if (data) return null;
      data = true;
      if (type === "VP8 ") {
        if (chunk.readUIntBE(11, 3) !== 0x9d012a) return null;
        width ||= chunk.readUInt16LE(14) & 0x3fff;
        height ||= chunk.readUInt16LE(16) & 0x3fff;
      } else {
        if (chunk[8] !== 0x2f) return null;
        const bits = chunk.readUInt32LE(9);
        width ||= 1 + (bits & 0x3fff);
        height ||= 1 + ((bits >>> 14) & 0x3fff);
      }
    }
    if (WEBP_KEEP.has(type)) out.push(chunk);
    i = end;
  }
  if (!data) return null;
  const body = Buffer.concat(out);
  const head = Buffer.from("RIFF\0\0\0\0WEBP", "latin1");
  head.writeUInt32LE(4 + body.length, 4);
  return { mime: "image/webp", width, height, data: Buffer.concat([head, body]) };
}
