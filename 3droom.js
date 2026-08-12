/**
 * QuickLaunch 3D Hub — Three.js Experience
 *
 * Renders the user's shortcuts as interactive glassmorphism panels floating
 * in an atmospheric 3D space. Click a panel to launch that website.
 *
 * Architecture note: This file is loaded as an ES module from 3droom.html.
 * All Three.js imports resolve to locally vendored files (vendor/three/)
 * using relative paths — this satisfies the MV3 Content Security Policy
 * (script-src 'self') which blocks inline scripts and remote CDNs.
 */

import * as THREE from './vendor/three/build/three.module.js';
import { OrbitControls } from './vendor/three/addons/controls/OrbitControls.js';
import { EffectComposer } from './vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/three/addons/postprocessing/OutputPass.js';

// ==================== CONSTANTS ====================

const PANEL_W = 1.0;
const PANEL_H = 1.3;
const PANEL_D = 0.06;
const PANEL_GAP_Y = 1.7;
const ARC_RADIUS = 6.5;
const ARC_CENTER_Y_BASE = 2.0;   // base center; raised dynamically for tall grids
const FLOOR_MARGIN = 0.4;         // minimum gap between bottom panel and floor

// Single fixed look — no day/night toggle
const SCENE_CONFIG = {
    bgTop: '#0c0820',
    bgBottom: '#03030a',
    fogColor: 0x060410,
    fogDensity: 0.038,
    ambient: 0.35,
    sunIntensity: 0.6,
    sunColor: 0x8899ff,
    floorColor: 0x080812,
    floorRoughness: 0.1,
    floorMetalness: 0.7,
    bloomStrength: 0.65,
    bloomThreshold: 0.5,
    bloomRadius: 0.5,
    exposure: 0.95,
};

const DEFAULT_SHORTCUTS = [
    { id: '1', name: 'YouTube', url: 'https://youtube.com' },
    { id: '2', name: 'Netflix', url: 'https://netflix.com' },
    { id: '3', name: 'ChatGPT', url: 'https://chat.openai.com' },
    { id: '4', name: 'Gemini', url: 'https://gemini.google.com' },
    { id: '5', name: 'GitHub', url: 'https://github.com' },
    { id: '6', name: 'LeetCode', url: 'https://leetcode.com' },
];

// ==================== STATE ====================

let scene, camera, renderer, controls, composer, bloomPass;
let raycaster, mouse;
let panels = [];
let hoveredPanel = null;
let particleSystem;
let titleGroup;
let clock;
let introActive = true;
let introT = 0;
let ambientLight, sunLight, purpleLight, pinkLight;
let dynamicCenterY = ARC_CENTER_Y_BASE;
let lookTarget = new THREE.Vector3(0, ARC_CENTER_Y_BASE, 0);
let camEnd = new THREE.Vector3(0, 2.5, 9.0);

// ==================== ENTRY POINT ====================

async function main() {
    try {
        if (!checkWebGL()) {
            showError('WebGL Not Available', 'Your browser does not support WebGL, which is required for the 3D experience.');
            return;
        }

        const shortcuts = await loadShortcuts();

        // Compute dynamic center Y based on grid height BEFORE building scene
        const n = shortcuts.length;
        const numCols = Math.min(Math.ceil(Math.sqrt(n)), 6);
        const numRows = Math.ceil(n / numCols);
        const totalGridHeight = (numRows - 1) * PANEL_GAP_Y;
        const minBottomY = PANEL_H / 2 + FLOOR_MARGIN;
        dynamicCenterY = Math.max(ARC_CENTER_Y_BASE, minBottomY + totalGridHeight / 2);

        // Adjust camera target and end position to the dynamic center
        lookTarget = new THREE.Vector3(0, dynamicCenterY, 0);
        camEnd = new THREE.Vector3(0, dynamicCenterY + 0.5, 9.0);

        initRenderer();
        initScene();
        createEnvironment();
        initCamera();
        initControls();
        initPostProcessing();
        initLights();
        createFloor();
        createParticles();
        createTitle();
        await createPanels(shortcuts);
        initRaycasting();
        initUI();
        initResize();

        clock = new THREE.Clock();
        hideLoading();
        animate();
    } catch (err) {
        console.error('[3D Room] Initialization error:', err);
        showError('Initialization Failed', err.message || 'An unexpected error occurred while building the 3D scene.');
    }
}

// ==================== WEBGL CHECK ====================

function checkWebGL() {
    try {
        const c = document.createElement('canvas');
        return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) {
        return false;
    }
}

