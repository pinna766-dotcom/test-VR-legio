import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PUBLIC_DIR = path.resolve('public');
if (!fs.existsSync(PUBLIC_DIR)) {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
}

// 1. High-fidelity SVG Icon
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a" />
      <stop offset="100%" stop-color="#020617" />
    </linearGradient>
    <linearGradient id="dropGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" />
      <stop offset="45%" stop-color="#0284c7" />
      <stop offset="100%" stop-color="#059669" />
    </linearGradient>
    <linearGradient id="shieldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#10b981" />
      <stop offset="100%" stop-color="#047857" />
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="12" stdDeviation="16" flood-color="#000" flood-opacity="0.45" />
    </filter>
  </defs>

  <!-- Background rounded rectangle -->
  <rect width="512" height="512" rx="112" fill="url(#bg)" />

  <!-- Subtle grid pattern -->
  <path d="M 0 128 L 512 128 M 0 256 L 512 256 M 0 384 L 512 384 M 128 0 L 128 512 M 256 0 L 256 512 M 384 0 L 384 512"
        stroke="#334155" stroke-width="1.5" stroke-opacity="0.25" />

  <!-- Outer halo ring -->
  <circle cx="256" cy="240" r="170" fill="none" stroke="#0284c7" stroke-width="2" stroke-dasharray="6 8" stroke-opacity="0.3" />

  <!-- Water Drop Symbol -->
  <g filter="url(#shadow)">
    <path d="M 256 80 C 256 80 144 230 144 316 C 144 380 194 426 256 426 C 318 426 368 380 368 316 C 368 230 256 80 256 80 Z"
          fill="url(#dropGrad)" />
  </g>

  <!-- Inner Protective Shield -->
  <path d="M 256 195 L 320 225 V 295 C 320 345 256 375 256 375 C 256 375 192 345 192 295 V 225 Z"
        fill="url(#shieldGrad)" />

  <!-- Checkmark inside Shield -->
  <path d="M 226 280 L 246 300 L 286 252"
        fill="none" stroke="#ffffff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" />

  <!-- Acronym VRACU tag at bottom -->
  <rect x="156" y="440" width="200" height="42" rx="10" fill="#1e293b" stroke="#334155" stroke-width="1.5" />
  <text x="256" y="468" text-anchor="middle" fill="#38bdf8" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="800" letter-spacing="4">VRACU</text>
</svg>`;

fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.svg'), svgContent, 'utf-8');
console.log('Created icon.svg');

// 2. Pure Node.js PNG encoder helper
function crc32(buf) {
  let table = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c;
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createChunk(type, data) {
  const len = data.length;
  const chunk = Buffer.alloc(12 + len);
  chunk.writeUInt32BE(len, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  chunk.writeUInt32BE(crc32(typeAndData), 8 + len);
  return chunk;
}

function generateRasterPng(width, height, isMaskable = false) {
  // PNG signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR chunk: width, height, bit depth 8, color type 6 (RGBA), compression 0, filter 0, interlace 0
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // color type RGBA
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace
  const ihdrChunk = createChunk('IHDR', ihdrData);

  // Raw image data with scanline filter 0
  // Each row has (1 + width * 4) bytes
  const rowLength = 1 + width * 4;
  const rawData = Buffer.alloc(height * rowLength);

  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * (isMaskable ? 0.38 : 0.44);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowLength;
    rawData[rowOffset] = 0; // Filter type 0 (None)

    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Background: Deep Slate #0f172a
      let r = 15;
      let g = 23;
      let b = 42;
      let a = 255;

      if (!isMaskable) {
        // Rounded corner container for standard icons
        const cornerR = width * 0.22;
        const inCorner = (x < cornerR || x > width - cornerR) && (y < cornerR || y > height - cornerR);
        if (inCorner) {
          const cornerCenterX = x < cornerR ? cornerR : width - cornerR;
          const cornerCenterY = y < cornerR ? cornerR : height - cornerR;
          const cornerDist = Math.hypot(x - cornerCenterX, y - cornerCenterY);
          if (cornerDist > cornerR) {
            a = 0; // Transparent outside rounded corner
          }
        }
      }

      if (a > 0) {
        // Inner Circle / Water Droplet representation
        if (dist <= radius) {
          // Gradient from Cyan #0ea5e9 to Emerald #059669
          const t = Math.max(0, Math.min(1, (y - (cy - radius)) / (2 * radius)));
          r = Math.round(14 + t * (5 - 14));
          g = Math.round(165 + t * (150 - 165));
          b = Math.round(233 + t * (105 - 233));

          // Inner shield highlight (center circle)
          if (dist <= radius * 0.55) {
            r = 16;
            g = 185;
            b = 129; // Emerald #10b981
          }

          // Checkmark shape in white
          const checkRelX = (x - cx) / (radius * 0.45);
          const checkRelY = (y - cy) / (radius * 0.45);
          // Checkmark points: (-0.4, 0) -> (0, 0.4) -> (0.6, -0.4)
          const onLine1 = Math.abs(checkRelY - (checkRelX + 0.4)) < 0.15 && checkRelX >= -0.45 && checkRelX <= 0.05;
          const onLine2 = Math.abs(checkRelY - (-1.33 * checkRelX + 0.4)) < 0.15 && checkRelX >= -0.05 && checkRelX <= 0.65;
          if (onLine1 || onLine2) {
            r = 255;
            g = 255;
            b = 255;
          }
        }
      }

      rawData[pxOffset] = r;
      rawData[pxOffset + 1] = g;
      rawData[pxOffset + 2] = b;
      rawData[pxOffset + 3] = a;
    }
  }

  // Compress with zlib
  const compressedData = zlib.deflateSync(rawData);
  const idatChunk = createChunk('IDAT', compressedData);

  // IEND chunk
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

// Write the required PWA and Apple Touch PNG files
fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-192x192.png'), generateRasterPng(192, 192, false));
console.log('Created pwa-192x192.png');

fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-512x512.png'), generateRasterPng(512, 512, false));
console.log('Created pwa-512x512.png');

fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-maskable-512x512.png'), generateRasterPng(512, 512, true));
console.log('Created pwa-maskable-512x512.png');

fs.writeFileSync(path.join(PUBLIC_DIR, 'apple-touch-icon.png'), generateRasterPng(180, 180, false));
console.log('Created apple-touch-icon.png');
