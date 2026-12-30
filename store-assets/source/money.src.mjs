import * as THREE from 'three'; import { Font } from 'three/examples/jsm/loaders/FontLoader.js'; import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'; import { rounded, studio } from './phone3d.mjs'; import outlines from './fonts/archivo-currency.json';
const rad = d => (d || 0) * Math.PI / 180;
const letters = (font, text, size, depth, bevel, material, inset = 0) => { const g = new TextGeometry(text, { font, size, depth, curveSegments: 24, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * .8, bevelOffset: -inset, bevelSegments: 16 }); g.computeBoundingBox(); const b = g.boundingBox; g.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -(b.min.z + b.max.z) / 2); return new THREE.Mesh(g, material); };
/** Lighter at the top, deeper at the bottom. */
const shade = (mesh, top, bottom) => { const p = mesh.geometry.attributes.position, b = new THREE.Box3().setFromBufferAttribute(p), a = new THREE.Color(top), z = new THREE.Color(bottom), c = []; for (let i = 0; i < p.count; i++) { const k = z.clone().lerp(a, (p.getY(i) - b.min.y) / (b.max.y - b.min.y)); c.push(k.r, k.g, k.b); } mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return mesh; };
/** A coin of radius `r` facing +z, with a raised edge and the currency sign on both sides. */
const coin = (font, symbol, r) => {
  const gold = new THREE.MeshPhysicalMaterial({ color: '#FFC21F', metalness: .35, roughness: .24, clearcoat: 1, clearcoatRoughness: .12 }), deep = new THREE.MeshPhysicalMaterial({ color: '#E38A00', metalness: .2, roughness: .3, clearcoat: .8, clearcoatRoughness: .2 });
  const t = r * .13, e = r * .035, q = r * .8, d = r * .04;
  const side = [[0, t - d], [q, t - d], [q + e, t], [r - e, t], [r - e * .3, t - e * .3], [r, t - e], [r, -t + e], [r - e * .3, -t + e * .3], [r - e, -t], [q + e, -t], [q, -t + d], [0, -t + d]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  const g = new THREE.Group(), body = new THREE.Mesh(new THREE.LatheGeometry(side, 128), gold); body.geometry = body.geometry.toNonIndexed(); body.geometry.computeVertexNormals(); body.rotation.x = Math.PI / 2; g.add(body);
  const face = letters(font, symbol, r * .95, r * .05, r * .025, deep); face.position.z = t - d + r * .02; g.add(face); const back = face.clone(); back.position.z *= -1; back.rotation.y = Math.PI; g.add(back); return g;
};
/** A rounded block facing +z, with its front at z = 0. */
const block = (w, h, r, depth, bevel, material) => { const g = new THREE.ExtrudeGeometry(rounded(w - 2 * bevel, h - 2 * bevel, Math.max(1, r - bevel)), { depth: depth - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 10, curveSegments: 24 }); g.translate(0, 0, -depth + bevel); return new THREE.Mesh(g, material); };
/** Words printed on a flat, clear label. */
const label = (text, w, h, size, color, align = 'center') => { const c = document.createElement('canvas'); c.width = w * 3; c.height = h * 3; const x = c.getContext('2d'); x.scale(3, 3); x.font = `800 ${size}px Archivo`; x.letterSpacing = `${-size * .03}px`; x.fillStyle = color; x.textAlign = align; x.textBaseline = 'alphabetic'; x.fillText(text, align === 'right' ? w : w / 2, h / 2 + size * .345); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false })); };
/** The calculator of the app icon, `w` wide, with a small and a big line on its screen. */
const calculator = (w, [small, big]) => {
  const g = new THREE.Group(), h = w * 1.36, u = w / 100, paint = (color, o) => new THREE.MeshPhysicalMaterial({ color, metalness: .02, roughness: .3, clearcoat: .9, clearcoatRoughness: .12, ...o });
  g.add(block(w, h, 15 * u, 17 * u, 3 * u, paint('#F4F8FF')));
  const add = (m, x, y, z) => { m.position.set(x * u, h / 2 - y * u, z * u); g.add(m); return m; };
  add(block(82 * u, 37 * u, 8 * u, 5 * u, 1.6 * u, paint('#0A4BE0', { roughness: .16 })), 0, 28, 1.6);
  add(label(small, 70 * u, 9 * u, 6.6 * u, '#BFD5FF', 'right'), 0, 19.5, 1.9); add(label(big, 74 * u, 20 * u, 17 * u, '#fff', 'right'), 0, 33, 1.9);
  const X = [-30, -10, 10, 30], Y = [60, 77, 94, 111]; const key = (t, x, y, color, ink, kh = 13.5) => { add(block(17 * u, kh * u, 5 * u, 7 * u, 2 * u, paint(color)), x, y, 5); add(label(t, 16 * u, 13 * u, 8.2 * u, ink), x, y, 5.3); };
  ['789÷', '456×', '123−'].forEach((row, j) => [...row].forEach((t, i) => key(t, X[i] * 1.07, Y[j], i === 3 ? '#8FB6FF' : '#DCE8FF', '#0B2E8A')));
  key('0', X[0] * 1.07, Y[3], '#DCE8FF', '#0B2E8A'); key('%', X[1] * 1.07, Y[3], '#DCE8FF', '#0B2E8A');
  add(block(38.4 * u, 13.5 * u, 5 * u, 7 * u, 2 * u, paint('#FFC21F')), 21.4, Y[3], 5); add(label('=', 20 * u, 13 * u, 11 * u, '#7A3E00'), 21.4, Y[3], 5.3);
  return g;
};
/** Draws 3D letters, coins and calculators on a clear background. One unit is one pixel; x and y are the middle of each item, from the top left. */
window.renderMoney = async ({ symbol, items, W, H, scale = 2 }) => {
  const font = new Font(outlines); await document.fonts.load('800 40px Archivo');
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(scale); renderer.setSize(W, H); renderer.setClearColor(0, 0); renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.environment = studio(renderer); scene.environmentIntensity = .42; scene.add(new THREE.AmbientLight('#fff', 1.1));
  const sun = new THREE.DirectionalLight('#fff', 2.1); sun.position.set(-W * .5, H * 1.1, W * 1.2); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 6; sun.shadow.bias = -.0006; sun.shadow.normalBias = 1.5; const c = sun.shadow.camera; c.left = -W; c.right = W; c.top = H; c.bottom = -H; c.near = 1; c.far = W * 6; scene.add(sun);
  const D = Math.max(W, H) * 1.9; const cam = new THREE.PerspectiveCamera(2 * Math.atan(H / 2 / D) * 180 / Math.PI, W / H, 10, D * 3); cam.position.z = D;
  for (const i of items) {
    const m = i.screen ? calculator(i.w, i.screen) : i.text ? shade(letters(font, i.text, i.size, i.size * .2, i.size * .075, new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: .05, roughness: .22, clearcoat: 1, clearcoatRoughness: .04 }), i.size * .03), '#1F74FF', '#0026A6') : coin(font, symbol, i.r);
    m.position.set(i.x - W / 2, H / 2 - i.y, i.z || 0); m.rotation.set(rad(i.rx), rad(i.ry), rad(i.rz), 'ZXY'); m.traverse(o => { o.castShadow = o.receiveShadow = true; }); scene.add(m);
  }
  renderer.render(scene, cam); const u = renderer.domElement.toDataURL('image/png'); renderer.dispose(); return u;
};
