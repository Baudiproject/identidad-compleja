// public/js/headLoader.js
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let targetRotationX = 0, targetRotationY = 0;
let pivot = null, headModel = null;
let renderer = null, scene = null, camera = null;

let isScanning = false;
let scanStartTime = 0;
let scanDuration = 2000; 
const SCAN_ANGLE_Y = 0.4; 
const SCAN_ANGLE_X = 0.7; 

const textureLoader = new THREE.TextureLoader();
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let particleGroup = null;
let intersectedParticle = null;

const PARTICLE_COUNT = 3000; 
const PARTICLE_SIZE = 0.1;

const canvas = document.getElementById('headCanvas');
const isOnUploadPage = document.getElementById('glitchForm');

// Variables para el "ahorro" del Raycaster
let lastRaycastTime = 0;
const raycastInterval = 100;

// Variables para la rotación interactiva
let isDragging = false;
let mouseMoved = false; 
let previousMousePosition = { x: 0, y: 0 };
const rotationSpeed = 0.005;

// Variable para el carrusel
let clickedImageId = null;
let allImagesData = [];

if (!canvas) {
    console.error('Canvas #headCanvas no encontrado.');
} else {
    initScene();
    loadModel(); 
    animate();
    setupResizeListener();

    if (isOnUploadPage) {
        // --- ESTAMOS EN /upload ---
        // (Tu lógica de /upload se queda igual)
        camera.position.z = 2.8; 
        pivot.position.y = -0.7; 
        camera.position.y = -0.2; 
        window.headScanStart = (durationInMs) => {
            isScanning = true; scanDuration = durationInMs; scanStartTime = Date.now();
            targetRotationX = SCAN_ANGLE_X; targetRotationY = -SCAN_ANGLE_Y; 
            pivot.rotation.x = SCAN_ANGLE_X; pivot.rotation.y = -SCAN_ANGLE_Y;
        }
        window.headScanReset = () => {
            isScanning = false; targetRotationX = 0; targetRotationY = 0; 
        }
    } else {
        // --- ESTAMOS EN index.ejs (PÁGINA PÚBLICA) ---
        
        // --- 👇 TUS AJUSTES DE CÁMARA CORRECTOS (RESTAURADOS) 👇 ---
        camera.position.z = 2.35; 
        camera.position.y = 0; 
        // --------------------------------------------------------

        initMouseEvents(); // <-- La nueva función de eventos
    }
}

// --- FUNCIONES DE INICIALIZACIÓN ---

function initScene() {
    scene = new THREE.Scene(); 
    scene.background = null;
    pivot = new THREE.Group(); 
    scene.add(pivot);

    // --- 👇 TU ROTACIÓN CORRECTA (RESTAURADA) 👇 ---
    pivot.rotation.x = Math.PI / 2; // (90 grados positivo)
    // --------------------------------------------

    const container = canvas.parentElement;
    let width = container.clientWidth; let height = container.clientHeight;
    camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
    camera.position.z = 3; camera.position.y = 0.5; 
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setSize(width, height); renderer.setPixelRatio(window.devicePixelRatio);
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8); scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
    directionalLight.position.set(3, 5, 5); scene.add(directionalLight);
}

function loadModel() {
    const loader = new GLTFLoader();
    loader.load( '/models/cabeza.glb', (gltf) => {
            headModel = gltf.scene; 
            pivot.add(headModel);
            headModel.position.y = -0.8; 
            if (!isOnUploadPage) {
                headModel.visible = false; 
                loadParticleCloud(headModel); 
            }
        }, undefined, (error) => { console.error('Error al cargar el modelo:', error); }
    );
}

// --- LÓGICA DEL MOSAICO (INDEX) ---

async function loadParticleCloud(model) {
    try {
        const response = await fetch('/api/images');
        const imagesData = await response.json();
        // Guardamos todas las imágenes válidas aquí
        allImagesData = imagesData.filter(img => img.brightness != null && img.filename); 
        if (allImagesData.length === 0) { return console.log('No hay imágenes de galería para el mosaico.'); }
        
        console.log('Pre-cargando texturas de galería...');
        const textures = await preloadTextures(allImagesData);
        console.log(`${textures.length} texturas cargadas.`);

        const allVertexData = extractVertexData(model);
        if (allVertexData.length === 0) { return console.error('No se pudieron extraer datos del modelo.'); }
        console.log(`Modelo analizado: ${allVertexData.length} vértices encontrados.`);

        particleGroup = new THREE.Group();
        
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const imageIndex = i % allImagesData.length;
            const texture = textures[imageIndex];
            const particle = createParticle(texture);
            const randomData = allVertexData[Math.floor(Math.random() * allVertexData.length)];
            
            particle.position.copy(randomData.position);
            particle.lookAt(randomData.position.clone().add(randomData.normal));
            
            // Guardamos el ÍNDICE de la imagen (para el carrusel)
            particle.userData.imageIndex = imageIndex; 
            
            particleGroup.add(particle);
        }

        pivot.add(particleGroup);
        console.log(`¡Nube de ${PARTICLE_COUNT} partículas creada!`);

    } catch (err) {
        console.error('Error creando la nube de partículas:', err);
    }
}

