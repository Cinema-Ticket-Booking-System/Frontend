import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

/**
 * Generates the CineLux favicon set from one geometry spec so the SVG and the
 * raster fallbacks can never drift apart.
 *
 * Brand: gold clapperboard (#FFC174) + play mark on the #0B0E14 tile, with the
 * #F59E0B accent, matching src/assets/auth/brand-clapper.svg and the navbar logo.
 *
 * Outputs (public/):
 *   favicon.svg           — primary icon for modern browsers
 *   favicon.ico           — 16/32/48 PNG-in-ICO fallback
 *   apple-touch-icon.png  — 180×180 iOS home screen
 */
const OUT_DIR = path.resolve("public");
const VIEW = 64;

const COLORS = {
  tileTop: "#1A2231",
  tileBottom: "#0B0E14",
  border: "#F59E0B",
  gold: "#FFC174",
  ink: "#0B0E14",
  accent: "#F59E0B",
};

// --- Geometry -------------------------------------------------------------

const barTop = (x) => 17.6 - ((x - 12) / 40) * 4.2;
const barBottom = (x) => barTop(x) + 12.4;

const shapes = [
  { type: "roundRect", x: 0, y: 0, w: VIEW, h: VIEW, r: 15, fill: "tile" },
  {
    type: "roundRect",
    x: 1.7,
    y: 1.7,
    w: VIEW - 3.4,
    h: VIEW - 3.4,
    r: 13.3,
    stroke: COLORS.border,
    strokeWidth: 1.4,
    strokeAlpha: 0.4,
  },
  // Clapper lid — a leaning bar so the mark reads as a slate, not a plain card.
  {
    type: "polygon",
    points: [
      [12, barTop(12)],
      [52, barTop(52)],
      [52, barBottom(52)],
      [12, barBottom(12)],
    ],
    fill: COLORS.gold,
  },
  // Two chunky lid slashes survive being drawn at 16×16.
  ...[20, 36].map((xBottom) => {
    const skew = 2.1;
    const width = 6.2;
    const xTop = xBottom + skew;
    return {
      type: "polygon",
      points: [
        [xTop, barTop(xTop)],
        [xTop + width, barTop(xTop + width)],
        [xBottom + width, barBottom(xBottom + width)],
        [xBottom, barBottom(xBottom)],
      ],
      fill: COLORS.ink,
    };
  }),
  // Slate body.
  { type: "roundRect", x: 12, y: 33.4, w: 40, h: 18.8, r: 4.2, fill: COLORS.gold },
  // Play mark — oversized so the silhouette still reads as "cinema" at 16×16.
  {
    type: "polygon",
    points: [
      [26.6, 36.4],
      [26.6, 49.4],
      [42.4, 42.9],
    ],
    fill: COLORS.ink,
  },
  { type: "star", cx: 52.6, cy: 11.6, outer: 6.2, inner: 2.1, fill: COLORS.accent },
];

// --- SVG ------------------------------------------------------------------

const round = (value) => Number(value.toFixed(2));

function toPoints(points) {
  return points.map(([x, y]) => `${round(x)},${round(y)}`).join(" ");
}

function starPath({ cx, cy, outer, inner }) {
  const steps = 8;
  const coords = [];
  for (let index = 0; index < steps; index += 1) {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = (Math.PI / (steps / 2)) * index - Math.PI / 2;
    coords.push(
      `${round(cx + Math.cos(angle) * radius)},${round(cy + Math.sin(angle) * radius)}`,
    );
  }
  return `M${coords.join(" L")} Z`;
}

