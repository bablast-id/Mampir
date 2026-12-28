import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

// Build CRC32 lookup table
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const setPx = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = a;
  };

  const scale = maskable ? 0.68 : 0.92;
  const radius = maskable ? 0 : size * 0.24;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Rounded rect mask for non-maskable
      let insideBg = true;
      if (!maskable) {
        const dx = Math.max(radius - x, 0, x - (size - 1 - radius));
        const dy = Math.max(radius - y, 0, y - (size - 1 - radius));
        if (dx * dx + dy * dy > radius * radius) {
          insideBg = false;
        }
      }
      if (!insideBg) {
        setPx(x, y, 0, 0, 0, 0);
        continue;
      }

      // Gradient emerald-teal (#14B8A6 -> #0F766E)
      const t = (x + y) / (2 * size);
      const bgR = Math.round(20 + (15 - 20) * t);
      const bgG = Math.round(184 + (118 - 184) * t);
      const bgB = Math.round(166 + (110 - 166) * t);
      setPx(x, y, bgR, bgG, bgB, 255);

      // Normalized coords centered at 0.5, scaled for maskable safe-zone
      const nx = (x / size - 0.5) / scale + 0.5;
      const ny = (y / size - 0.5) / scale + 0.5;

      // 1. Awning trapezoid: y in [0.24, 0.42]
      if (ny >= 0.24 && ny <= 0.42) {
        const frac = (ny - 0.24) / (0.42 - 0.24);
        const halfW = 0.22 + frac * 0.1;
        if (Math.abs(nx - 0.5) <= halfW) {
          setPx(x, y, 255, 255, 255, 255);
        }
      }

      // 2. Coral awning scallop bar: y in [0.41, 0.47], x in [0.18, 0.82]
      if (ny >= 0.41 && ny <= 0.47 && nx >= 0.18 && nx <= 0.82) {
        const wave = Math.sin(((nx - 0.18) / 0.64) * Math.PI * 5);
        const waveY = 0.44 + Math.abs(wave) * 0.025;
        if (Math.abs(ny - waveY) <= 0.022) {
          setPx(x, y, 249, 115, 22, 255); // #F97316 coral
        }
      }

      // 3. White stall body: x in [0.24, 0.76], y in [0.49, 0.78] with rounded corners
      if (nx >= 0.24 && nx <= 0.76 && ny >= 0.49 && ny <= 0.78) {
        const cr = 0.05;
        const bx = Math.max(0.24 + cr - nx, 0, nx - (0.76 - cr));
        const by = Math.max(0.49 + cr - ny, 0, ny - (0.78 - cr));
        if (bx * bx + by * by <= cr * cr) {
          setPx(x, y, 255, 255, 255, 255);

          // Mint window on left: x in [0.31, 0.52], y in [0.56, 0.69]
          if (nx >= 0.31 && nx <= 0.52 && ny >= 0.56 && ny <= 0.69) {
            setPx(x, y, 204, 251, 241, 255); // #CCFBF1
          }

          // Warm coral sun/food dot on right: center (0.64, 0.625), r = 0.06
          const cx = nx - 0.64;
          const cy = ny - 0.625;
          if (cx * cx + cy * cy <= 0.06 * 0.06) {
            setPx(x, y, 249, 115, 22, 255);
          }
        }
      }
    }
  }

  return encodePngRgba(size, size, rgba);
}

if (!fs.existsSync(PUBLIC_DIR)) {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
}

const files = [
  { name: 'icon-192.png', size: 192, maskable: false },
  { name: 'icon-512.png', size: 512, maskable: false },
  { name: 'icon-maskable-512.png', size: 512, maskable: true },
];

for (const f of files) {
  const buf = renderIcon(f.size, f.maskable);
  const outPath = path.join(PUBLIC_DIR, f.name);
  fs.writeFileSync(outPath, buf);
  console.log(`[JAJANZ Icons] Generated ${f.name} (${buf.length} bytes)`);
}
