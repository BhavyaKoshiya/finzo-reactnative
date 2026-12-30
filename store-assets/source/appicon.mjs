// Draws the app icon layers and the two Google Play icons into out/. Run by icon.sh.
import { open } from './shoot.mjs'; import { readFileSync } from 'node:fs';
const font = readFileSync('fonts/Archivo.ttf').toString('base64');
const defs = `<defs>
<linearGradient id="bg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1024"><stop stop-color="#2F74FF"/><stop offset="1" stop-color="#0A36D8"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#6FA8FF" stop-opacity=".75"/><stop offset="1" stop-color="#6FA8FF" stop-opacity="0"/></radialGradient>
<linearGradient id="foot" gradientUnits="userSpaceOnUse" x1="330" y1="0" x2="790" y2="0"><stop stop-color="#8FB6FF"/><stop offset=".45" stop-color="#E4EEFF"/><stop offset="1" stop-color="#fff"/></linearGradient>
<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FFD65A"/><stop offset="1" stop-color="#FF9F1C"/></linearGradient>
<linearGradient id="blue" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#3A7DFF"/><stop offset="1" stop-color="#0E3FE0"/></linearGradient>
<linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#DCE8FF"/></linearGradient>
<filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="22" stdDeviation="26" flood-color="#04156B" flood-opacity=".38"/></filter>
<filter id="t" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#04156B" flood-opacity=".3"/></filter></defs>`;
const back = '<rect x="-256" y="-256" width="1536" height="1536" fill="url(#bg)"/><circle cx="300" cy="160" r="760" fill="url(#glow)"/>';
/** The L mark, 496 x 548, centred on the canvas. */
const mark = '<g filter="url(#s)" transform="translate(-42 0)"><path d="M392 700H716" stroke="url(#foot)" stroke-width="172" stroke-linecap="round"/><path d="M392 324V700" stroke="#fff" stroke-width="172" stroke-linecap="round"/><circle cx="694" cy="396" r="104" fill="url(#gold)"/></g>';
const money = (c, x, y, size, fill) => `<text x="${x}" y="${y + size * .345}" text-anchor="middle" font-family="A" font-weight="800" font-size="${size}" fill="${fill}">${c}</text>`;
/** A calculator with the L on its screen and the mark's gold dot as a coin. */
const calc = c => { const k = (x, y, f, h = 104) => `<rect x="${x}" y="${y}" width="124" height="${h}" rx="40" fill="${f}"/>`; const X = [226, 378, 530], Y = [470, 602, 734];
  return `<g filter="url(#s)"><rect x="166" y="126" width="548" height="772" rx="124" fill="url(#body)"/></g><rect x="226" y="190" width="428" height="224" rx="66" fill="url(#blue)"/><g transform="translate(330 302)" stroke="#fff" stroke-linecap="round" fill="none"><path d="M-34-52V44" stroke-width="42"/><path d="M-34 44H38" stroke-width="42"/></g>` +
    X.map((x, i) => Y.map((y, j) => i === 2 && j === 2 ? '' : i === 2 && j === 1 ? k(x, y, 'url(#gold)', 236) : k(x, y, '#A9C5FF')).join('')).join('') + `<path transform="translate(592 720)" d="M-28-18H28M-28 18H28" stroke="#fff" stroke-width="20" stroke-linecap="round"/>` +
    `<g filter="url(#s)"><circle cx="704" cy="330" r="190" fill="url(#gold)"/></g><circle cx="704" cy="330" r="154" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="12"/>${money(c, 704, 330, 230, '#7A3B00')}`; };
const left = body => `<g transform="translate(-20 0)">${body}</g>`;
// The adaptive layers are 108 dp wide, of which a launcher shows the middle 72
const wide = '-256 -256 1536 1536';
const pages = { background: [back, wide], foreground: [mark, wide], mark: [mark], icon: [back + mark], 'play-main': [back + left(calc('$'))], 'play-india': [back + left(calc('₹'))] };
const b = await open(), p = await b.newPage(); await p.setViewport({ width: 1024, height: 1024 });
for (const [n, [body, view = '0 0 1024 1024']] of Object.entries(pages)) { await p.setContent(`<style>@font-face{font-family:A;src:url(data:font/ttf;base64,${font});font-weight:100 900}body{margin:0}svg{display:block}</style><svg width="1024" height="1024" viewBox="${view}">${defs}${body}</svg>`); await p.evaluate(async () => { await document.fonts.load('800 20px A', '$₹'); await document.fonts.ready; }); await p.screenshot({ path: `out/${n}.png`, omitBackground: true }); }
await b.close();
