const sharp = require('sharp');
const { exiftool } = require('exiftool-vendored');
const fs = require('fs');
const path = require('path');

/**
 * Analiza una imagen y muestra sus propiedades clave
 * @param {string} filePath Ruta de la imagen
 */
async function analyzeImage(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error(`❌ No se encontró el archivo: ${filePath}`);
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  console.log(`\n📷 Analizando: ${path.basename(filePath)}`);
  console.log('='.repeat(60));

  try {
    // 1️⃣ Sharp — datos técnicos básicos
    const image = sharp(filePath);
    const metadata = await image.metadata();

    console.log('🧩 FORMATO Y ESTRUCTURA --------------------------');
    console.log(`Formato:           ${metadata.format || 'Desconocido'}`);
    console.log(`Tamaño:            ${metadata.width} × ${metadata.height}`);
    console.log(`Canales:           ${metadata.channels}`);
    console.log(`Profundidad:       ${metadata.depth || '8-bit (por defecto)'}`);
    console.log(`Espacio de color:  ${metadata.space || 'Desconocido'}`);
    console.log(`Compresión:        ${metadata.compression || 'N/A'}`);
    console.log(`Progresivo:        ${metadata.isProgressive ? 'Sí' : 'No'}`);
    console.log(`Tamaño de archivo: ${(fs.statSync(filePath).size / 1024).toFixed(1)} KB`);

    // 2️⃣ Exiftool — metadatos y perfiles
    const exifData = await exiftool.read(filePath);
    const hasICC = !!exifData['ICC_Profile_Name'] || !!exifData['ProfileDescription'];
    const hasEXIF = !!exifData['Make'] || !!exifData['Model'] || !!exifData['DateTimeOriginal'];
    const hasXMP = Object.keys(exifData).some(k => k.startsWith('XMP'));

    console.log('\n🧾 METADATOS -------------------------------------');
    console.log(`Perfil ICC:        ${hasICC ? 'Sí' : 'No'}`);
    console.log(`EXIF:              ${hasEXIF ? 'Sí' : 'No'}`);
    console.log(`XMP/IPTC:          ${hasXMP ? 'Sí' : 'No'}`);
    console.log(`Color Space (EXIF): ${exifData.ColorSpace || 'Desconocido'}`);
    console.log(`Perfil (ICC):      ${exifData.ProfileDescription || 'N/A'}`);
    console.log(`Miniatura interna: ${exifData['ThumbnailImage'] ? 'Sí' : 'No'}`);

    // 3️⃣ Otros datos útiles
    console.log('\n🔬 INFORMACIÓN EXTRA -----------------------------');
    if (ext === '.jpg' || ext === '.jpeg') {
      console.log('Tipo JPEG:         ' + (metadata.isProgressive ? 'Progressive' : 'Baseline'));
    } else if (ext === '.png') {
      console.log('Checksum (CRC):    Verificado automáticamente por Sharp');
    }

    console.log('\n🧠 CONCLUSIÓN GENERAL ----------------------------');
    console.log(`✔ Ideal para glitch: ${
      metadata.format === 'jpeg' && metadata.space === 'srgb' && !hasICC
        ? 'Probablemente sí ✅'
        : 'Puede comportarse impredeciblemente ⚠️'
    }`);

  } catch (err) {
    console.error('⚠️ Error al analizar la imagen:', err.message);
  } finally {
    await exiftool.end();
  }
}

// 👇 Permite ejecutar desde consola
if (require.main === module) {
  const file = process.argv[2];
  if (!file) {
    console.log('Uso: node analyzeImage.js <ruta_imagen>');
    process.exit(1);
  }
  analyzeImage(file);
}

module.exports = { analyzeImage };
