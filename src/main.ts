import * as THREE from 'three';
import * as TWEEN from '@tweenjs/tween.js';
import { createVaseAssembly } from './vase';
import { generateFlowerSpec, createFlowerFromSpec } from './flowers';
import { playWaterSound } from './audio';
import { setupUI, showToast, hideInstruction } from './ui';
import {
  SpeciesFilter,
  decodeBouquetFromUrl,
} from './state';
import { generateSpotifyStyleCard } from './shareCard';

// --- Decode Initial State (Default or Shared Gift URL) ---
const { config: bouquetConfig, isShared } = decodeBouquetFromUrl();

// --- Scene Setup ---
const container = document.getElementById('canvas-container') as HTMLDivElement;
const scene = new THREE.Scene();

const DAY_BG = 0xF7EFE5;
const NIGHT_BG = 0x1E1B2E;

scene.background = new THREE.Color(bouquetConfig.isNight ? NIGHT_BG : DAY_BG);
scene.fog = new THREE.FogExp2(bouquetConfig.isNight ? NIGHT_BG : DAY_BG, 0.03);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 3.0, 11.8);
camera.lookAt(0, 0.2, 0);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// --- High-DPI Canvas Text Engine (Immune to Browser Dark-Mode Inversion) ---
const titleCanvas = document.getElementById('title-canvas') as HTMLCanvasElement;
const RTL_CHAR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]/;

function renderTitleCanvas(): void {
  if (!titleCanvas) return;
  const ctx = titleCanvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio, 2);
  const rect = titleCanvas.getBoundingClientRect();
  const width = Math.max(rect.width || 240, 220);
  const height = rect.height || 68;

  titleCanvas.width = width * dpr;
  titleCanvas.height = height * dpr;
  ctx.scale(dpr, dpr);

  ctx.clearRect(0, 0, width, height);

  const rawName = bouquetConfig.recipient?.trim() || '';
  const hasCustomName = Boolean(rawName && rawName.toLowerCase() !== 'there');
  const isRtlName = RTL_CHAR.test(rawName);

  const titleSize = width < 280 ? 19 : 22;
  ctx.font = `700 ${titleSize}px "Playfair Display", "Vazirmatn", Georgia, serif`;
  ctx.fillStyle = bouquetConfig.isNight ? '#F3E8FF' : '#2D2D2D';

  if (!hasCustomName) {
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillText('Some flowers for you', 0, 28, width);
  } else if (isRtlName) {
    // Draw English prefix LTR, then append RTL name cleanly on the right end
    const prefix = 'Some flowers for ';
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillText(prefix, 0, 28, width);

    const prefixWidth = ctx.measureText(prefix).width;
    const nameMaxWidth = Math.max(40, width - prefixWidth);
    ctx.direction = 'rtl';
    ctx.textAlign = 'left';
    ctx.fillText(`\u2067${rawName}\u2069`, prefixWidth + 4, 28, nameMaxWidth);
  } else {
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillText(`Some flowers for ${rawName}`, 0, 28, width);
  }

  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.font = '500 11.5px "Plus Jakarta Sans", "Vazirmatn", sans-serif';
  ctx.fillStyle = bouquetConfig.isNight ? '#D8B4FE' : '#5A5A5A';
  ctx.fillText('Drag to spin • Open Customize to design', 0, 52, width);
}
document.fonts.ready.then(() => renderTitleCanvas());

// --- Lighting Rig ---
const ambientLight = new THREE.AmbientLight(0xfff3e6, 0.75);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xfffaed, 1.35);
sunLight.position.set(5, 12, 6);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 1024;
sunLight.shadow.mapSize.height = 1024;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

const softFillLight = new THREE.DirectionalLight(0xd9b3ff, 0.45);
softFillLight.position.set(-5, 4, -4);
scene.add(softFillLight);

const bouquetGlow = new THREE.PointLight(0xffd1a4, 0.8, 8);
bouquetGlow.position.set(0, 1.8, 0);
scene.add(bouquetGlow);

// --- Positioned Rig ---
const { gardenRig, tagGroup, setVaseColors } = createVaseAssembly();
setVaseColors(bouquetConfig.vaseColor, bouquetConfig.rimColor);

let targetRigX = 0;
let targetRigY = -0.95;
let currentRigY = -0.95;
gardenRig.position.y = currentRigY;
scene.add(gardenRig);

