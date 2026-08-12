/**
 * QuickLaunch 3D Hub — Three.js Experience
 *
 * Renders the user's shortcuts as interactive glassmorphism panels floating
 * in an atmospheric 3D space. Click a panel to launch that website.
 *
 * Architecture note: This file is loaded as an ES module from 3droom.html.
 * All Three.js imports resolve through the importmap to locally vendored files
 * (vendor/three/) — this satisfies the MV3 Content Security Policy
 * (script-src 'self') which blocks inline scripts and remote CDNs.
 */

import * as THREE from './vendor/three/build/three.module.js';
import { OrbitControls } from './vendor/three/addons/controls/OrbitControls.js';
import { EffectComposer } from './vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/three/addons/postprocessing/OutputPass.js';

// ==================== CONSTANTS ====================

const PANEL_W = 0.95;
const PANEL_H = 1.25;
const PANEL_D = 0.05;
const PANEL_GAP_Y = 1.55;
const ARC_RADIUS = 6.5;
const ARC_CENTER_Y = 1.7;

const camStart = new THREE.Vector3(0, 10, 0.5);
const camEnd = new THREE.Vector3(0, 2.3, 8.8);
const lookTarget = new THREE.Vector3(0, 1.7, 0);

const THEME = {
    day: {
        bgTop: '#1a1030',
        bgBottom: '#05050a',
        fogColor: 0x0a0815,
        fogDensity: 0.042,
        ambient: 0.55,
        sunIntensity: 1.4,
        sunColor: 0xfff0e0,
        floorColor: 0x0d0d18,
        floorRoughness: 0.18,
        floorMetalness: 0.55,
        bloomStrength: 0.35,
        bloomThreshold: 0.72,
        exposure: 1.1,
    },
    night: {
        bgTop: '#080418',
        bgBottom: '#010104',
        fogColor: 0x040408,
        fogDensity: 0.055,
        ambient: 0.18,
        sunIntensity: 0.25,
        sunColor: 0x3355aa,
        floorColor: 0x05050c,
        floorRoughness: 0.08,
        floorMetalness: 0.75,
        bloomStrength: 0.75,
        bloomThreshold: 0.48,
        exposure: 0.85,
    },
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
let titleMesh;
let clock;
let theme = 'day';
let introActive = true;
let introT = 0;
let ambientLight, sunLight, purpleLight, pinkLight;

// ==================== ENTRY POINT ====================

async function main() {
    try {
        if (!checkWebGL()) {
            showError('WebGL Not Available', 'Your browser does not support WebGL, which is required for the 3D experience.');
            return;
        }

        const shortcuts = await loadShortcuts();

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
        applyTheme(theme);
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
    renderer.toneMappingExposure = THEME.day.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    document.getElementById('canvas-container').appendChild(renderer.domElement);
}

// ==================== SCENE & BACKGROUND ====================

function initScene() {
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(THEME.day.fogColor, THEME.day.fogDensity);
    setBackground(THEME.day.bgTop, THEME.day.bgBottom);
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
    camera.position.copy(camStart);
    camera.lookAt(lookTarget);
}

// ==================== CONTROLS ====================

function initControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(lookTarget);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 3.5;
    controls.maxDistance = 16;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.minPolarAngle = Math.PI * 0.15;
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
        THEME.day.bloomStrength,
        0.4,
        THEME.day.bloomThreshold,
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
}

// ==================== LIGHTS ====================

function initLights() {
    ambientLight = new THREE.AmbientLight(0xaaaaff, THEME.day.ambient);
    scene.add(ambientLight);

    sunLight = new THREE.DirectionalLight(THEME.day.sunColor, THEME.day.sunIntensity);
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

    purpleLight = new THREE.PointLight(0x5227ff, 8, 16, 1.5);
    purpleLight.position.set(-4, 3, -1);
    scene.add(purpleLight);

    pinkLight = new THREE.PointLight(0xff9ffc, 6, 14, 1.5);
    pinkLight.position.set(4, 2.5, -1);
    scene.add(pinkLight);
}

// ==================== FLOOR ====================

function createFloor() {
    const geo = new THREE.PlaneGeometry(60, 60);
    const mat = new THREE.MeshStandardMaterial({
        color: THEME.day.floorColor,
        roughness: THEME.day.floorRoughness,
        metalness: THEME.day.floorMetalness,
        envMapIntensity: 1.0,
    });
    const floor = new THREE.Mesh(geo, mat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    scene.userData.floor = floor;

    // Subtle grid for depth
    const grid = new THREE.GridHelper(60, 30, 0x221144, 0x111122);
    grid.material.opacity = 0.12;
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
        positions[i * 3 + 1] = Math.random() * 8;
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
        opacity: 0.35,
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
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 200;
    const ctx = c.getContext('2d');

    const g = ctx.createLinearGradient(0, 0, 1024, 0);
    g.addColorStop(0, '#8b7fff');
    g.addColorStop(0.5, '#c9aaff');
    g.addColorStop(1, '#ff9ffc');
    ctx.fillStyle = g;
    ctx.font = '300 72px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('QuickLaunch', 512, 100);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    titleMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(5, 1),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85 }),
    );
    titleMesh.position.set(0, 4.3, 0);
    scene.add(titleMesh);
}

// ==================== PANELS ====================

async function createPanels(shortcuts) {
    if (!shortcuts || shortcuts.length === 0) {
        shortcuts = DEFAULT_SHORTCUTS;
    }

    const n = shortcuts.length;
    const numCols = Math.min(Math.ceil(Math.sqrt(n)), 6);
    const numRows = Math.ceil(n / numCols);
    const arcStep = numCols <= 4 ? 0.26 : 0.20;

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
    const y = ARC_CENTER_Y + ((numRows - 1) / 2 - row) * PANEL_GAP_Y;

    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = -colAngle; // face the center

    // --- Glass body ---
    const glassMat = new THREE.MeshStandardMaterial({
        color: 0x161628,
        metalness: 0.3,
        roughness: 0.12,
        transparent: true,
        opacity: 0.35,
        envMapIntensity: 2.0,
        side: THREE.DoubleSide,
    });
    const glassBody = new THREE.Mesh(new THREE.BoxGeometry(PANEL_W, PANEL_H, PANEL_D), glassMat);
    glassBody.castShadow = true;
    glassBody.receiveShadow = true;
    glassBody.userData.panelIndex = index;
    group.add(glassBody);

    // --- Border glow (behind panel, larger) ---
    const hue = (index * 47) % 360;
    const panelColor = new THREE.Color().setHSL(hue / 360, 0.7, 0.6);
    const borderMat = new THREE.MeshBasicMaterial({
        color: panelColor,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });
    const border = new THREE.Mesh(
        new THREE.PlaneGeometry(PANEL_W * 1.14, PANEL_H * 1.08),
        borderMat,
    );
    border.position.z = -PANEL_D / 2 - 0.02;
    group.add(border);

    // --- Favicon / letter icon ---
    const faviconUrl = getFaviconUrl(shortcut.url);
    let iconTexture = null;
    if (faviconUrl) {
        iconTexture = await loadFaviconTexture(faviconUrl);
    }
    if (!iconTexture) {
        const letter = (shortcut.name || shortcut.url || '?')[0];
        iconTexture = createLetterTexture(letter, hue);
    }

    const icon = new THREE.Mesh(
        new THREE.PlaneGeometry(0.55, 0.55),
        new THREE.MeshBasicMaterial({ map: iconTexture, transparent: true }),
    );
    icon.position.set(0, 0.16, PANEL_D / 2 + 0.01);
    group.add(icon);

    // --- Website name ---
    const nameTex = createTextTexture(shortcut.name || 'Unknown');
    const name = new THREE.Mesh(
        new THREE.PlaneGeometry(0.85, 0.13),
        new THREE.MeshBasicMaterial({ map: nameTex, transparent: true }),
    );
    name.position.set(0, -0.36, PANEL_D / 2 + 0.01);
    group.add(name);

    // --- Panel light ---
    const light = new THREE.PointLight(panelColor.getHex(), 1.5, 3, 2);
    light.position.set(0, 0, -0.3);
    group.add(light);

    const panelData = {
        group, glassBody, border, icon, name, light,
        url: shortcut.url,
        nameText: shortcut.name || '',
        basePosition: group.position.clone(),
        baseRotationY: -colAngle,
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

function createLetterTexture(letter, hue) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');

    const g = ctx.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, `hsl(${hue}, 70%, 55%)`);
    g.addColorStop(1, `hsl(${(hue + 40) % 360}, 70%, 40%)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(4, 4, 120, 120, 28);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = 'bold 72px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter.toUpperCase(), 64, 68);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createTextTexture(text) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 80;
    const ctx = c.getContext('2d');

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '500 32px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let display = text;
    const maxW = 480;
    if (ctx.measureText(display).width > maxW) {
        while (display.length > 0 && ctx.measureText(display + '…').width > maxW) {
            display = display.slice(0, -1);
        }
        display += '…';
    }
    ctx.fillText(display, 256, 40);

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
            panel.targetZOffset = 0.15;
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
        camera.position.lerpVectors(camStart, camEnd, t);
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
        const glowTarget = p === hoveredPanel ? 0.5 : 0.18;
        p.border.material.opacity += (glowTarget - p.border.material.opacity) * 0.1;
        p.light.intensity = (p === hoveredPanel ? 3 : 1.5) + Math.sin(elapsed * 2 + p.floatPhase) * 0.2;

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
            if (pos[i * 3 + 1] > 8) {
                pos[i * 3 + 1] = 0;
                pos[i * 3]     = (Math.random() - 0.5) * 25;
                pos[i * 3 + 2] = (Math.random() - 0.5) * 25;
            }
        }
        particleSystem.geometry.attributes.position.needsUpdate = true;
    }

    // --- Title float ---
    if (titleMesh) {
        titleMesh.position.y = 4.3 + Math.sin(elapsed * 0.5) * 0.08;
    }

    // --- Accent light pulse ---
    if (purpleLight && pinkLight) {
        purpleLight.intensity = (theme === 'day' ? 8 : 12) + Math.sin(elapsed * 0.8) * 1.5;
        pinkLight.intensity   = (theme === 'day' ? 6 : 10) + Math.sin(elapsed * 1.1 + 1) * 1.2;
    }

    composer.render();
}

function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// ==================== THEME ====================

function applyTheme(name) {
    theme = name;
    const t = THEME[name];

    scene.fog.color.setHex(t.fogColor);
    scene.fog.density = t.fogDensity;
    setBackground(t.bgTop, t.bgBottom);

    ambientLight.intensity = t.ambient;
    sunLight.intensity = t.sunIntensity;
    sunLight.color.setHex(t.sunColor);

    if (scene.userData.floor) {
        const m = scene.userData.floor.material;
        m.color.setHex(t.floorColor);
        m.roughness = t.floorRoughness;
        m.metalness = t.floorMetalness;
    }

    bloomPass.strength = t.bloomStrength;
    bloomPass.threshold = t.bloomThreshold;
    renderer.toneMappingExposure = t.exposure;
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

    document.getElementById('toggleTheme').addEventListener('click', (e) => {
        const next = theme === 'day' ? 'night' : 'day';
        applyTheme(next);
        const btn = e.currentTarget;
        btn.querySelector('span:first-child').textContent = next === 'day' ? '🌙' : '☀️';
        btn.querySelector('.label').textContent = next === 'day' ? 'Night' : 'Day';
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