// ==================== SHORTCUT LOADING ====================

function loadShortcuts() {
    return new Promise((resolve) => {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            chrome.storage.local.get(['shortcuts'], (result) => {
                if (result.shortcuts && result.shortcuts.length > 0) {
                    resolve(result.shortcuts);
                } else {
                    resolve(DEFAULT_SHORTCUTS);
                }
            });
        } else {
            resolve(DEFAULT_SHORTCUTS);
        }
    });
}

function getFaviconUrl(url) {
    try {
        const u = new URL(url);
        return `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=128`;
    } catch (e) {
        return null;
    }
}

// ==================== RENDERER ====================

function initRenderer() {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = SCENE_CONFIG.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    document.getElementById('canvas-container').appendChild(renderer.domElement);
}

// ==================== SCENE & BACKGROUND ====================

function initScene() {
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(SCENE_CONFIG.fogColor, SCENE_CONFIG.fogDensity);
    setBackground(SCENE_CONFIG.bgTop, SCENE_CONFIG.bgBottom);
}

function setBackground(top, bottom) {
    const c = document.createElement('canvas');
    c.width = 2; c.height = 512;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 2, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (scene.background) scene.background.dispose?.();
    scene.background = tex;
}

// ==================== ENVIRONMENT MAP ====================

function createEnvironment() {
    const pmrem = new THREE.PMREMGenerator(renderer);

    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');

    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#2a1a4a');
    g.addColorStop(0.5, '#150d25');
    g.addColorStop(1, '#05050a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);

    // Soft light spots for richer reflections
    const s1 = ctx.createRadialGradient(128, 60, 0, 128, 60, 80);
    s1.addColorStop(0, 'rgba(139,127,255,0.4)');
    s1.addColorStop(1, 'rgba(139,127,255,0)');
    ctx.fillStyle = s1;
    ctx.fillRect(0, 0, 512, 256);

    const s2 = ctx.createRadialGradient(384, 80, 0, 384, 80, 70);
    s2.addColorStop(0, 'rgba(255,159,252,0.3)');
    s2.addColorStop(1, 'rgba(255,159,252,0)');
    ctx.fillStyle = s2;
    ctx.fillRect(0, 0, 512, 256);

    const envTex = new THREE.CanvasTexture(c);
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    const envMap = pmrem.fromEquirectangular(envTex).texture;
    envTex.dispose();
    pmrem.dispose();

    scene.environment = envMap;
}

// ==================== CAMERA ====================

function initCamera() {
    camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 12, 0.5);
    camera.lookAt(lookTarget);
}

// ==================== CONTROLS ====================

function initControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(lookTarget);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4;
    controls.maxDistance = 16;
    controls.maxPolarAngle = Math.PI * 0.5;  // never below floor
    controls.minPolarAngle = Math.PI * 0.12;
    controls.enablePan = false;
    controls.enabled = false; // disabled during intro
    controls.update();
}

// ==================== POST PROCESSING ====================

function initPostProcessing() {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));

    bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        SCENE_CONFIG.bloomStrength,
        SCENE_CONFIG.bloomRadius,
        SCENE_CONFIG.bloomThreshold,
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
}

// ==================== LIGHTS ====================

function initLights() {
    ambientLight = new THREE.AmbientLight(0x8888bb, SCENE_CONFIG.ambient);
    scene.add(ambientLight);

    sunLight = new THREE.DirectionalLight(SCENE_CONFIG.sunColor, SCENE_CONFIG.sunIntensity);
    sunLight.position.set(5, 10, 3);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 30;
    sunLight.shadow.camera.left = -12;
    sunLight.shadow.camera.right = 12;
    sunLight.shadow.camera.top = 12;
    sunLight.shadow.camera.bottom = -12;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    purpleLight = new THREE.PointLight(0x5227ff, 10, 18, 1.5);
    purpleLight.position.set(-5, dynamicCenterY + 1, -1);
    scene.add(purpleLight);

    pinkLight = new THREE.PointLight(0xff9ffc, 8, 16, 1.5);
    pinkLight.position.set(5, dynamicCenterY + 0.5, -1);
    scene.add(pinkLight);
}

// ==================== FLOOR ====================

