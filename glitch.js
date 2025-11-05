const sharp = require('sharp');
const crypto = require('crypto');
const { analyzeImage } = require('./analyzeImage');
const Jimp = require("jimp");


// 🔹 Generador de números pseudoaleatorios con semilla
function seededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}


// 🔹 Función principal de glitch
async function glitchImage(inputBuffer, userText = 'glitch', options = {}) {
  const {
    intensity = 0.3,
    lineShift = true,
    colorShift = true,
    bandShift = true,
    bands = 12,
    shiftMax = 10
  } = options;

  if (!Buffer.isBuffer(inputBuffer)) {
    throw new TypeError('[glitchImage] inputBuffer debe ser un Buffer');
  }

  const hash = crypto.createHash('sha256').update(userText).digest();
  const seed = hash.readUInt32BE(0);
  const rng = seededRng(seed);


  // Texto → hex → buffer
  const textHex = Buffer.from(userText, 'utf8').toString('hex');
  const textBuf = Buffer.from(textHex, 'utf8');

  // Convertir imagen a datos RAW
  const image = sharp(inputBuffer).ensureAlpha();
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  const pixels = Buffer.from(data);
  const rowBytes = info.width * info.channels;

  /* --- 💫 Efecto 1: desplazamiento de líneas horizontales --- */
  if (lineShift) {
    for (let y = 0; y < info.height; y++) {
      if (rng() < intensity) {
        const shiftPx = Math.floor(rng() * info.width * 0.2);
        const shiftBytes = shiftPx * info.channels;
        const start = y * rowBytes;
        const end = start + rowBytes;
        const row = Buffer.from(pixels.subarray(start, end));
        row.copyWithin(shiftBytes, 0, row.length - shiftBytes);
        row.copy(pixels, start, 0, row.length);
      }
    }
  }

  /* --- 🌈 Efecto 2: desplazamiento de canales RGB --- */
  if (colorShift) {
    const shiftR = Math.floor(rng() * 8) - 4;
    const shiftG = Math.floor(rng() * 8) - 4;
    const shiftB = Math.floor(rng() * 8) - 4;

    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const idx = (y * info.width + x) * info.channels;
        const rx = Math.min(info.width - 1, Math.max(0, x + shiftR));
        const gx = Math.min(info.width - 1, Math.max(0, x + shiftG));
        const bx = Math.min(info.width - 1, Math.max(0, x + shiftB));

        const rIdx = (y * info.width + rx) * info.channels;
        const gIdx = (y * info.width + gx) * info.channels;
        const bIdx = (y * info.width + bx) * info.channels;

        pixels[idx]     = pixels[rIdx];     // R
        pixels[idx + 1] = pixels[gIdx + 1]; // G
        pixels[idx + 2] = pixels[bIdx + 2]; // B
      }
    }
  }

  /* --- 📺 Efecto 3: bandas desplazadas verticalmente --- */
  if (bandShift) {
    const bandHeight = Math.floor(info.height / bands);
for (let i = 0; i < bands; i++) {
  if (rng() < intensity) {
    const y = i * bandHeight;
    const shift = Math.floor((rng() - 0.5) * 2 * shiftMax);
    const start = y * rowBytes;
    const end = start + bandHeight * rowBytes;
    const band = Buffer.from(pixels.subarray(start, end));
    const newY = Math.min(info.height - bandHeight, Math.max(0, y + shift));
    band.copy(pixels, newY * rowBytes);
  }
}

  }

  /* --- 💾 Efecto 4: incrustar texto en píxeles --- */
  for (let i = 0; i < textBuf.length; i++) {
    const pos = Math.floor(rng() * pixels.length);
    pixels[pos] ^= textBuf[i];
  }

  // Reconstruir imagen
  const output = await sharp(pixels, {
    raw: { width: info.width, height: info.height, channels: info.channels }
  }).png().toBuffer();

  return output;
}

// 👇 Exportar función
module.exports = { glitchImage, analyzeImage };
