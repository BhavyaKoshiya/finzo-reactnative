// Draws the 3D phones, letters and coins of both sets into img/<set>/. Name some to draw only those: node renders.mjs p1 zero
import { mkdirSync } from 'node:fs'; import { open, phones, money } from './shoot.mjs'; import { sets } from './text.mjs';
const only = process.argv.slice(2), b = await open();
await Promise.all(Object.entries(sets).map(async ([set, { symbol }]) => {
  mkdirSync(`img/${set}`, { recursive: true });
  const phone = (n, ...list) => [n, () => phones(b, `img/${set}/${n}.png`, list.map(x => ({ ...x, src: `${set}/${x.src}` })))];
  const metal = (n, W, H, items) => [n, () => money(b, `img/${set}/${n}.png`, { symbol, W, H, items })];
  const jobs = [
    phone('p1', { src: 'simulator', w: 730, x: 565, y: 1290, ry: -18, rx: 5, rz: 4 }),
    phone('p2', { src: 'planner', w: 730, x: 525, y: 1270, ry: 18, rx: 4, rz: -4 }),
    phone('p3', { src: 'loans', w: 720, x: 490, y: 560, ry: -14, rx: -3, rz: 3 }),
    phone('p4', { src: 'simulator', w: 590, x: 330, y: 1190, z: -260, ry: 16, rx: 3, rz: -9 }, { src: 'simulator-emi', w: 620, x: 700, y: 1290, z: 60, ry: -14, rx: 3, rz: 5 }),
    phone('p5', { src: 'reminder', w: 740, x: 545, y: 1290, ry: 17, rx: 4, rz: -4 }),
    phone('p6', { src: 'details', w: 740, x: 540, y: 1290, ry: -20, rx: 5, rz: 5 }),
    phone('p7', { src: 'calculators', w: 700, x: 540, y: 452, ry: 16, rx: -3, rz: -3 }),
    phone('p8', { src: 'privacy', w: 940, x: 545, y: 1666, ry: -10, rx: 3, rz: 1.5 }),
    metal('coin1', 500, 500, [{ r: 190, x: 250, y: 250, ry: -34, rx: 12, rz: -14 }]),
    metal('coin2', 500, 500, [{ r: 190, x: 250, y: 250, ry: 38, rx: -14, rz: 16 }]),
    metal('coin3', 500, 500, [{ r: 190, x: 250, y: 250, ry: 24, rx: -30, rz: 14 }]),
    metal('zero', 1100, 1000, [{ text: `${symbol}0`, size: 540, x: 555, y: 430, ry: -18, rx: 6, rz: 3 }, { r: 112, x: 235, y: 850, z: 100, ry: 24, rx: -14, rz: -12 }, { r: 82, x: 985, y: 120, z: 40, ry: -30, rx: -10, rz: 16 }, { r: 94, x: 965, y: 735, z: 120, ry: -24, rx: -22, rz: 10 }, { r: 58, x: 125, y: 130, z: 20, ry: 30, rx: -16, rz: 12 }]),
  ];
  for (const [n, f] of jobs) if (!only.length || only.includes(n)) await f();
}));
await b.close();
