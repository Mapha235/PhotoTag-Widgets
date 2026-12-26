/**
 * Verified PhotoTag P30-v0.2.1 4-Color Palette & 2-Bit Pixel Engine
 *
 * Hardware 2-bit mapping:
 *   0 (0b00) = Black  rgb(  0,   0,   0)
 *   1 (0b01) = White  rgb(245, 245, 245)
 *   2 (0b10) = Yellow rgb(250, 240,  51)
 *   3 (0b11) = Red    rgb(235,  26,  26)
 */

export const EINK_PALETTE = [
  { idx: 0, name: "Black",  r: 0,   g: 0,   b: 0,   hex: "#000000" },
  { idx: 1, name: "White",  r: 245, g: 245, b: 245, hex: "#f5f5f5" },
  { idx: 2, name: "Yellow", r: 250, g: 240, b: 51,  hex: "#faf033" },
  { idx: 3, name: "Red",    r: 235, g: 26,  b: 26,  hex: "#eb1a1a" }
];

// Drawing colors used on the offscreen HTML5 canvas before quantization
export const DRAW = {
  BLACK: "#000000",
  WHITE: "#FFFFFF",
  YELLOW: "#FAF033",
  RED: "#EB1A1A"
};

export function nearestColorIndex(r, g, b) {
  let bestIdx = 1;
  let bestDist = Infinity;
  for (let i = 0; i < 4; i++) {
    const p = EINK_PALETTE[i];
    const dr = (r - p.r) / 255;
    const dg = (g - p.g) / 255;
    const db = (b - p.b) / 255;
    // Exact Rec.601 weighted Euclidean metric
    const dist = 0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Crisp threshold quantizer for vector/text/QR widgets so browser
 * font anti-aliasing never creates stray yellow/red fringes on black/white edges.
 */
export function crispColorIndex(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max - min;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  if (sat < 55) {
    return luma < 145 ? 0 : 1; // crisp black vs white
  }
  if (r > 150 && g > 140 && b < 140) return 2; // Yellow
  if (r > 135 && g < 115 && b < 115) return 3; // Red
  return nearestColorIndex(r, g, b);
}

/**
 * Quantizes a 200x200 source canvas onto the preview canvas.
 * Returns { indices: Uint8Array(40000), counts: [black, white, yellow, red] }.
 */
export function quantizeCanvas(rawCtx, previewCtx, useDither) {
  const src = rawCtx.getImageData(0, 0, 200, 200);
  const data = src.data;
  const out = previewCtx.createImageData(200, 200);
  const outData = out.data;
  const indices = new Uint8Array(40000);
  const counts = [0, 0, 0, 0];

  if (!useDither) {
    for (let i = 0; i < 40000; i++) {
      const o = i * 4;
      const idx = crispColorIndex(data[o], data[o + 1], data[o + 2]);
      indices[i] = idx;
      counts[idx]++;
      const p = EINK_PALETTE[idx];
      outData[o] = p.r;
      outData[o + 1] = p.g;
      outData[o + 2] = p.b;
      outData[o + 3] = 255;
    }
  } else {
    // 4-color Floyd-Steinberg error diffusion
    const errR = new Float32Array(40000);
    const errG = new Float32Array(40000);
    const errB = new Float32Array(40000);

    for (let y = 0; y < 200; y++) {
      for (let x = 0; x < 200; x++) {
        const i = y * 200 + x;
        const o = i * 4;
        const cr = Math.max(0, Math.min(255, data[o] + errR[i]));
        const cg = Math.max(0, Math.min(255, data[o + 1] + errG[i]));
        const cb = Math.max(0, Math.min(255, data[o + 2] + errB[i]));
        const idx = nearestColorIndex(cr, cg, cb);
        indices[i] = idx;
        counts[idx]++;
        const p = EINK_PALETTE[idx];
        outData[o] = p.r;
        outData[o + 1] = p.g;
        outData[o + 2] = p.b;
        outData[o + 3] = 255;

        const dr = cr - p.r;
        const dg = cg - p.g;
        const db = cb - p.b;

        if (x + 1 < 200) {
          errR[i + 1] += dr * (7 / 16);
          errG[i + 1] += dg * (7 / 16);
          errB[i + 1] += db * (7 / 16);
        }
        if (y + 1 < 200) {
          if (x - 1 >= 0) {
            errR[i + 199] += dr * (3 / 16);
            errG[i + 199] += dg * (3 / 16);
            errB[i + 199] += db * (3 / 16);
          }
          errR[i + 200] += dr * (5 / 16);
          errG[i + 200] += dg * (5 / 16);
          errB[i + 200] += db * (5 / 16);
          if (x + 1 < 200) {
            errR[i + 201] += dr * (1 / 16);
            errG[i + 201] += dg * (1 / 16);
            errB[i + 201] += db * (1 / 16);
          }
        }
      }
    }
  }

  previewCtx.putImageData(out, 0, 0);
  return { indices, counts };
}

/**
 * Packs 40,000 2-bit pixels (0..3) into 10,000 bytes MSB-first, row-major.
 */
export function pack2BitImage(indices) {
  const packed = new Uint8Array(10000);
  let outIdx = 0;
  for (let i = 0; i < 40000; i += 4) {
    packed[outIdx++] =
      ((indices[i] & 3) << 6) |
      ((indices[i + 1] & 3) << 4) |
      ((indices[i + 2] & 3) << 2) |
      (indices[i + 3] & 3);
  }
  return packed;
}