function createFloor() {
    const geo = new THREE.PlaneGeometry(60, 60);
    const mat = new THREE.MeshStandardMaterial({
        color: SCENE_CONFIG.floorColor,
        roughness: SCENE_CONFIG.floorRoughness,
        metalness: SCENE_CONFIG.floorMetalness,
        envMapIntensity: 1.0,
    });
    const floor = new THREE.Mesh(geo, mat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    scene.userData.floor = floor;

    // Subtle grid for depth
    const grid = new THREE.GridHelper(60, 30, 0x221144, 0x111122);
    grid.material.opacity = 0.1;
    grid.material.transparent = true;
    grid.position.y = 0.001;
    scene.add(grid);
}

// ==================== PARTICLES ====================

function createParticles() {
    const count = 500;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
        positions[i * 3]     = (Math.random() - 0.5) * 25;
        positions[i * 3 + 1] = Math.random() * 9;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 25;
        speeds[i] = 0.003 + Math.random() * 0.01;
        phases[i] = Math.random() * Math.PI * 2;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    // Soft circular sprite
    const pc = document.createElement('canvas');
    pc.width = 64; pc.height = 64;
    const pctx = pc.getContext('2d');
    const pg = pctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    pg.addColorStop(0, 'rgba(255,255,255,1)');
    pg.addColorStop(0.5, 'rgba(255,255,255,0.3)');
    pg.addColorStop(1, 'rgba(255,255,255,0)');
    pctx.fillStyle = pg;
    pctx.fillRect(0, 0, 64, 64);

    const material = new THREE.PointsMaterial({
        map: new THREE.CanvasTexture(pc),
        size: 0.06,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
    });

    particleSystem = new THREE.Points(geometry, material);
    particleSystem.userData = { speeds, phases };
    scene.add(particleSystem);
}

// ==================== TITLE ====================

function createTitle() {
    titleGroup = new THREE.Group();

    const titleY = dynamicCenterY + (Math.ceil(Math.sqrt(
        (panels.length || DEFAULT_SHORTCUTS.length)) ) * PANEL_GAP_Y) / 2 + 1.2;
    titleGroup.position.set(0, titleY, 0);

    // --- Backing panel (dark glass sign) ---
    const backingW = 6.5;
    const backingH = 1.4;
    const backing = new THREE.Mesh(
        new THREE.BoxGeometry(backingW, backingH, 0.08),
        new THREE.MeshStandardMaterial({
            color: 0x0a0a18,
            metalness: 0.4,
            roughness: 0.15,
            transparent: true,
            opacity: 0.6,
            envMapIntensity: 2.0,
        }),
    );
    backing.castShadow = true;
    titleGroup.add(backing);

    // --- Illuminated edge frame (glowing border) ---
    const frameMat = new THREE.MeshBasicMaterial({
        color: 0x8b7fff,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });
    const frame = new THREE.Mesh(
        new THREE.PlaneGeometry(backingW + 0.15, backingH + 0.15),
        frameMat,
    );
    frame.position.z = -0.05;
    titleGroup.add(frame);

    // --- Text canvas (high-res, bold, with glow) ---
    const c = document.createElement('canvas');
    c.width = 2048; c.height = 512;
    const ctx = c.getContext('2d');

    ctx.clearRect(0, 0, 2048, 512);

    // Outer glow layers
    ctx.shadowColor = '#8b7fff';
    ctx.shadowBlur = 40;
    ctx.fillStyle = '#c9aaff';
    ctx.font = '700 130px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('QuickLaunch', 1024, 256);

    // Sharper top layer
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('QuickLaunch', 1024, 256);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const text = new THREE.Mesh(
        new THREE.PlaneGeometry(backingW - 0.3, backingH - 0.3),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true }),
    );
    text.position.z = 0.05;
    titleGroup.add(text);

    // --- Title lights ---
    const titleLightL = new THREE.PointLight(0x5227ff, 3, 4, 2);
    titleLightL.position.set(-2.5, 0, 1);
    titleGroup.add(titleLightL);

    const titleLightR = new THREE.PointLight(0xff9ffc, 3, 4, 2);
    titleLightR.position.set(2.5, 0, 1);
    titleGroup.add(titleLightR);

    scene.add(titleGroup);
}

// ==================== PANELS ====================

async function createPanels(shortcuts) {
    if (!shortcuts || shortcuts.length === 0) {
        shortcuts = DEFAULT_SHORTCUTS;
    }

    const n = shortcuts.length;
    const numCols = Math.min(Math.ceil(Math.sqrt(n)), 6);
    const numRows = Math.ceil(n / numCols);
    const arcStep = numCols <= 4 ? 0.28 : 0.22;

    const built = shortcuts.map((sc, i) => {
        const col = i % numCols;
        const row = Math.floor(i / numCols);
        return createPanel(sc, col, row, numCols, numRows, arcStep, i);
    });

    panels = await Promise.all(built);
    panels.forEach(p => scene.add(p.group));
}

