/**
 * Generates the PWA icon PNGs without any external image tooling.
 * Renders the DWYC mark (graphite rounded square + signal-orange transfer arrow)
 * with 4x supersampling for antialiasing, then encodes a valid PNG (RGBA, no filter).
 */
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const SS = 4; // supersample factor

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const hex = (h) => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [
  lerp(c1[0], c2[0], t),
  lerp(c1[1], c2[1], t),
  lerp(c1[2], c2[2], t),
];

function roundedRectSdf(x, y, x0, y0, x1, y1, r) {
  const cx = Math.max(x0 + r, Math.min(x, x1 - r));
  const cy = Math.max(y0 + r, Math.min(y, y1 - r));
  return Math.hypot(x - cx, y - cy) - r;
}

function segmentSdf(x, y, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = x - ax;
  const wy = y - ay;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - (ax + t * vx), y - (ay + t * vy));
}

const BG_TOP = hex("#1b1c21");
const BG_BOTTOM = hex("#0b0c0e");
const RING = hex("#2c2d33");
const ORANGE_A = hex("#ff8a4c");
const ORANGE_B = hex("#e8541e");
const PAPER = hex("#f2efe9");

function render(size) {
  const S = size * SS;
  const acc = new Float64Array(size * size * 4);
  const counts = new Float64Array(size * size);
  const scale = S / 512; // design space is 512

  // geometry in design space
  const arrowTop = [256, 132];
  const arrowBottom = [256, 316];
  const chevron = [
    [166, 262],
    [256, 356],
    [346, 262],
  ];
  const arrowW = 44; // stroke width is expressed in the 512 design space

  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      // map to design space
      const x = (px + 0.5) / scale;
      const y = (py + 0.5) / scale;

      let col;

      // background with diagonal gradient (inside rounded square)
      const bgSdf = roundedRectSdf(x, y, 0, 0, 512, 512, 116);
      if (bgSdf <= 0) {
        const t = Math.min(1, Math.max(0, (x + y) / 1024));
        col = mix(BG_TOP, BG_BOTTOM, t);

        // inner hairline ring
        const ringSdf = Math.abs(roundedRectSdf(x, y, 56, 56, 456, 456, 92)) - 2;
        if (ringSdf <= 0) col = mix(col, RING, 0.9);

        // orange gradient helper
        const orange = mix(ORANGE_A, ORANGE_B, Math.min(1, Math.max(0, (x + y * 0.4) / 700)));

        // vertical shaft of the arrow
        const shaft = segmentSdf(x, y, arrowTop[0], arrowTop[1], arrowBottom[0], arrowBottom[1]);
        if (shaft <= arrowW / 2) col = orange;

        // chevron head
        for (let i = 0; i < chevron.length - 1; i++) {
          const d = segmentSdf(x, y, chevron[i][0], chevron[i][1], chevron[i + 1][0], chevron[i + 1][1]);
          if (d <= arrowW / 2) col = orange;
        }

        // base bar: paper rounded rect
        const barSdf = roundedRectSdf(x, y, 150, 386, 362, 416, 15);
        if (barSdf <= 0) {
          col = PAPER;
          // orange left segment (rounded left, square right)
          const leftSdf = roundedRectSdf(x, y, 150, 386, 276, 416, 15);
          const flatLeft = x >= 150 && x <= 276 && y >= 386 && y <= 416 && x <= 264;
          if (leftSdf <= 0 || flatLeft) col = orange;
          if (x >= 150 && x <= 276 && y >= 386 && y <= 416) col = orange;
        }
      } else {
        col = null; // transparent
      }

      const dx = Math.floor(px / SS);
      const dy = Math.floor(py / SS);
      const di = dy * size + dx;
      counts[di] += 1;
      if (col) {
        acc[di * 4] += col[0];
        acc[di * 4 + 1] += col[1];
        acc[di * 4 + 2] += col[2];
        acc[di * 4 + 3] += 1;
      }
    }
  }

  const out = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const n = counts[i] || 1;
    const a = acc[i * 4 + 3] / n;
    if (a <= 0) continue;
    out[i * 4] = Math.round(acc[i * 4] / Math.max(1, acc[i * 4 + 3]));
    out[i * 4 + 1] = Math.round(acc[i * 4 + 1] / Math.max(1, acc[i * 4 + 3]));
    out[i * 4 + 2] = Math.round(acc[i * 4 + 2] / Math.max(1, acc[i * 4 + 3]));
    out[i * 4 + 3] = Math.round(a * 255);
  }
  return encodePng(size, size, out);
}

mkdirSync("public", { recursive: true });
for (const size of [192, 512]) {
  writeFileSync(`public/icon-${size}.png`, render(size));
  console.log(`wrote public/icon-${size}.png`);
}
