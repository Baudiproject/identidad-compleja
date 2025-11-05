const fs = require("fs").promises;
const fsSync = require("fs");
const express = require("express");
const bodyParser = require("body-parser");
const session = require("express-session");
const bcrypt = require("bcrypt");
const multer = require("multer");
const path = require("path");
const db = require("./db");
const { glitchImage, analyzeImage } = require('./glitch'); // nueva función
const { normalizeImage } = require("./helpers/normalize");
const { prepareTextSeed } = require("./helpers/textSeed");
const sharp = require("sharp"); // <-- AÑADÍ ESTA LÍNEA

const app = express();
const PORT = 3000;

// Carpeta de uploads
const uploadPath = path.resolve(__dirname, "public", "uploads");
if (!fsSync.existsSync(uploadPath)) {
  fsSync.mkdirSync(uploadPath, { recursive: true });
  console.log("Carpeta de uploads creada:", uploadPath);
}

// Configuración de multer
const storageDisk = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadPath),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname)),
});
const uploadDisk = multer({ storage: storageDisk });

// Para glitch en memoria
const uploadGlitch = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 } // 15MB
});

// Middlewares
app.use(
  session({
    secret: "mi-secreto",
    resave: false,
    saveUninitialized: false,
  })
);
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static("public"));

// Middlewares de autenticación
function requireLogin(req, res, next) {
  console.log("req.session:", req.session);
  if (!req.session || !req.session.user) return res.redirect("/login");
  next();
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.user && req.session.user.role === "admin") {
    next();
  } else {
    res.send("Acceso denegado");
  }
}

// Configuración de vistas
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Rutas principales
app.get("/", (req, res) => res.render("index", { user: req.session.user }));

// Registro
app.get("/register", (req, res) => res.render("register"));
app.post("/register", (req, res) => {
  const { username, password } = req.body;
  const hash = bcrypt.hashSync(password, 10);
  db.run("INSERT INTO users (username, password) VALUES (?, ?)", [username, hash], (err) => {
    if (err) return res.send("Usuario ya existente");
    res.redirect("/login");
  });
});

// Login
app.get("/login", (req, res) => {
  res.render("login", { user: req.session.user || null });
});
app.post("/login", (req, res) => {
  const { username, password } = req.body;
  db.get("SELECT * FROM users WHERE username = ?", [username], (err, user) => {
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.send("Usuario o contraseña incorrecta");
    }
    req.session.user = user;
    console.log("Usuario logueado:", user);
    res.redirect("/");
  });
});

app.get("/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/"));
});

// Perfil
app.get("/perfil", requireLogin, (req, res) => {
  // Buscamos en la DB solo las imágenes del usuario actual
  db.all(
    "SELECT * FROM uploads WHERE user_id = ? ORDER BY id DESC",
    [req.session.user.id], // <-- Filtra por el ID del usuario en sesión
    (err, rows) => {
      if (err) {
        console.error(err);
        return res.send("Error al cargar el perfil");
      }
      // Renderizamos 'perfil.ejs' y le pasamos sus imágenes (uploads)
      res.render("perfil", { 
        user: req.session.user, 
        uploads: rows // <-- Le pasamos las imágenes a la vista
      });
    }
  );
});

// Subida normal
// Subida normal (ahora acepta queries para pre-llenar)
app.get("/upload", requireLogin, (req, res) => {
  // Obtenemos las respuestas del query (si existen)
  const { q1 = '', q2 = '', q3 = '' } = req.query;

  res.render("upload", { 
    user: req.session.user || null,
    // Pasamos las respuestas (o strings vacíos) a la vista
    q1: q1,
    q2: q2,
    q3: q3
  });
});

// server.js