function extractVertexData(model) {
    let data = [];
    model.traverse((child) => {
        if (child.isMesh) {
            const posArray = child.geometry.attributes.position.array;
            const normArray = child.geometry.attributes.normal.array; 
            for (let i = 0; i < posArray.length; i += 3) {
                data.push({
                    position: new THREE.Vector3(posArray[i], posArray[i+1], posArray[i+2]),
                    normal: new THREE.Vector3(normArray[i], normArray[i+1], normArray[i+2])
                });
            }
        }
    });
    return data;
}

function preloadTextures(imagesData) {
    const promises = imagesData.map(data => textureLoader.loadAsync(`/uploads/${data.filename}`));
    return Promise.all(promises);
}

function createParticle(texture) {
    const geometry = new THREE.PlaneGeometry(PARTICLE_SIZE, PARTICLE_SIZE);
    const material = new THREE.MeshBasicMaterial({
        map: texture, side: THREE.DoubleSide, transparent: true, blending: THREE.NormalBlending
    });
    const particle = new THREE.Mesh(geometry, material);
    return particle;
}

// --- 👇 SECCIÓN DE EVENTOS DEL MOUSE (Lógica de Clic/Arrastre) 👇 ---

function initMouseEvents() {
    
    // Listener para el HOVER
    window.addEventListener('mousemove', (event) => {
        if (!isDragging) {
            mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
            mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
        }
    });

    // Listener para el MOUSE DOWN
    canvas.addEventListener('mousedown', (event) => {
        if (event.button === 0) { 
            isDragging = true;
            mouseMoved = false; 
            previousMousePosition = { x: event.clientX, y: event.clientY };
        }
    });

    // Listener para el MOUSE MOVE
    canvas.addEventListener('mousemove', (event) => {
        if (!isDragging) return;
        mouseMoved = true; 
        const deltaMove = {
            x: event.clientX - previousMousePosition.x,
            y: event.clientY - previousMousePosition.y
        };
        pivot.rotation.y -= deltaMove.x * rotationSpeed; 
        pivot.rotation.x += deltaMove.y * rotationSpeed;
        previousMousePosition = { x: event.clientX, y: event.clientY };
    });

    // Listener para el MOUSE UP
    canvas.addEventListener('mouseup', () => {
        
        if (isDragging && !mouseMoved) {
            // --- ¡ESTO FUE UN CLIC! ---
            raycaster.setFromCamera(mouse, camera);
            const intersects = raycaster.intersectObjects(particleGroup.children);

            if (intersects.length > 0) {
                const clickedObject = intersects[0].object;
                if (clickedObject.userData.imageIndex !== undefined) {
                    
                    console.log('¡Partícula clickeada! Índice de imagen:', clickedObject.userData.imageIndex);
                    
                    if (window.showCarousel) {
                        window.showCarousel(clickedObject.userData.imageIndex, allImagesData); 
                    }
                }
            }
        }
        isDragging = false;
        mouseMoved = false;
    });

    canvas.addEventListener('mouseleave', () => {
        isDragging = false;
        mouseMoved = false;
    });
}

// Función de HOVER
function checkRaycaster() {
    if (!particleGroup || isDragging) return;
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(particleGroup.children);
    if (intersects.length > 0) {
        const newIntersected = intersects[0].object;
        if (intersectedParticle !== newIntersected) {
            if (intersectedParticle) { intersectedParticle.scale.set(1, 1, 1); }
            intersectedParticle = newIntersected;
            intersectedParticle.scale.set(5, 5, 5); 
        }
    } else {
        if (intersectedParticle) {
            intersectedParticle.scale.set(1, 1, 1);
            intersectedParticle = null;
        }
    }
}
// --- 👆 FIN DE LA SECCIÓN DE EVENTOS 👆 ---


function animate() {
    requestAnimationFrame(animate);
    if (pivot) {
        if (isOnUploadPage) {
            // Lógica de /upload
            if (isScanning) {
                const elapsed = Date.now() - scanStartTime;
                let progress = elapsed / scanDuration;
                if (progress >= 1) {
                    progress = 1; isScanning = false; 
                    targetRotationY = 0; targetRotationX = 0; 
                } else {
                    targetRotationY = (progress * 2 - 1) * SCAN_ANGLE_Y;
                    targetRotationX = SCAN_ANGLE_X; 
                }
            }
            pivot.rotation.y += (targetRotationY - pivot.rotation.y) * 0.05;
            pivot.rotation.x += (targetRotationX - pivot.rotation.x) * 0.05;
        } else {
            // Lógica de /index
            if (!isDragging) { 
                const now = Date.now();
                if (now - lastRaycastTime > raycastInterval) {
                    checkRaycaster();
                    lastRaycastTime = now;
                }
            }
        }
    }
    if (renderer && scene && camera) { renderer.render(scene, camera); }
}

function setupResizeListener() {
    const container = canvas.parentElement;
    function onResize() {
        if (!container || !camera || !renderer) return;
        let width = container.clientWidth;
        let height = container.clientHeight;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height);
    }
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);
    onResize();
}

// Exportamos la lista de imágenes para el carrusel
window.ThreeJSApp = {
    getAllImagesData: () => allImagesData,
    resetHover: () => {
        if (intersectedParticle) {
            intersectedParticle.scale.set(1, 1, 1);
            intersectedParticle = null;
        }
    }
};