function handleStudioToggle(isOpen: boolean): void {
  const isDesktop = window.innerWidth >= 768;
  if (isOpen) {
    if (isDesktop) {
      targetRigX = -1.45;
      targetRigY = -0.95;
      new TWEEN.Tween(camera.position).to({ z: 12.2 }, 400).easing(TWEEN.Easing.Cubic.Out).start();
    } else {
      targetRigX = 0;
      targetRigY = 0.55;
      new TWEEN.Tween(camera.position).to({ z: 13.8 }, 400).easing(TWEEN.Easing.Cubic.Out).start();
    }
  } else {
    targetRigX = 0;
    targetRigY = -0.95;
    new TWEEN.Tween(camera.position).to({ z: 11.8 }, 400).easing(TWEEN.Easing.Cubic.Out).start();
  }
}

const flowersGroup = new THREE.Group();
gardenRig.add(flowersGroup);
const flowerInstances: THREE.Group[] = [];

function spawnFlower(
  speciesChoice: SpeciesFilter = 'mix',
  colorChoice: number | null = null,
  silent = false
): void {
  const spec = generateFlowerSpec(speciesChoice, colorChoice);
  bouquetConfig.flowers.push(spec);
  const flower = createFlowerFromSpec(spec, silent);
  flowersGroup.add(flower);
  flowerInstances.push(flower);

  if (flowerInstances.length > 36) {
    bouquetConfig.flowers.shift();
    const oldest = flowerInstances.shift();
    if (oldest) {
      new TWEEN.Tween(oldest.scale)
        .to({ x: 0.001, y: 0.001, z: 0.001 }, 400)
        .onComplete(() => flowersGroup.remove(oldest))
        .start();
    }
  }
}

function undoLastFlower(): void {
  if (flowerInstances.length === 0) return;
  bouquetConfig.flowers.pop();
  const last = flowerInstances.pop();
  if (last) {
    new TWEEN.Tween(last.scale)
      .to({ x: 0.001, y: 0.001, z: 0.001 }, 280)
      .onComplete(() => flowersGroup.remove(last))
      .start();
  }
}

function clearAllFlowers(): void {
  bouquetConfig.flowers = [];
  while (flowerInstances.length > 0) {
    const fl = flowerInstances.pop();
    if (fl) flowersGroup.remove(fl);
  }
  showToast('Vase cleared — ready for your design!', '✨');
}

// --- Floating Particles ---
const particleCount = 70;
const particleGeo = new THREE.BufferGeometry();
const particlePositions = new Float32Array(particleCount * 3);
const particleVelocities: { x: number; y: number; z: number }[] = [];

for (let i = 0; i < particleCount * 3; i += 3) {
  particlePositions[i] = (Math.random() - 0.5) * 6;
  particlePositions[i + 1] = 0.5 + Math.random() * 4.5;
  particlePositions[i + 2] = (Math.random() - 0.5) * 6;
  particleVelocities.push({
    x: (Math.random() - 0.5) * 0.004,
    y: 0.002 + Math.random() * 0.005,
    z: (Math.random() - 0.5) * 0.004,
  });
}
particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));

function createCircleTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,240,210,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const texture = new THREE.Texture(canvas);
  texture.needsUpdate = true;
  return texture;
}

