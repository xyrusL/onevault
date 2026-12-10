/**
 * Pure TypeScript, zero-dependency QR Code matrix generator.
 * Supports Byte mode, Error Correction Level L, Versions 1..10 (up to 271 bytes),
 * which covers any standard `otpauth://totp/...` URI locally without network calls.
 */

// Total data codewords & EC codewords per block for Level L (Versions 1..10)
// [version, dataCodewords, ecCodewordsPerBlock, numBlocksGroup1, dataPerBlockG1, numBlocksGroup2, dataPerBlockG2]
const VERSION_L_SPECS: Array<[number, number, number, number, number, number, number]> = [
  [1, 19, 7, 1, 19, 0, 0],
  [2, 34, 10, 1, 34, 0, 0],
  [3, 55, 15, 1, 55, 0, 0],
  [4, 80, 20, 1, 80, 0, 0],
  [5, 108, 26, 1, 108, 0, 0],
  [6, 136, 18, 2, 68, 0, 0],
  [7, 156, 20, 2, 78, 0, 0],
  [8, 194, 24, 2, 97, 0, 0],
  [9, 232, 30, 2, 116, 0, 0],
  [10, 274, 18, 2, 68, 2, 69],
];

const ALIGNMENT_CENTERS: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

// GF(256) log/exp tables with primitive polynomial 0x11d (285)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeEcCodewords(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = buildGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

function pushBits(bits: number[], val: number, count: number) {
  for (let i = count - 1; i >= 0; i--) {
    bits.push((val >>> i) & 1);
  }
}

function encodeData(bytes: Uint8Array, version: number, totalDataCodewords: number): Uint8Array {
  const bits: number[] = [];
  // Byte mode indicator (0100)
  pushBits(bits, 0b0100, 4);
  // Character count indicator (8 bits for v1..9, 16 bits for v10+)
  const countBits = version <= 9 ? 8 : 16;
  pushBits(bits, bytes.length, countBits);

  for (let i = 0; i < bytes.length; i++) {
    pushBits(bits, bytes[i], 8);
  }

  const maxBits = totalDataCodewords * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < terminatorLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = new Uint8Array(totalDataCodewords);
  let idx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    codewords[idx++] = b;
  }

  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (idx < totalDataCodewords) {
    codewords[idx++] = pads[padIdx % 2];
    padIdx++;
  }
  return codewords;
}

function interleaveBlocks(
  data: Uint8Array,
  ecPerBlock: number,
  g1Count: number,
  g1Len: number,
  g2Count: number,
  g2Len: number
): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let i = 0; i < g1Count; i++) {
    const block = data.slice(offset, offset + g1Len);
    offset += g1Len;
    dataBlocks.push(block);
    ecBlocks.push(computeEcCodewords(block, ecPerBlock));
  }
  for (let i = 0; i < g2Count; i++) {
    const block = data.slice(offset, offset + g2Len);
    offset += g2Len;
    dataBlocks.push(block);
    ecBlocks.push(computeEcCodewords(block, ecPerBlock));
  }

  const maxDataLen = Math.max(g1Len, g2Len);
  const out: number[] = [];

  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) out.push(block[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      out.push(ec[i]);
    }
  }

  return new Uint8Array(out);
}

function getFormatBits(maskPattern: number): number {
  // Error correction level L = 01
  const data = (0b01 << 3) | (maskPattern & 0b111);
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= poly << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function getVersionBits(version: number): number {
  let rem = version << 12;
  const poly = 0b1111100100101;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) {
      rem ^= poly << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function placeFinder(
  modules: Int8Array[],
  isFunction: boolean[][],
  row: number,
  col: number
) {
  const size = modules.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      modules[r][c] = inOuter && (onBorder || inInner) ? 1 : 0;
      isFunction[r][c] = true;
    }
  }
}

function placeAlignment(
  modules: Int8Array[],
  isFunction: boolean[][],
  centerR: number,
  centerC: number
) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = centerR + dr;
      const c = centerC + dc;
      if (isFunction[r][c]) return;
    }
  }
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = centerR + dr;
      const c = centerC + dc;
      const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
      modules[r][c] = dark ? 1 : 0;
      isFunction[r][c] = true;
    }
  }
}

function applyMaskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function scorePenalty(modules: Int8Array[]): number {
  const size = modules.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same color in row/col
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  return penalty;
}

/**
 * Generates a boolean QR matrix (true = dark module) for the given text,
 * or `null` if the payload exceeds Version 10 capacity (~271 bytes).
 */
export function generateQrMatrix(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSION_L_SPECS.find(([, dataLen, , , , ,]) => {
    const countBits = specVersionHeaderBits(dataLen);
    return 4 + countBits + bytes.length * 8 <= dataLen * 8;
  });

  if (!spec) return null;

  const [version, dataCodewords, ecPerBlock, g1Count, g1Len, g2Count, g2Len] = spec;
  const size = version * 4 + 17;

  const encoded = encodeData(bytes, version, dataCodewords);
  const allCodewords = interleaveBlocks(
    encoded,
    ecPerBlock,
    g1Count,
    g1Len,
    g2Count,
    g2Len
  );

  const baseModules = Array.from({ length: size }, () => new Int8Array(size));
  const isFunction = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));

  // Finder patterns
  placeFinder(baseModules, isFunction, 0, 0);
  placeFinder(baseModules, isFunction, 0, size - 7);
  placeFinder(baseModules, isFunction, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const bit = i % 2 === 0 ? 1 : 0;
    baseModules[6][i] = bit;
    isFunction[6][i] = true;
    baseModules[i][6] = bit;
    isFunction[i][6] = true;
  }

  // Dark module
  baseModules[size - 8][8] = 1;
  isFunction[size - 8][8] = true;

  // Alignment patterns
  const centers = ALIGNMENT_CENTERS[version] ?? [];
  for (const r of centers) {
    for (const c of centers) {
      placeAlignment(baseModules, isFunction, r, c);
    }
  }

  // Reserve format info cells
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      isFunction[8][i] = true;
      isFunction[i][8] = true;
    }
  }
  for (let i = size - 8; i < size; i++) {
    isFunction[8][i] = true;
    isFunction[i][8] = true;
  }

  // Version info (v7+)
  if (version >= 7) {
    const vBits = getVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >>> i) & 1;
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      baseModules[a][b] = bit;
      isFunction[a][b] = true;
      baseModules[b][a] = bit;
      isFunction[b][a] = true;
    }
  }

  // Place data bits in zigzag
  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunction[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          const cw = allCodewords[bitIdx >>> 3];
          bit = (cw >>> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        baseModules[r][c] = bit;
      }
    }
    upward = !upward;
  }

  // Try all 8 masks and choose lowest penalty
  let bestModules = baseModules;
  let bestPenalty = Infinity;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseModules.map((row) => new Int8Array(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunction[r][c] && applyMaskCondition(mask, r, c)) {
          candidate[r][c] ^= 1;
        }
      }
    }

    const fmt = getFormatBits(mask);
    for (let i = 0; i <= 5; i++) candidate[8][i] = (fmt >>> i) & 1;
    candidate[8][7] = (fmt >>> 6) & 1;
    candidate[8][8] = (fmt >>> 7) & 1;
    candidate[7][8] = (fmt >>> 8) & 1;
    for (let i = 9; i < 15; i++) candidate[14 - i][8] = (fmt >>> i) & 1;

    for (let i = 0; i < 8; i++) candidate[size - 1 - i][8] = (fmt >>> i) & 1;
    for (let i = 8; i < 15; i++) candidate[8][size - 15 + i] = (fmt >>> i) & 1;
    candidate[size - 8][8] = 1;

    const penalty = scorePenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestModules = candidate;
    }
  }

  return bestModules.map((row) => Array.from(row, (cell) => cell === 1));
}

function specVersionHeaderBits(dataLen: number): number {
  // Versions 1..9 have dataCodewords <= 232 (8-bit count), v10 has 274 (16-bit count)
  return dataLen <= 232 ? 8 : 16;
}