// Subida + glitch
app.post("/upload-glitch", requireLogin, uploadGlitch.single("photo"), async (req, res) => {
  try {
    console.log("\n📥 [UPLOAD-GLITCH] Iniciando proceso...");

    if (!req.file || !req.file.buffer) {
      console.warn("⚠️ No se subió ningún archivo o está vacío");
      return res.send("No se subió ningún archivo o está vacío");
    }

    console.log("🧩 Normalizando imagen...");
    const normalizedBuffer = await normalizeImage(req.file.buffer, {
      maxDim: 1600,
      quality: 80,
      progressive: true
    });
    console.log("✅ Imagen normalizada correctamente.");

    // --- 👇 CORRECCIÓN 1: Calculamos el brillo AQUÍ, usando la imagen limpia 👇 ---
    const stats = await sharp(normalizedBuffer).stats();
    // Usamos 'mean' (promedio) del primer canal (luminosidad) y lo normalizamos
    const brightness = stats.channels[0].mean / 255; 
    console.log(`💡 Brillo de la imagen: ${brightness.toFixed(3)}`);
    // ----------------------------------------------------------------

    // 2. Combinar texto usuario
    const textoUsuario = (req.body.q1 || "") + " " + (req.body.q2 || "") + " " + (req.body.q3 || "");
    const { seed, params, seedText } = prepareTextSeed(textoUsuario);
    console.log("🧮 Parámetros generados:", { seed, ...params });

    // 3. Aplicar glitch sobre copia normalizada
    console.log("⚡ Aplicando glitch...");
    const glitchedBuffer = await glitchImage(normalizedBuffer, seedText, {
      seed,
      intensity: params.intensity,
      bands: params.bands,
      shiftMax: params.shiftMax
    });
    console.log("✅ Glitch aplicado con éxito.");
    
    // 4. Guardar resultado
    const filename = `glitched_${Date.now()}.jpg`;
    const savePath = path.join(uploadPath, filename);
    await fs.writeFile(savePath, glitchedBuffer); // glitchedBuffer ya es JPEG
    console.log("💾 Imagen glitcheada guardada:", savePath);

    // 5. Renderizar página de resultado intermedio
    console.log("🎨 Mostrando página de resultado intermedio.");

    // --- 👇 CORRECCIÓN 2: Nos aseguramos de pasar el 'brightness' a la vista 👇 ---
    res.render("result", {
      user: req.session.user,
      filename: filename, 
      q1: req.body.q1,
      q2: req.body.q2,
      q3: req.body.q3,
      brightness: brightness // <-- Esta línea es crucial
    });
    
  } catch (err) {
    console.error("[UPLOAD-GLITCH] ❌ ERROR:", err);
    res.send("Error al aplicar glitch");
  }
});

// Subida + glitch
// Subida + glitch
app.post("/upload-glitch", requireLogin, uploadGlitch.single("photo"), async (req, res) => {
  try {
    console.log("\n📥 [UPLOAD-GLITCH] Iniciando proceso...");

    if (!req.file || !req.file.buffer) {
      console.warn("⚠️ No se subió ningún archivo o está vacío");
      return res.send("No se subió ningún archivo o está vacío");
    }

    console.log("🧩 Normalizando imagen...");
    const normalizedBuffer = await normalizeImage(req.file.buffer, {
      maxDim: 1600,
      quality: 80,
      progressive: true
    });
    console.log("✅ Imagen normalizada correctamente.");

     const stats = await sharp(glitchedBuffer).stats();
    // 'lightness' es el brillo promedio (0-255). Lo normalizamos (0-1).
    const brightness = stats.lightness / 255; 
    console.log(`💡 Brillo de la imagen: ${brightness.toFixed(3)}`);

    // Guardar temporalmente para análisis
    const tempPath = path.join(uploadPath, `temp_${Date.now()}.jpg`);
    await fs.writeFile(tempPath, normalizedBuffer);
    console.log("💾 Imagen temporal guardada para análisis:", tempPath);

    // 🔍 Analizar imagen
    console.log("🧠 Analizando imagen subida...");
    await analyzeImage(tempPath);
    console.log("✅ Análisis completado.");

    // 2. Combinar texto usuario
    const textoUsuario = (req.body.q1 || "") + " " + (req.body.q2 || "") + " " + (req.body.q3 || "");
    const { seed, params, seedText } = prepareTextSeed(textoUsuario);
    console.log("🧮 Parámetros generados:", { seed, ...params });

    // 3. Aplicar glitch sobre copia normalizada
    console.log("⚡ Aplicando glitch...");
    const glitchedBuffer = await glitchImage(normalizedBuffer, seedText, {
      seed,
      intensity: params.intensity,
      bands: params.bands,
      shiftMax: params.shiftMax
    });
    console.log("✅ Glitch aplicado con éxito.");

   

    // 4. Guardar resultado
    const filename = `glitched_${Date.now()}.jpg`;
const savePath = path.join(uploadPath, filename);
await fs.writeFile(savePath, glitchedBuffer); // glitchedBuffer ya es JPEG
    console.log("💾 Imagen glitcheada guardada:", savePath);

    // 5. Renderizar página de resultado intermedio
    console.log("🎨 Mostrando página de resultado intermedio.");

    // (Lo pasamos a la página de resultado para que lo envíe a /confirm-upload)
    res.render("result", {
      user: req.session.user,
      filename: filename,       
      q1: req.body.q1,
      q2: req.body.q2,
      q3: req.body.q3,
      brightness: brightness // <-- ¡NUEVO!
    });
    

  } catch (err) {
    console.error("[UPLOAD-GLITCH] ❌ ERROR:", err);
    res.send("Error al aplicar glitch");
  }
});