const particleMat = new THREE.PointsMaterial({
  size: 0.12,
  map: createCircleTexture(),
  transparent: true,
  opacity: 0.55,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const particles = new THREE.Points(particleGeo, particleMat);
scene.add(particles);

// --- Watering Feature ---
function triggerWatering(): void {
  playWaterSound();

  new TWEEN.Tween(gardenRig.scale)
    .to({ x: 1.07, y: 0.94, z: 1.07 }, 180)
    .easing(TWEEN.Easing.Quadratic.Out)
    .chain(
      new TWEEN.Tween(gardenRig.scale)
        .to({ x: 0.96, y: 1.06, z: 0.96 }, 220)
        .easing(TWEEN.Easing.Quadratic.InOut)
        .chain(
          new TWEEN.Tween(gardenRig.scale)
            .to({ x: 1, y: 1, z: 1 }, 300)
            .easing(TWEEN.Easing.Back.Out)
        )
    )
    .start();

  for (let i = 0; i < 24; i++) {
    setTimeout(() => {
      const dropGeo = new THREE.SphereGeometry(0.045, 8, 8);
      dropGeo.scale(0.8, 1.4, 0.8);
      const dropMat = new THREE.MeshStandardMaterial({
        color: 0x8BE3FF,
        roughness: 0.1,
        metalness: 0.8,
        transparent: true,
        opacity: 0.85,
      });
      const drop = new THREE.Mesh(dropGeo, dropMat);
      const rad = 0.7 * Math.random();
      const ang = Math.random() * Math.PI * 2;
      drop.position.set(
        targetRigX + Math.cos(ang) * rad,
        3.8 + Math.random() * 0.4,
        Math.sin(ang) * rad
      );
      scene.add(drop);

      new TWEEN.Tween(drop.position)
        .to({ y: 0.2 + Math.random() * 0.3 }, 650)
        .easing(TWEEN.Easing.Quadratic.In)
        .onComplete(() => scene.remove(drop))
        .start();
    }, i * 30);
  }

  showToast('💧 Refreshed & hydrated!', '🌱');
}

// --- Atmosphere Theme ---
function applyAtmosphere(night: boolean, silent = false): void {
  bouquetConfig.isNight = night;
  const themeBtn = document.getElementById('theme-btn');
  const badgePill = document.getElementById('badge-pill');
  const actionDock = document.getElementById('action-dock');

  renderTitleCanvas();

  const targetBg = new THREE.Color(night ? NIGHT_BG : DAY_BG);
  const targetSunColor = new THREE.Color(night ? 0xB5C5FF : 0xfffaed);
  const targetAmbient = new THREE.Color(night ? 0x483D69 : 0xfff3e6);

  new TWEEN.Tween(scene.background).to(targetBg, 700).start();
  // @ts-ignore
  new TWEEN.Tween(scene.fog.color).to(targetBg, 700).start();
  new TWEEN.Tween(sunLight.color).to(targetSunColor, 700).start();
  new TWEEN.Tween(ambientLight.color).to(targetAmbient, 700).start();

  if (night) {
    sunLight.intensity = 0.85;
    ambientLight.intensity = 0.65;
    bouquetGlow.intensity = 2.6;
    bouquetGlow.color.setHex(0xFFD8A8);
    document.body.style.backgroundColor = '#1E1B2E';
    if (themeBtn) themeBtn.innerHTML = '🌙';

    actionDock?.classList.replace('glass-card', 'glass-card-night');
    badgePill?.classList.replace('glass-card', 'glass-card-night');
    badgePill?.classList.replace('text-amber-950', 'text-purple-200');
    if (!silent) showToast('Dreamy twilight mode', '✨');
  } else {
    sunLight.intensity = 1.35;
    ambientLight.intensity = 0.75;
    bouquetGlow.intensity = 0.8;
    bouquetGlow.color.setHex(0xffd1a4);
    document.body.style.backgroundColor = '#FAF5EE';
    if (themeBtn) themeBtn.innerHTML = '☀️';

    actionDock?.classList.replace('glass-card-night', 'glass-card');
    badgePill?.classList.replace('glass-card-night', 'glass-card');
    badgePill?.classList.replace('text-purple-200', 'text-amber-950');
    if (!silent) showToast('Warm afternoon sunshine', '☀️');
  }
}

// --- Clean Centered Snapshot Capture for Story Card ---
function captureCenteredBouquet(): HTMLCanvasElement {
  const prevX = gardenRig.position.x;
  const prevY = gardenRig.position.y;
  const prevCamZ = camera.position.z;

  targetRigX = 0;
  targetRigY = -0.95;
  currentRigY = -0.95;
  gardenRig.position.x = 0;
  gardenRig.position.y = -0.95;
  camera.position.z = 11.8;

  renderer.render(scene, camera);

  gardenRig.position.x = prevX;
  gardenRig.position.y = prevY;
  camera.position.z = prevCamZ;

  return renderer.domElement;
}

// --- Wire Studio & UI Callbacks ---
setupUI({
  getConfig: () => bouquetConfig,
  isSharedMode: () => isShared,
  onBloomCustom: (species, color) => spawnFlower(species, color),
  onUndoFlower: undoLastFlower,
  onClearFlowers: clearAllFlowers,
  onVaseChange: (vaseHex, rimHex) => {
    bouquetConfig.vaseColor = vaseHex;
    bouquetConfig.rimColor = rimHex;
    setVaseColors(vaseHex, rimHex);
  },
  onNoteChange: (recipient, note) => {
    bouquetConfig.recipient = recipient;
    bouquetConfig.note = note;
    renderTitleCanvas();
  },
  onWater: triggerWatering,
  onToggleTheme: () => applyAtmosphere(!bouquetConfig.isNight),
  onStudioToggle: handleStudioToggle,
  onRequestShareCard: () =>
    generateSpotifyStyleCard({
      captureSnapshot: captureCenteredBouquet,
      recipient: bouquetConfig.recipient,
      note: bouquetConfig.note,
      isNight: bouquetConfig.isNight,
    }),
});

// --- User Interaction & Raycasting (Rotate only; tapping the hanging tag opens Note) ---
let isDragging = false;
let pointerDownPos = { x: 0, y: 0 };
let prevMousePos = { x: 0, y: 0 };
let targetRotationY = 0.0;
let targetRotationX = 0.05;
let currentRotationY = 0.0;
let currentRotationX = 0.05;
const raycaster = new THREE.Raycaster();
const mouseCoord = new THREE.Vector2();

function onPointerDown(e: MouseEvent | TouchEvent): void {
  const target = e.target as HTMLElement;
  if (target && target.closest('.scrollable-panel, header, #dock-container')) return;

  isDragging = true;
  const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
  const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
  pointerDownPos = { x: clientX, y: clientY };
  prevMousePos = { x: clientX, y: clientY };
}

function onPointerMove(e: MouseEvent | TouchEvent): void {
  const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
  const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

  if (isDragging) {
    const deltaX = clientX - prevMousePos.x;
    const deltaY = clientY - prevMousePos.y;
    targetRotationY += deltaX * 0.007;
    targetRotationX += deltaY * 0.004;
    targetRotationX = Math.max(-0.25, Math.min(0.45, targetRotationX));
    prevMousePos = { x: clientX, y: clientY };
  }
}

function onPointerUp(): void {
  isDragging = false;
}

function onClickOrTap(e: MouseEvent | TouchEvent): void {
  const target = e.target as HTMLElement;
  if (target && target.closest('.scrollable-panel, header, #dock-container')) return;

  const clientX = 'changedTouches' in e ? e.changedTouches[0].clientX : e.clientX;
  const clientY = 'changedTouches' in e ? e.changedTouches[0].clientY : e.clientY;

  // Ignore tap if user dragged more than 8px to rotate
  const moveDist = Math.hypot(clientX - pointerDownPos.x, clientY - pointerDownPos.y);
  if (moveDist > 8) return;

  mouseCoord.x = (clientX / window.innerWidth) * 2 - 1;
  mouseCoord.y = -(clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(mouseCoord, camera);
  const intersects = raycaster.intersectObjects(tagGroup.children, true);

  if (intersects.length > 0) {
    document.getElementById('letter-btn')?.click();
  }
}

window.addEventListener('mousedown', onPointerDown);
window.addEventListener('mousemove', onPointerMove);
window.addEventListener('mouseup', onPointerUp);
window.addEventListener('click', onClickOrTap);

window.addEventListener('touchstart', onPointerDown, { passive: true });
window.addEventListener('touchmove', onPointerMove, { passive: true });
window.addEventListener('touchend', onClickOrTap, { passive: true });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderTitleCanvas();
});

// --- Render Loop ---
const clock = new THREE.Clock();

function animate(): void {
  requestAnimationFrame(animate);
  const elapsedTime = clock.getElapsedTime();
  TWEEN.update();

  currentRotationY += (targetRotationY - currentRotationY) * 0.08;
  currentRotationX += (targetRotationX - currentRotationX) * 0.08;

  gardenRig.rotation.y = currentRotationY;
  gardenRig.rotation.x = currentRotationX;
  gardenRig.position.x += (targetRigX - gardenRig.position.x) * 0.1;
  currentRigY += (targetRigY - currentRigY) * 0.1;
  gardenRig.position.y = currentRigY + Math.sin(elapsedTime * 1.5) * 0.04;

  for (let i = 0; i < flowerInstances.length; i++) {
    const fl = flowerInstances[i];
    fl.rotation.z = Math.sin(elapsedTime * 1.8 + i) * 0.035;
    fl.rotation.x = Math.cos(elapsedTime * 1.4 + i) * 0.035;
  }

  tagGroup.rotation.z = -0.06 + Math.sin(elapsedTime * 2.2) * 0.04;

  const pos = particleGeo.attributes.position.array as Float32Array;
  for (let i = 0; i < particleCount * 3; i += 3) {
    pos[i + 1] += particleVelocities[i / 3].y;
    pos[i] += particleVelocities[i / 3].x;
    pos[i + 2] += particleVelocities[i / 3].z;

    if (pos[i + 1] > 5) {
      pos[i + 1] = 0.5;
      pos[i] = (Math.random() - 0.5) * 6;
      pos[i + 2] = (Math.random() - 0.5) * 6;
    }
  }
  particleGeo.attributes.position.needsUpdate = true;

  renderer.render(scene, camera);
}

// --- Boot Scene (Either Shared URL Bouquet or Default 9 Flowers) ---
if (bouquetConfig.isNight) {
  applyAtmosphere(true, true);
}

if (isShared && bouquetConfig.flowers.length > 0) {
  bouquetConfig.flowers.forEach((spec, idx) => {
    setTimeout(() => {
      const fl = createFlowerFromSpec(spec, idx > 3);
      flowersGroup.add(fl);
      flowerInstances.push(fl);
    }, idx * 85);
  });
} else {
  for (let i = 0; i < 9; i++) {
    setTimeout(() => spawnFlower('mix', null, i > 2), i * 100);
  }
}

animate();