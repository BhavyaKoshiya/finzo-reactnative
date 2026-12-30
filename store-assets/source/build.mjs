// Cuts each board into its eight store pictures.
import './board.mjs'; import { mkdirSync } from 'node:fs'; import { open, show } from './shoot.mjs'; import { sets, names } from './text.mjs';
const b = await open();
await Promise.all(Object.keys(sets).map(async set => { mkdirSync(`final/${set}`, { recursive: true }); const p = await show(b, `board-${set}.html`, { width: names.length * 1080, height: 1920 }); for (const [i, n] of names.entries()) await p.screenshot({ path: `final/${set}/${n}.png`, clip: { x: i * 1080, y: 0, width: 1080, height: 1920 } }); await p.close(); }));
await b.close();
