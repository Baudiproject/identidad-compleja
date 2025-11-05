// helpers/normalize.js
const sharp = require("sharp");

/**
 * Normaliza un buffer de imagen.
 * - Si es PNG con alfa → conserva transparencia y exporta como PNG.
 * - Si es JPEG o sin alfa → convierte a JPEG y aplana fondo.
 * @param {Buffer} inputBuffer
 * @param {Object} opts
 * @returns {Promise<Buffer>} buffer normalizado
 */
async function normalizeImage(inputBuffer, opts = {}) {
  const {
    maxDim = 1600,
    quality = 80,
    progressive = true,
    background = { r: 0, g: 0, b: 0 }
  } = opts;

  const image = sharp(inputBuffer);
  const meta = await image.metadata();
  let { width, height } = meta;

  // Escalar si supera tamaño máximo
  if (Math.max(width, height) > maxDim) {
    const ratio = maxDim / Math.max(width, height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  let out;

  if (meta.format === "png" && meta.hasAlpha) {
    // ✅ Mantener transparencia para PNG con canal alfa
    out = await image
      .resize(width, height, { fit: "inside" })
      .png({ compressionLevel: 9 })
      .toBuffer();
  } else {
    // 🧩 Convertir a JPEG (sin alfa)
    out = await image
      .flatten({ background })
      .resize(width, height, { fit: "inside" })
      .jpeg({ quality, progressive })
      .toBuffer();
  }

  return out;
}

module.exports = { normalizeImage };
