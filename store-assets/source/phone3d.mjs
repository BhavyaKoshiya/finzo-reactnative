import * as THREE from 'three';
/** A rounded rectangle with the softer corners of a real iPhone. */
export const rounded = (w, h, r, n = 2.35) => {
  const s = new THREE.Shape(), steps = 28; const corners = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]];
  let first = true;
  for (const [cx, cy, q] of corners) for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI / 2, c = Math.pow(Math.max(0, Math.cos(a)), 2 / n) * r, d = Math.pow(Math.max(0, Math.sin(a)), 2 / n) * r;
    const [x, y] = q === 0 ? [c, d] : q === 1 ? [-d, c] : q === 2 ? [-c, -d] : [d, -c];
    first ? s.moveTo(cx + x, cy + y) : s.lineTo(cx + x, cy + y); first = false;
  }
  s.closePath(); return s;
};
const face = (shape, w, h) => { const g = new THREE.ShapeGeometry(shape); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return g; };
/** Clean status bar in place of the emulator's own. */
export const screenTexture = async src => {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); c.width = 1280; c.height = 2856; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const [r, g, b] = x.getImageData(640, 12, 1, 1).data; x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(0, 0, 1280, 165);
  const ink = r + g + b < 420 ? '#fff' : '#0B1220'; // White on a dimmed screen
  const y = 106; x.fillStyle = ink; x.font = '600 56px -apple-system, "SF Pro Text", Inter, sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText('9:41', 205, y + 2);
  [16, 24, 33, 42].forEach((h, i) => { x.beginPath(); x.roundRect(976 + i * 17, y + 20 - h, 11, h, 3); x.fill(); });
  x.lineCap = 'butt'; x.strokeStyle = ink; x.lineWidth = 9; for (const q of [36, 22]) { x.beginPath(); x.arc(1086, y + 20, q, -Math.PI * .75, -Math.PI * .25); x.stroke(); } x.beginPath(); x.moveTo(1086, y + 21); x.arc(1086, y + 21, 12, -Math.PI * .75, -Math.PI * .25); x.fill();
  x.globalAlpha = .4; x.lineWidth = 4; x.beginPath(); x.roundRect(1132, y - 20, 76, 38, 12); x.stroke(); x.beginPath(); x.roundRect(1212, y - 7, 5, 13, 3); x.fill(); x.globalAlpha = 1; x.beginPath(); x.roundRect(1138, y - 14, 64, 26, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
};
export const RATIO = 2856 / 1280;
/** An iPhone whose screen is `w` wide, facing +z, with the glass at z = 0. */
export const iphone = (texture, w, { gain = 1, metal = '#D9D3C9' } = {}) => {
  const h = w * RATIO, g = new THREE.Group(), bezel = w * .028, rim = w * .013, r = w * .15, depth = w * .105, bev = w * .016;
  const W = w + 2 * (bezel + rim), H = h + 2 * (bezel + rim);
  const steel = new THREE.MeshPhysicalMaterial({ color: metal, metalness: 1, roughness: .3 });
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(rounded(W - 2 * bev, H - 2 * bev, r + bezel + rim - bev), { depth: depth - 2 * bev, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 8 }), steel);
  body.position.z = -depth + bev; g.add(body);
  const glass = new THREE.Mesh(face(rounded(w + 2 * bezel, h + 2 * bezel, r + bezel), 1, 1), new THREE.MeshPhysicalMaterial({ color: '#030304', roughness: .12, metalness: 0, envMapIntensity: .35 })); glass.position.z = w * .001; g.add(glass);
  const screen = new THREE.Mesh(face(rounded(w, h, r), w, h), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })); screen.material.color.setScalar(gain); screen.position.z = w * .003; g.add(screen);
  const black = new THREE.MeshBasicMaterial({ color: '#000' });
  const island = new THREE.Mesh(new THREE.ShapeGeometry(rounded(w * .3, w * .088, w * .044, 2)), black); island.position.set(0, h / 2 - w * .083, w * .0045); g.add(island);
  for (const [q, c] of [[.021, '#0B0E16'], [.012, '#16213F'], [.004, '#5D77B8']]) { const lens = new THREE.Mesh(new THREE.CircleGeometry(w * q, 40), new THREE.MeshBasicMaterial({ color: c })); lens.position.set(w * .104, h / 2 - w * .083, w * (.0052 + (.021 - q) * .02)); g.add(lens); }
  const button = (side, from, to) => { const len = (to - from) * H; const m = new THREE.Mesh(new THREE.ExtrudeGeometry(rounded(depth * .38, len, depth * .19, 2), { depth: w * .012, bevelEnabled: true, bevelSize: w * .003, bevelThickness: w * .003, bevelSegments: 4 }), steel); m.rotation.y = side * Math.PI / 2; m.position.set(side * (W / 2 - w * .004), H / 2 - ((from + to) / 2) * H, -depth / 2 + bev * .2); g.add(m); };
  button(-1, .175, .212); button(-1, .25, .325); button(-1, .345, .42); button(1, .275, .39);
  g.userData = { h, W, H, depth, screen }; return g;
};
/** Bright strips around the phone, so the metal edge has something to mirror. */
export const studio = renderer => {
  const s = new THREE.Scene(); s.background = new THREE.Color('#8a8f98');
  const lamp = (x, y, z, w, h, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 1.03), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  lamp(-6, 1, 3, 3, 9, 7); lamp(6, 2, 2, 2.4, 9, 6); lamp(0, 7, 2, 9, 3, 6); lamp(0, -7, 1, 9, 2, 2.4); lamp(3, 0, 8, 1.5, 6, 2);
  const p = new THREE.PMREMGenerator(renderer); return p.fromScene(s, .03).texture;
};