// server.js

// Ruta para confirmar y guardar la imagen en la galería
app.post("/confirm-upload", requireLogin, (req, res) => {
  
  // Este console.log ya lo tenés y es perfecto
  console.log("Datos recibidos en /confirm-upload:", req.body); 

  // --- 👇 CORRECCIÓN 1: Añadí 'brightness' aquí 👇 ---
  const { filename, q1, q2, q3, brightness } = req.body;
  const userId = req.session.user.id;

  const responses = JSON.stringify({ q1, q2, q3 });

  // --- 👇 CORRECCIÓN 2: Añadí la columna 'brightness' al INSERT 👇 ---
  db.run(
    "INSERT INTO uploads (user_id, filename, responses, brightness) VALUES (?, ?, ?, ?)",
    
    // --- 👇 CORRECCIÓN 3: Añadí la variable 'brightness' aquí 👇 ---
    [userId, filename, responses, brightness], 
    
    (err) => {
      if (err) {
        console.error("❌ Error al guardar en la base de datos:", err);
        return res.send("Error al guardar en la galería");
      }
      
      console.log("📸 Registro guardado finalizado.");
      res.redirect("/galeria");
    }
  );
});

  // Ruta para BORRAR una imagen
// server.js

// Ruta para BORRAR una imagen
app.post("/delete-upload", requireLogin, (req, res) => {
  const { uploadId, filename } = req.body;
  const userId = req.session.user.id;
  // const responses = JSON.stringify({ q1, q2, q3 }); // <-- ESTO NO VA AQUÍ

  // 1. Verificamos que la imagen le pertenezca al usuario logueado
  db.get(
    "SELECT * FROM uploads WHERE id = ? AND user_id = ?",
    [uploadId, userId],
    (err, row) => {
      if (err) { return res.send("Error al verificar la imagen."); }
      
      if (!row) { return res.send("No tenés permiso para borrar esta imagen."); }

      // 2. Si le pertenece, la borramos (¡con DELETE!)
      db.run("DELETE FROM uploads WHERE id = ?", [uploadId], (err) => { // <-- ¡ESTE ES EL CÓDIGO CORRECTO!
        if (err) { return res.send("Error al borrar de la base de datos."); }

        // 3. Finalmente, borramos el archivo físico
        const filePath = path.join(uploadPath, filename);
        
        try {
          fsSync.unlinkSync(filePath);
          console.log(`Archivo borrado: ${filename}`);
        } catch (fsErr) {
          console.error(`Error al borrar archivo físico: ${fsErr}`);
        }

        // 4. Redirigimos al usuario de vuelta a su perfil
        res.redirect("/perfil");
      });
    }
  );
});

// Ruta para ACTUALIZAR el nombre de usuario
app.post("/update-username", requireLogin, (req, res) => {
  const { newUsername } = req.body;
  const userId = req.session.user.id;

  // 1. Ejecutamos el UPDATE en la base de datos
  db.run(
    "UPDATE users SET username = ? WHERE id = ?",
    [newUsername, userId],
    (err) => {
      if (err) {
        console.error("Error al actualizar el username:", err);
        return res.send("Error al actualizar el nombre de usuario.");
      }

      // 2. ¡MUY IMPORTANTE! Actualizamos el nombre en la sesión
      req.session.user.username = newUsername;
      
      console.log(`Usuario ID ${userId} actualizó su nombre a: ${newUsername}`);
      
      // 3. Lo guardamos y redirigimos de vuelta al perfil
      req.session.save((saveErr) => {
        if (saveErr) {
          console.error("Error al guardar la sesión:", saveErr);
          return res.send("Error al guardar la sesión.");
        }
        res.redirect("/perfil");
      });
    }
  );
});

