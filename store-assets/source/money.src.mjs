import * as THREE from 'three'; import { Font } from 'three/examples/jsm/loaders/FontLoader.js'; import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'; import { studio } from './phone3d.mjs'; import outlines from './fonts/archivo-currency.json';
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
/** Draws 3D letters and coins on a clear background. One unit is one pixel; x and y are the middle of each item, from the top left. */
window.renderMoney = async ({ symbol, items, W, H, scale = 2 }) => {
  const font = new Font(outlines);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(scale); renderer.setSize(W, H); renderer.setClearColor(0, 0); renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.environment = studio(renderer); scene.environmentIntensity = .42; scene.add(new THREE.AmbientLight('#fff', 1.1));
  const sun = new THREE.DirectionalLight('#fff', 2.1); sun.position.set(-W * .5, H * 1.1, W * 1.2); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 6; sun.shadow.bias = -.0006; sun.shadow.normalBias = 1.5; const c = sun.shadow.camera; c.left = -W; c.right = W; c.top = H; c.bottom = -H; c.near = 1; c.far = W * 6; scene.add(sun);
  const D = Math.max(W, H) * 1.9; const cam = new THREE.PerspectiveCamera(2 * Math.atan(H / 2 / D) * 180 / Math.PI, W / H, 10, D * 3); cam.position.z = D;
  for (const i of items) {
    const m = i.text ? shade(letters(font, i.text, i.size, i.size * .2, i.size * .075, new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: .05, roughness: .22, clearcoat: 1, clearcoatRoughness: .04 }), i.size * .03), '#1F74FF', '#0026A6') : coin(font, symbol, i.r);
    m.position.set(i.x - W / 2, H / 2 - i.y, i.z || 0); m.rotation.set(rad(i.rx), rad(i.ry), rad(i.rz), 'ZXY'); m.traverse(o => { o.castShadow = o.receiveShadow = true; }); scene.add(m);
  }
  renderer.render(scene, cam); const u = renderer.domElement.toDataURL('image/png'); renderer.dispose(); return u;
};
