// helpers/textSeed.js
const crypto = require("crypto");

function prepareTextSeed(text = "", opts = {}) {
  const { minChars = 30 } = opts;
  let t = String(text || "");
  while (t.length < minChars) t = t + " " + t;
  if (t.length > 1024) t = t.slice(0, 1024);

  const hash = crypto.createHash("sha256").update(t).digest();
  const seed = hash.readUInt32BE(0);
  const r1 = hash.readUInt32BE(4) / 0xffffffff;
  const r2 = hash.readUInt32BE(8) / 0xffffffff;
  const r3 = hash.readUInt32BE(12) / 0xffffffff;

  const params = {
    intensity: 0.15 + r1 * 0.6,
    bands: 6 + Math.floor(r2 * 18),
    shiftMax: Math.floor(1 + r3 * 16)
  };

  return { seed, params, seedText: t };
}

module.exports = { prepareTextSeed };