async function createPanel(shortcut, col, row, numCols, numRows, arcStep, index) {
    const colAngle = (col - (numCols - 1) / 2) * arcStep;
    const x = Math.sin(colAngle) * ARC_RADIUS;
    const z = -Math.cos(colAngle) * ARC_RADIUS;
    const y = dynamicCenterY + ((numRows - 1) / 2 - row) * PANEL_GAP_Y;

    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = -colAngle; // face the center

    // --- Glass body (slightly larger, more premium) ---
    const glassMat = new THREE.MeshStandardMaterial({
        color: 0x12122a,
        metalness: 0.35,
        roughness: 0.08,
        transparent: true,
        opacity: 0.45,
        envMapIntensity: 2.5,
        side: THREE.DoubleSide,
    });
    const glassBody = new THREE.Mesh(new THREE.BoxGeometry(PANEL_W, PANEL_H, PANEL_D), glassMat);
    glassBody.castShadow = true;
    glassBody.receiveShadow = true;
    glassBody.userData.panelIndex = index;
    group.add(glassBody);

    // --- Illuminated edge frame (glowing border around the glass) ---
    const hue = (index * 47) % 360;
    const panelColor = new THREE.Color().setHSL(hue / 360, 0.75, 0.62);
    const edgeMat = new THREE.MeshBasicMaterial({
        color: panelColor,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });
    const edge = new THREE.Mesh(
        new THREE.PlaneGeometry(PANEL_W + 0.08, PANEL_H + 0.08),
        edgeMat,
    );
    edge.position.z = -PANEL_D / 2 - 0.015;
    group.add(edge);

    // --- Favicon / letter icon ---
    const iconTexture = await loadIconTexture(shortcut, hue);
    const iconSize = 0.62;
    const icon = new THREE.Mesh(
        new THREE.PlaneGeometry(iconSize, iconSize),
        new THREE.MeshBasicMaterial({ map: iconTexture, transparent: true }),
    );
    icon.position.set(0, 0.12, PANEL_D / 2 + 0.005);
    group.add(icon);

    // --- Soft glow behind icon ---
    const iconGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(iconSize * 1.5, iconSize * 1.5),
        new THREE.MeshBasicMaterial({
            color: panelColor,
            transparent: true,
            opacity: 0.12,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        }),
    );
    iconGlow.position.set(0, 0.12, PANEL_D / 2 + 0.001);
    group.add(iconGlow);

    // --- Website name ---
    const nameTex = createTextTexture(shortcut.name || 'Unknown', panelColor);
    const name = new THREE.Mesh(
        new THREE.PlaneGeometry(0.88, 0.14),
        new THREE.MeshBasicMaterial({ map: nameTex, transparent: true }),
    );
    name.position.set(0, -0.4, PANEL_D / 2 + 0.005);
    group.add(name);

    // --- Panel light ---
    const light = new THREE.PointLight(panelColor.getHex(), 1.5, 3.5, 2);
    light.position.set(0, 0, -0.3);
    group.add(light);

    const panelData = {
        group, glassBody, edge, icon, iconGlow, name, light,
        url: shortcut.url,
        nameText: shortcut.name || '',
        basePosition: group.position.clone(),
        floatPhase: Math.random() * Math.PI * 2,
        floatSpeed: 0.5 + Math.random() * 0.3,
        currentScale: 1,
        targetScale: 1,
        currentZOffset: 0,
        targetZOffset: 0,
        pressStart: null,
    };

    glassBody.userData.panel = panelData;
    return panelData;
}

async function loadIconTexture(shortcut, hue) {
    // Try real favicon first
    const faviconUrl = getFaviconUrl(shortcut.url);
    if (faviconUrl) {
        const tex = await loadFaviconTexture(faviconUrl);
        if (tex) return wrapFaviconInFrame(tex);
    }
    // Fallback: letter icon
    const letter = (shortcut.name || shortcut.url || '?')[0];
    return createLetterTexture(letter, hue);
}

function loadFaviconTexture(url) {
    return new Promise((resolve) => {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(
            url,
            (tex) => { tex.colorSpace = THREE.SRGBColorSpace; resolve(tex); },
            undefined,
            () => resolve(null),
        );
    });
}

