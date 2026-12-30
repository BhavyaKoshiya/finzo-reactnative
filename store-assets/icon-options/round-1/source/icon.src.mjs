import * as THREE from 'three'; import { studio } from './phone3d.mjs';
const rad = d => d * Math.PI / 180, V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: .28, clearcoat: .8, clearcoatRoughness: .1, side: THREE.DoubleSide, ...o });
const white = () => phys('#FFFFFF'), gold = () => phys('#FFB200', { metalness: .05 }), cyan = () => phys('#22C8FF'), pale = () => phys('#A9CCFF'), sky = () => phys('#5FA3FF');
/** Polygon with rounded corners. */
const rounded = (pts, r) => { const s = new THREE.Shape(), n = pts.length; pts.forEach((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], u = a.clone().sub(p), v = b.clone().sub(p), k = Math.min(r, u.length() * .4, v.length() * .4), s1 = p.clone().add(u.setLength(k)), e = p.clone().add(v.setLength(k)); i ? s.lineTo(s1.x, s1.y) : s.moveTo(s1.x, s1.y); s.quadraticCurveTo(p.x, p.y, e.x, e.y); }); s.closePath(); return s; };
const solid = (shape, depth, bevel, mat) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 12, curveSegments: 64 }); g.translate(0, 0, -depth / 2); return new THREE.Mesh(g, mat); };
/** A flat sheet through 3D points that lie in one plane. */
const sheet = (pts, mat, t = 7, r = 9) => { const o = pts[0], x = pts[1].clone().sub(o).normalize(), z = x.clone().cross(pts[2].clone().sub(o)).normalize(), y = z.clone().cross(x); const m = solid(rounded(pts.map(p => { const d = p.clone().sub(o); return new THREE.Vector2(d.dot(x), d.dot(y)); }), r), t, 3.2, mat); m.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(o)); return m; };
/** Paper plane, nose at the origin, flying along +x, wings in y, top along +z. */
const plane = (L = 460) => { const g = new THREE.Group(), w = L * .46, f = L * .055, k = L * .23, N = V(0, 0, 0), tail = -L; const at = (a, b, t) => a.clone().lerp(b, t);
  for (const s of [1, -1]) { const W = V(tail * .97, s * w, L * .07), F = V(tail * .86, s * f, 0), K = V(tail * .8, 0, -k);
    const w0 = at(N, W, .8), f0 = at(N, F, .8), w1 = at(N, W, .815), f1 = at(N, F, .815);
    g.add(sheet([N, w0, f0], s > 0 ? phys('#DCE8FF') : white()), sheet([w1, W, F, f1], s > 0 ? phys('#FF9F0A') : gold(), 7, 12), sheet([N, F, K], s > 0 ? sky() : pale())); }
  return g; };