function renderSvg() {
  const body = shapes
    .map((shape) => {
      if (shape.type === "roundRect") {
        const base = `<rect x="${shape.x}" y="${shape.y}" width="${round(shape.w)}" height="${round(shape.h)}" rx="${shape.r}"`;
        if (shape.fill === "tile") return `${base} fill="url(#tile)"/>`;
        if (shape.stroke) {
          return `${base} fill="none" stroke="${shape.stroke}" stroke-width="${shape.strokeWidth}" stroke-opacity="${shape.strokeAlpha}"/>`;
        }
        return `${base} fill="${shape.fill}"/>`;
      }
      if (shape.type === "polygon") {
        return `<polygon points="${toPoints(shape.points)}" fill="${shape.fill}"/>`;
      }
      if (shape.type === "star") {
        return `<path d="${starPath(shape)}" fill="${shape.fill}"/>`;
      }
      return "";
    })
    .join("\n  ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW} ${VIEW}" width="${VIEW}" height="${VIEW}" role="img" aria-label="CineLux">
  <defs>
    <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${COLORS.tileTop}"/>
      <stop offset="1" stop-color="${COLORS.tileBottom}"/>
    </linearGradient>
  </defs>
  ${body}
</svg>
`;
}

// --- Rasterizer -----------------------------------------------------------

function hexToRgb(hex) {
  const value = hex.replace("#", "");
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function roundRectSdf(px, py, { x, y, w, h, r }) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const qx = Math.abs(px - cx) - (w / 2 - r);
  const qy = Math.abs(py - cy) - (h / 2 - r);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - r;
}

function pointInPolygon(px, py, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

const tileTopRgb = hexToRgb(COLORS.tileTop);
const tileBottomRgb = hexToRgb(COLORS.tileBottom);

function sampleColor(px, py) {
  let color = null; // [r, g, b, a] 0..255 / 0..1

  const over = (rgb, alpha = 1) => {
    if (alpha >= 0.999) {
      color = [rgb[0], rgb[1], rgb[2], 1];
      return;
    }
    const base = color || [0, 0, 0, 0];
    const outA = alpha + base[3] * (1 - alpha);
    if (outA === 0) return;
    color = [
      (rgb[0] * alpha + base[0] * base[3] * (1 - alpha)) / outA,
      (rgb[1] * alpha + base[1] * base[3] * (1 - alpha)) / outA,
      (rgb[2] * alpha + base[2] * base[3] * (1 - alpha)) / outA,
      outA,
    ];
  };

  for (const shape of shapes) {
    if (shape.type === "roundRect") {
      const distance = roundRectSdf(px, py, shape);
      if (shape.fill === "tile") {
        if (distance <= 0) {
          const t = Math.min(1, Math.max(0, py / VIEW));
          over([
            tileTopRgb[0] + (tileBottomRgb[0] - tileTopRgb[0]) * t,
            tileTopRgb[1] + (tileBottomRgb[1] - tileTopRgb[1]) * t,
            tileTopRgb[2] + (tileBottomRgb[2] - tileTopRgb[2]) * t,
          ]);
        }
      } else if (shape.stroke) {
        if (Math.abs(distance) <= shape.strokeWidth / 2) {
          over(hexToRgb(shape.stroke), shape.strokeAlpha);
        }
      } else if (distance <= 0) {
        over(hexToRgb(shape.fill));
      }
      continue;
    }
    if (shape.type === "polygon" && pointInPolygon(px, py, shape.points)) {
      over(hexToRgb(shape.fill));
      continue;
    }
    if (shape.type === "star") {
      const points = [];
      const steps = 8;
      for (let index = 0; index < steps; index += 1) {
        const radius = index % 2 === 0 ? shape.outer : shape.inner;
        const angle = (Math.PI / (steps / 2)) * index - Math.PI / 2;
        points.push([
          shape.cx + Math.cos(angle) * radius,
          shape.cy + Math.sin(angle) * radius,
        ]);
      }
      if (pointInPolygon(px, py, points)) over(hexToRgb(shape.fill));
    }
  }

  return color;
}

function rasterize(size, supersample = 4) {
  const samples = supersample * supersample;
  const rgba = Buffer.alloc(size * size * 4);
  const step = 1 / supersample;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < supersample; sy += 1) {
        for (let sx = 0; sx < supersample; sx += 1) {
          const px = ((x + (sx + 0.5) * step) / size) * VIEW;
          const py = ((y + (sy + 0.5) * step) / size) * VIEW;
          const color = sampleColor(px, py);
          if (!color) continue;
          r += color[0] * color[3];
          g += color[1] * color[3];
          b += color[2] * color[3];
          a += color[3];
        }
      }
      const offset = (y * size + x) * 4;
      if (a === 0) continue;
      rgba[offset] = Math.round(r / a);
      rgba[offset + 1] = Math.round(g / a);
      rgba[offset + 2] = Math.round(b / a);
      rgba[offset + 3] = Math.round((a / samples) * 255);
    }
  }

  return rgba;
}

// --- PNG / ICO encoding --------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function encodeIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // icon
  header.writeUInt16LE(entries.length, 4);

  const directory = Buffer.alloc(16 * entries.length);
  let offset = 6 + directory.length;
  entries.forEach((entry, index) => {
    const at = index * 16;
    directory[at] = entry.size >= 256 ? 0 : entry.size;
    directory[at + 1] = entry.size >= 256 ? 0 : entry.size;
    directory[at + 2] = 0;
    directory[at + 3] = 0;
    directory.writeUInt16LE(1, at + 4);
    directory.writeUInt16LE(32, at + 6);
    directory.writeUInt32LE(entry.png.length, at + 8);
    directory.writeUInt32LE(offset, at + 12);
    offset += entry.png.length;
  });

  return Buffer.concat([header, directory, ...entries.map((e) => e.png)]);
}

// --- Run ------------------------------------------------------------------

fs.mkdirSync(OUT_DIR, { recursive: true });

const svg = renderSvg();
fs.writeFileSync(path.join(OUT_DIR, "favicon.svg"), svg, "utf8");

const icons = [16, 32, 48].map((size) => ({
  size,
  png: encodePng(size, rasterize(size)),
}));
fs.writeFileSync(path.join(OUT_DIR, "favicon.ico"), encodeIco(icons));

const touchSize = 180;
fs.writeFileSync(
  path.join(OUT_DIR, "apple-touch-icon.png"),
  encodePng(touchSize, rasterize(touchSize, 3)),
);

const kb = (buffer) => `${(buffer.length / 1024).toFixed(1)} kB`;
console.log("[favicon] public/favicon.svg");
console.log(
  `[favicon] public/favicon.ico  (${icons.map((i) => i.size).join("/")} px, ${kb(fs.readFileSync(path.join(OUT_DIR, "favicon.ico")))})`,
);
console.log(`[favicon] public/apple-touch-icon.png  (${touchSize}×${touchSize}, ${kb(fs.readFileSync(path.join(OUT_DIR, "apple-touch-icon.png")))})`);
