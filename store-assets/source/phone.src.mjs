import * as THREE from 'three'; import { iphone, studio, screenTexture } from './phone3d.mjs';
/** Draws phones over a slide. One unit is one pixel; x and y are the middle of the phone, from the top left. */
window.renderPhones = async (phones, W = 1080, H = 1920, scale = 2) => {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(scale); renderer.setSize(W, H); renderer.setClearColor(0, 0); renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(); scene.environment = studio(renderer); scene.environmentIntensity = .62;
  const D = 3600; const cam = new THREE.PerspectiveCamera(2 * Math.atan(H / 2 / D) * 180 / Math.PI, W / H, 100, 9000); cam.position.z = D;
  for (const p of phones) { const m = iphone(await screenTexture(p.src), p.w, p); m.position.set(p.x - W / 2, H / 2 - p.y, p.z || 0); m.rotation.set((p.rx || 0) * Math.PI / 180, (p.ry || 0) * Math.PI / 180, (p.rz || 0) * Math.PI / 180, 'ZXY'); scene.add(m); }
  renderer.render(scene, cam); const u = renderer.domElement.toDataURL('image/png'); renderer.dispose(); return u;
};