/** Tapered ribbon along a curve. */
const trail = (pts, r, mat) => { const c = new THREE.CatmullRomCurve3(pts), n = 160, m = 24, g = new THREE.TubeGeometry(c, n, 1, m), p = g.attributes.position; for (let i = 0; i <= n; i++) { const t = i / n, q = c.getPointAt(t), k = r * Math.pow(t, .8) * Math.min(1, Math.sqrt((1 - t) * 14 + .001)); for (let j = 0; j <= m; j++) { const a = i * (m + 1) + j, v = V(p.getX(a), p.getY(a), p.getZ(a)).sub(q).multiplyScalar(k).add(q); p.setXYZ(a, v.x, v.y, v.z); } } g.computeVertexNormals(); return new THREE.Mesh(g, mat); };
const oval = (a, b, t, mat, d = 90) => { const R = a - t / 2, g = new THREE.TorusGeometry(R, t / 2, 64, 200); g.scale(1, (b - t / 2) / R, d / t); return new THREE.Mesh(g, mat); };
const bar = (w, h, mat, d = 80, r = 34) => solid(rounded([V2(-w / 2, 0), V2(w / 2, 0), V2(w / 2, h), V2(-w / 2, h)], r), d, 18, mat), V2 = (x, y) => new THREE.Vector2(x, y);
const stroke = (pts, r, mat) => { const g = new THREE.Group(); pts.forEach((p, i) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), mat); b.position.copy(p); g.add(b); if (i) { const a = pts[i - 1], d = p.clone().sub(a), c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 48), mat); c.position.copy(a).add(p).multiplyScalar(.5); c.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(c); } }); return g; };
const put = (o, x, y, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rad(rx), rad(ry), rad(rz), 'ZXY'); return o; };
/** Turns the plane so its top faces the viewer, nose towards `deg`. */
const fly = (L, x, y, z, deg, tilt = -34, dip = 10) => { const o = new THREE.Group(), i = plane(L); i.rotation.set(rad(tilt), rad(dip), 0, 'ZYX'); o.add(i); return put(o, x, y, z, 0, 0, deg); };
const spark = (x, y, a, l) => stroke([V(x, y, 0), V(x + Math.cos(rad(a)) * l, y + Math.sin(rad(a)) * l, 0)], 13, gold());
const scaled = (k, x, y, list) => { const g = new THREE.Group(); list.forEach(o => g.add(o)); g.scale.setScalar(k); g.position.set(x, y, 0); return [g]; };
const designs = {
  // The current icon without the currency sign and the word
  'a-plane-zero': () => scaled(.93, 14, -34, [put(oval(172, 204, 88, white(), 100), 70, -140, 0, 6, -14, 0), fly(540, 122, 92, 90, -34, -40, 8), trail([V(140, 440, -90), V(-120, 470, -90), V(-370, 420, -80), V(-440, 290, -70), V(-360, 200, -60)], 24, cyan()), spark(222, 118, 60, 54), spark(270, 66, 32, 60), spark(286, 2, 4, 52), put(oval(300, 80, 30, gold(), 26), 70, -350, -60, -8)]),
  'b-plane': () => [fly(800, 380, 300, 60, 38, -38, 6), trail([V(-450, -130, -120), V(-430, -320, -110), V(-260, -405, -100), V(-90, -330, -90), V(-10, -150, -80)], 30, cyan())],
  'c-paid-off': () => [put(oval(300, 350, 112, white(), 100), -14, 0, 0, 6, -14, 0), put(stroke([V(-128, 0), V(-22, -108), V(232, 196)], 48, gold()), 16, 0, 80, 6, -14, 0)],
  'd-going-down': () => [...[[-272, 600], [-92, 420], [88, 240]].map(([x, h]) => put(bar(146, h, white(), 90, 46), x, -300, 0, 6, -16, 0)), put(oval(100, 100, 58, gold(), 80), 292, -204, 20, 6, -16, 0)],
  'e-through-zero': () => [put(oval(305, 360, 100, white(), 100), -20, -20, -120, 4, 24, 0), fly(860, 410, 300, 230, 38, -34, -34)],
};
window.names = () => Object.keys(designs);
window.renderIcon = async ({ name, S = 1024, scale = 2 }) => {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(scale); r.setSize(S, S); r.setClearColor(0, 0); r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.environment = studio(r); scene.environmentIntensity = .34; scene.add(new THREE.HemisphereLight('#ffffff', '#5B8FF0', 1.05));
  const sun = new THREE.DirectionalLight('#fff', 1.45); sun.position.set(-500, 1000, 1100); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 7; sun.shadow.bias = -.0005; sun.shadow.normalBias = 1.5; Object.assign(sun.shadow.camera, { left: -800, right: 800, top: 800, bottom: -800, near: 1, far: 4000 }); scene.add(sun);
  const D = 2600, cam = new THREE.PerspectiveCamera(2 * Math.atan(512 / D) * 180 / Math.PI, 1, 10, 8000); cam.position.z = D;
  const all = new THREE.Group(); designs[name]().forEach(o => all.add(o)); all.traverse(o => { o.castShadow = o.receiveShadow = true; }); scene.add(all);
  r.render(scene, cam); const u = r.domElement.toDataURL('image/png'); r.dispose(); return u;
};