// Ruta para ACTUALIZAR la contraseña
app.post("/update-password", requireLogin, (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body;
  const userId = req.session.user.id;

  // 1. Verificamos que la nueva contraseña y la confirmación coincidan
  if (newPassword !== confirmPassword) {
    // (En un proyecto real, deberíamos enviar este error de forma más elegante)
    return res.send("Error: La contraseña nueva y la confirmación no coinciden.");
  }

  // 2. Buscamos al usuario en la DB para obtener su hash actual
  db.get("SELECT password FROM users WHERE id = ?", [userId], (err, user) => {
    if (err) {
      console.error(err);
      return res.send("Error al buscar el usuario.");
    }
    if (!user) {
      return res.send("Error: Usuario no encontrado.");
    }

    // 3. Comparamos la contraseña "actual" (del formulario) con la de la DB
    const isMatch = bcrypt.compareSync(currentPassword, user.password);
    
    // Si no coinciden, mandamos error
    if (!isMatch) {
      return res.send("Error: La contraseña actual es incorrecta.");
    }

    // 4. Si todo está bien, hasheamos la NUEVA contraseña
    const newHash = bcrypt.hashSync(newPassword, 10);

    // 5. Actualizamos la DB con la nueva contraseña hasheada
    db.run("UPDATE users SET password = ? WHERE id = ?", [newHash, userId], (dbErr) => {
      if (dbErr) {
        console.error(dbErr);
        return res.send("Error al actualizar la contraseña en la base de datos.");
      }
      
      console.log(`Usuario ID ${userId} actualizó su contraseña.`);
      res.redirect("/perfil"); // ¡Éxito!
    });
  });
});

// Galería
app.get("/galeria", requireLogin, (req, res) => {
  db.all("SELECT * FROM uploads ORDER BY id DESC", [], (err, rows) => {
    res.render("galeria", { uploads: rows, user: req.session.user });
  });
});


// API PÚBLICA para la obra de arte
// Esta ruta devuelve un JSON con todas las imágenes subidas
// server.js

// API PÚBLICA para la obra de arte
app.get("/api/images", (req, res) => {
  // Pedimos filename Y brightness
  db.all("SELECT filename, brightness FROM uploads ORDER BY id DESC", [], (err, rows) => {
    if (err) {
      console.error("Error al buscar imágenes para la API:", err);
      return res.json([]); 
    }
    
    // "rows" ya es el array de objetos que necesitamos (ej: [{ filename, brightness }, ...])
    // ¡No necesitamos el .map!
    
    // Enviamos la lista completa como JSON
    res.json(rows);
  });
});


// Glitch en cualquier imagen
app.get("/glitch/:filename", async (req, res) => {
  const filename = req.params.filename;
  const inputPath = path.join(uploadPath, filename);

  try {
    const fileBuffer = await fs.readFile(inputPath);
    const glitchedBuffer = await glitchImage(fileBuffer, "default"); // texto por defecto
    res.set("Content-Type", "image/png");
    res.send(glitchedBuffer);
  } catch (err) {
    console.error(err);
    res.status(500).send("Error al aplicar glitch");
  }
});

// Admin
app.get("/admin", requireAdmin, (req, res) => {
  db.all("SELECT * FROM users", [], (err, rows) => {
    res.render("admin", { users: rows, user: req.session.user });
  });
});

// Ruta para la nueva galería 3D
app.get("/galeria3d", requireLogin, (req, res) => {
  // Por ahora, no necesita pasar datos, solo renderiza la vista
  res.render("galeria3d", { user: req.session.user }); 
});

// Iniciar servidor
app.listen(PORT, () => console.log(`Servidor corriendo en http://localhost:${PORT}`));