/**
 * Composite the raw favicon onto a larger canvas with a rounded white frame
 * and subtle glow, so every icon looks polished and consistent regardless
 * of source favicon quality.
 */
function wrapFaviconInFrame(faviconTex) {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');

    // Draw the favicon from its texture onto a temp canvas
    const tmp = document.createElement('canvas');
    tmp.width = faviconTex.image.width || 128;
    tmp.height = faviconTex.image.height || 128;
    tmp.getContext('2d').drawImage(faviconTex.image, 0, 0);

    // Soft glow behind
    ctx.shadowColor = 'rgba(255,255,255,0.5)';
    ctx.shadowBlur = 20;

    // Rounded white frame
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.roundRect(20, 20, size - 40, size - 40, 28);
    ctx.fill();

    // Reset shadow for favicon
    ctx.shadowBlur = 0;

    // Draw favicon centered, scaled to fit with padding
    const padding = 48;
    const iconArea = size - padding * 2;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(padding, padding, iconArea, iconArea, 16);
    ctx.clip();
    ctx.drawImage(tmp, padding, padding, iconArea, iconArea);
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createLetterTexture(letter, hue) {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');

    // Glow
    ctx.shadowColor = `hsl(${hue}, 80%, 60%)`;
    ctx.shadowBlur = 24;

    // Gradient rounded background
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, `hsl(${hue}, 75%, 55%)`);
    g.addColorStop(1, `hsl(${(hue + 40) % 360}, 75%, 38%)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(20, 20, size - 40, size - 40, 28);
    ctx.fill();

    // White letter
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.98)';
    ctx.font = 'bold 130px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter.toUpperCase(), size / 2, size / 2 + 4);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createTextTexture(text, color) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 160;
    const ctx = c.getContext('2d');

    const hex = '#' + color.getHexString();
    ctx.fillStyle = hex;
    ctx.font = '600 44px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let display = text;
    const maxW = 960;
    if (ctx.measureText(display).width > maxW) {
        while (display.length > 0 && ctx.measureText(display + '…').width > maxW) {
            display = display.slice(0, -1);
        }
        display += '…';
    }
    ctx.fillText(display, 512, 80);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

// ==================== RAYCASTING / INTERACTION ====================

function initRaycasting() {
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2(-1000, -1000);
    renderer.domElement.addEventListener('pointermove', onMouseMove);
    renderer.domElement.addEventListener('click', onClick);
}

function onMouseMove(event) {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    const tooltip = document.getElementById('tooltip');

    if (introActive) {
        tooltip.classList.remove('visible');
        return;
    }

    raycaster.setFromCamera(mouse, camera);
    const meshes = panels.map(p => p.glassBody);
    const hits = raycaster.intersectObjects(meshes);

    if (hits.length > 0) {
        const panel = hits[0].object.userData.panel;
        if (panel && hoveredPanel !== panel) {
            if (hoveredPanel) {
                hoveredPanel.targetScale = 1;
                hoveredPanel.targetZOffset = 0;
            }
            hoveredPanel = panel;
            panel.targetScale = 1.08;
            panel.targetZOffset = 0.18;
        }
        renderer.domElement.style.cursor = 'pointer';
        tooltip.textContent = panel.nameText;
        tooltip.style.left = event.clientX + 'px';
        tooltip.style.top = event.clientY + 'px';
        tooltip.classList.add('visible');
    } else {
        if (hoveredPanel) {
            hoveredPanel.targetScale = 1;
            hoveredPanel.targetZOffset = 0;
            hoveredPanel = null;
        }
        renderer.domElement.style.cursor = 'grab';
        tooltip.classList.remove('visible');
    }
}

function onClick() {
    if (introActive) return;

    raycaster.setFromCamera(mouse, camera);
    const meshes = panels.map(p => p.glassBody);
    const hits = raycaster.intersectObjects(meshes);

    if (hits.length > 0) {
        const panel = hits[0].object.userData.panel;
        if (!panel) return;

        panel.pressStart = clock.getElapsedTime();

        setTimeout(() => {
            if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
                chrome.tabs.create({ url: panel.url });
            } else {
                window.open(panel.url, '_blank');
            }
        }, 200);
    }
}

// ==================== ANIMATION ====================

function animate() {
    requestAnimationFrame(animate);

    const delta = clock.getDelta();
    const elapsed = clock.getElapsedTime();

    // --- Camera intro ---
    if (introActive) {
        introT += delta * 0.7;
        if (introT >= 1) {
            introT = 1;
            introActive = false;
            controls.enabled = true;
            controls.update();
            document.getElementById('ui').classList.add('visible');
            document.getElementById('hint').classList.add('visible');
        }
        const t = easeInOutCubic(introT);
        camera.position.lerpVectors(new THREE.Vector3(0, 12, 0.5), camEnd, t);
        camera.lookAt(lookTarget);
    } else {
        controls.update();
    }

    // --- Panels ---
    const tmpForward = new THREE.Vector3();
    panels.forEach(p => {
        // Gentle float
        const floatY = Math.sin(elapsed * p.floatSpeed + p.floatPhase) * 0.04;
        p.group.position.y = p.basePosition.y + floatY;

        // Scale lerp (hover)
        p.currentScale += (p.targetScale - p.currentScale) * 0.15;

        // Z offset lerp (hover push toward camera)
        p.currentZOffset += (p.targetZOffset - p.currentZOffset) * 0.15;
        tmpForward.set(0, 0, 1).applyQuaternion(p.group.quaternion);
        p.group.position.x = p.basePosition.x + tmpForward.x * p.currentZOffset;
        p.group.position.z = p.basePosition.z + tmpForward.z * p.currentZOffset;

        // Glow / light
        const glowTarget = p === hoveredPanel ? 0.65 : 0.35;
        p.edge.material.opacity += (glowTarget - p.edge.material.opacity) * 0.1;
        p.iconGlow.material.opacity += ((p === hoveredPanel ? 0.3 : 0.12) - p.iconGlow.material.opacity) * 0.1;
        p.light.intensity = (p === hoveredPanel ? 3.5 : 1.5) + Math.sin(elapsed * 2 + p.floatPhase) * 0.2;

        // Press animation
        let scale = p.currentScale;
        if (p.pressStart !== null) {
            const pt = elapsed - p.pressStart;
            if (pt < 0.2) {
                scale *= 1 - Math.sin((pt / 0.2) * Math.PI) * 0.08;
            } else {
                p.pressStart = null;
            }
        }
        p.group.scale.setScalar(scale);
    });

    // --- Particles ---
    if (particleSystem) {
        const pos = particleSystem.geometry.attributes.position.array;
        const { speeds, phases } = particleSystem.userData;
        for (let i = 0; i < speeds.length; i++) {
            pos[i * 3 + 1] += speeds[i];
            pos[i * 3]     += Math.sin(elapsed * 0.3 + phases[i]) * 0.002;
            if (pos[i * 3 + 1] > 9) {
                pos[i * 3 + 1] = 0;
                pos[i * 3]     = (Math.random() - 0.5) * 25;
                pos[i * 3 + 2] = (Math.random() - 0.5) * 25;
            }
        }
        particleSystem.geometry.attributes.position.needsUpdate = true;
    }

    // --- Title float ---
    if (titleGroup) {
        titleGroup.position.y += Math.sin(elapsed * 0.5) * 0.003 - 0.0015;
    }

    // --- Accent light pulse ---
    if (purpleLight && pinkLight) {
        purpleLight.intensity = 10 + Math.sin(elapsed * 0.8) * 1.5;
        pinkLight.intensity   = 8 + Math.sin(elapsed * 1.1 + 1) * 1.2;
    }

    composer.render();
}

function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// ==================== UI ====================

function initUI() {
    document.getElementById('resetView').addEventListener('click', () => {
        const startPos = camera.position.clone();
        const startTarget = controls.target.clone();
        let t = 0;
        const dur = 0.8;
        const step = () => {
            t += 1 / 60;
            const p = Math.min(t / dur, 1);
            const e = easeInOutCubic(p);
            camera.position.lerpVectors(startPos, camEnd, e);
            controls.target.lerpVectors(startTarget, lookTarget, e);
            controls.update();
            if (p < 1) requestAnimationFrame(step);
        };
        step();
    });

    document.getElementById('backToTab').addEventListener('click', () => {
        window.close();
    });
}

// ==================== RESIZE ====================

function initResize() {
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        composer.setSize(window.innerWidth, window.innerHeight);
    });
}

// ==================== LOADING / ERROR ====================

function hideLoading() {
    document.getElementById('loading').classList.add('hidden');
}

function showError(title, message) {
    document.getElementById('loading').classList.add('hidden');
    const err = document.getElementById('error');
    err.classList.remove('hidden');
    document.getElementById('errorTitle').textContent = title;
    document.getElementById('errorMessage').textContent = message;
}

// ==================== START ====================

main();
