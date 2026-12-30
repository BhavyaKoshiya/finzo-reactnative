// Draws the Google Ads images of both sets: four ideas, each wide, square and tall. Name some to draw only those: node ads.mjs emi
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { open, phones, money, show } from './shoot.mjs';
const glyphs = JSON.parse(readFileSync('fonts/MaterialDesignIcons.json', 'utf8'));
const icon = (n, s, c) => { if (!glyphs[n]) throw new Error(`No icon ${n}`); return `<i style="font-size:${s}px;color:${c}">&#${glyphs[n]};</i>`; };
const at = (x, y, r = 0) => `left:${x}px;top:${y}px;transform:rotate(${r}deg);`;
const pill = (n, text, x, y, r) => `<div class="pill" style="${at(x, y, r)}">${icon(n, 40, '#0047D6')}${text}</div>`;
const card = (n, big, small, x, y, r, cls = '') => `<div class="card ${cls}" style="${at(x, y, r)}"><em>${icon(n, 62, '#fff')}</em><p><b>${big}</b><span>${small}</span></p></div>`;
const SIZES = { wide: [1200, 628], square: [1200, 1200], tall: [1200, 1500] };
// Everything that differs between the two sets. The numbers come from the app's own screens in cap/<set>/.
const texts = {
  india: { symbol: '₹', screen: ['Monthly EMI', '₹30,374'], sooner: ['13 months sooner', 'Same EMI, less interest'], saved: ['₹2.88 lakh', 'Interest saved'], extra: 'Part payment', date: 'Debt-free date',
    emi: { title: ['Home or car loan?', 'Know Your EMI', 66, 124], note: 'Example: ₹35 lakh loan at 8.5% for 20 years. Not a lender.' },
    save: { title: ['Prepay ₹1 lakh,', 'Save ₹2.88 Lakh', 58, 112], note: 'Example: ₹32.3 lakh loan at 8.5%, EMI ₹30,374. Not a lender.' },
    zero: { title: ['Plan your loan', 'Down to ₹0', 84, 146], note: 'Example: ₹1 lakh prepaid on ₹32.3 lakh at 8.5%. Not a lender.' },
    tools: { title: ['EMI, SIP, FD, GST', 'All in One App', 74, 118], note: 'Calculators and planning only. Not a lender.' }, list: [['home', 'EMI'], ['chart-line', 'SIP'], ['piggy-bank', 'FD'], ['receipt-text', 'GST'], ['percent', 'Interest']],
    at: { wide: [[56, 326, -4], [226, 334, 3], [392, 322, -3], [56, 426, 3], [240, 432, -3]], square: [[120, 440, -6], [900, 480, 5], [130, 700, 4], [910, 760, -5], [830, 1010, 4]], tall: [[60, 520, -6], [960, 560, 5], [60, 830, 4], [970, 900, -5], [900, 1240, 4]] } },
  main: { symbol: '$', screen: ['Monthly payment', '$1,688'], sooner: ['28 months sooner', 'Same monthly payment'], saved: ['$36,984', 'Interest saved'], extra: 'Extra payment', date: 'Payoff date',
    emi: { title: ['Home or car loan?', 'Know the Cost', 66, 126], note: 'Example: $267,000 loan at 6.5% for 30 years. Not a lender.' },
    save: { title: ['Pay $10,000 extra,', 'Save $36,984', 70, 116], note: 'Example: $250,000 loan at 6.5%, $1,688 a month. Not a lender.' },
    zero: { title: ['Plan your loan', 'Down to $0', 84, 146], note: 'Example: $10,000 extra on $250,000 at 6.5%. Not a lender.' },
    tools: { title: ['Every loan calculator', 'In One App', 88, 146], note: 'Calculators and planning only. Not a lender.' }, list: [['home', 'Home'], ['car', 'Car'], ['account', 'Personal'], ['school', 'Student'], ['briefcase', 'Business']],
    at: { wide: [[56, 326, -4], [240, 334, 3], [56, 426, 3], [400, 322, -3], [300, 432, -3]], square: [[70, 440, -6], [910, 480, 5], [24, 700, 4], [900, 760, -5], [860, 1010, 4]], tall: [[40, 520, -6], [960, 560, 5], [10, 830, 4], [936, 900, -5], [890, 1240, 4]] } },
};
const draw = (set, t) => {
const pills = size => t.list.map((x, i) => pill(...x, ...t.at[size][i])).join('');
const pic = (n, x, y, w, cls = 'pop') => `<img class="${cls}" src="img/ads-${set}/${n}.png" style="left:${x}px;top:${y}px;width:${w}px">`;
const star = (x, y, s) => `<div style="left:${x}px;top:${y}px;line-height:1">${icon('star-four-points', s, '#0B1220')}</div>`;
const ball = (x, y, s) => `<div class="ball" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px"></div>`;
// Each idea: its two-line title with the size of the big line in the wide picture and in the other two, then what goes around it.
const ideas = {
  emi: { ...t.emi,
    wide: () => `${pic('calc', 590, -22, 670)}${pic('coin1', 612, 400, 150, 'coin')}${pic('coin2', 1068, 26, 130, 'coin')}${pill('home', 'Home', 56, 322, -3)}${pill('car', 'Car', 262, 330, 3)}${pill('account', 'Personal', 420, 318, -2)}${star(620, 70, 36)}${ball(1140, 480, 36)}`,
    square: () => `${pic('calc', 210, 292, 850)}${pic('coin1', 60, 830, 230, 'coin')}${pic('coin2', 930, 330, 200, 'coin')}${pill('home', 'Home loan', 40, 420, -5)}${pill('car', 'Car loan', 900, 640, 5)}${pill('account', 'Personal loan', 30, 676, 4)}${star(1060, 900, 52)}${star(160, 330, 40)}${ball(1000, 1030, 54)}`,
    tall: () => `${pic('calc', 90, 336, 1080)}${pic('coin1', 30, 1080, 270, 'coin')}${pic('coin2', 930, 380, 230, 'coin')}${pill('home', 'Home loan', 40, 500, -5)}${pill('car', 'Car loan', 905, 830, 5)}${pill('account', 'Personal loan', 24, 830, 4)}${star(1070, 1180, 60)}${star(150, 390, 46)}${ball(960, 1330, 62)}` },
  save: { ...t.save,
    wide: () => `${pic('coin3', 600, 60, 150, 'coin')}${pic('sim', 560, -30, 700, 'phone')}${pic('coin1', 1050, 420, 160, 'coin')}${card('calendar-check', ...t.sooner, 56, 330, -3)}${star(1130, 60, 36)}${ball(600, 300, 32)}`,
    square: () => `${pic('coin2', 90, 420, 230, 'coin')}${pic('sim', 195, 218, 810, 'phone')}${pic('coin1', 900, 380, 230, 'coin')}${card('calendar-check', ...t.sooner, 215, 938, -3, 'big')}${star(120, 740, 50)}${star(1040, 700, 42)}${ball(1040, 960, 60)}`,
    tall: () => `${pic('coin2', 60, 520, 250, 'coin')}${pic('sim', 80, 236, 1040, 'phone')}${pic('coin1', 930, 400, 240, 'coin')}${card('calendar-check', ...t.sooner, 215, 1232, -3, 'big')}${star(70, 900, 56)}${star(1090, 840, 46)}${ball(1060, 1290, 66)}` },
  zero: { ...t.zero,
    wide: () => `${pic('zero', 596, 4, 600)}${card('trending-down', ...t.saved, 800, 460, -4, 'green small')}${pill('cash-plus', t.extra, 56, 330, -2)}${pill('calendar-check', t.date, 56, 424, 2)}${star(580, 70, 36)}${ball(520, 540, 34)}`,
    square: () => `${pic('zero', 130, 320, 950)}${card('trending-down', ...t.saved, 470, 915, -4, 'green big')}${pill('cash-plus', t.extra, 60, 410, -5)}${star(1080, 700, 50)}${star(80, 700, 40)}${ball(70, 860, 52)}`,
    tall: () => `${pic('zero', 40, 390, 1130)}${card('trending-down', ...t.saved, 480, 1170, -4, 'green big')}${pill('cash-plus', t.extra, 60, 480, -5)}${star(1090, 880, 56)}${star(70, 900, 44)}${ball(90, 1090, 58)}` },
  tools: { ...t.tools,
    wide: () => `${pic('list', 560, -40, 700, 'phone')}${pills('wide')}${pic('coin1', 1050, 430, 150, 'coin')}${star(1140, 260, 36)}${ball(596, 76, 32)}`,
    square: () => `${pic('coin2', 80, 860, 220, 'coin')}${pic('list', 60, 280, 1080, 'phone')}${pills('square')}${star(1060, 640, 48)}${star(90, 600, 40)}${ball(1080, 920, 56)}`,
    tall: () => `${pic('coin2', 40, 1080, 250, 'coin')}${pic('list', -30, 300, 1260, 'phone')}${pills('tall')}${star(1080, 740, 54)}${star(80, 720, 44)}${ball(1080, 1110, 62)}` },
};
return ideas;
};
const RIBBON = { wide: 'M-20 520C160 610 330 590 560 480S980 260 1230 300V520C1010 460 850 520 640 600S200 720 -20 640Z', square: 'M-20 900C200 980 420 900 640 760S1040 540 1230 600V900C1020 830 860 920 660 1040S180 1220 -20 1160Z', tall: 'M-20 1130C200 1220 420 1130 640 960S1040 700 1230 770V1100C1020 1030 860 1130 660 1270S180 1470 -20 1400Z' };
const page = (idea, size) => {
  const [W, H] = SIZES[size], { title: [small, big, wide, other] } = idea, w = size === 'wide', px = w ? wide : other, r = RIBBON[size];
  return `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Archivo;src:url(fonts/Archivo.ttf);font-weight:100 900;font-stretch:62% 125%}@font-face{font-family:icons;src:url(fonts/MaterialDesignIcons.ttf)}
*{box-sizing:border-box;margin:0}body{width:${W}px;height:${H}px;position:relative;overflow:hidden;font-family:Archivo;color:#0B1220;background:linear-gradient(#fff,#EAF0FB)}body>*{position:absolute}svg{left:0;top:0}i{font:normal 1em/1 icons}
h1{${w ? 'left:56px;top:104px' : 'left:0;top:64px;width:100%;text-align:center'};font-weight:560;font-size:${w ? 50 : size === 'tall' ? 86 : 78}px;letter-spacing:-.035em;line-height:1}h1 b{display:block;margin-top:6px;font-weight:860;font-stretch:125%;font-size:${px}px;letter-spacing:-.05em;line-height:1.04;white-space:nowrap}
.pill{display:flex;align-items:center;gap:13px;padding:18px 30px 18px 22px;border-radius:99px;background:#fff;font-weight:720;font-size:${w ? 34 : 40}px;letter-spacing:-.02em;white-space:nowrap;box-shadow:0 18px 40px rgba(8,30,80,.2),0 3px 8px rgba(8,30,80,.1),inset 0 -4px 0 rgba(11,18,32,.05)}
.card{display:flex;align-items:center;gap:22px;padding:24px 40px 24px 26px;border-radius:46px;background:#111A2C;color:#fff;box-shadow:0 30px 60px rgba(6,20,60,.42)}.card em{flex:none;width:96px;height:96px;border-radius:50%;background:#1A66EB;display:flex;align-items:center;justify-content:center}.card.green em{background:#10B981}.card b{display:block;font-weight:800;font-size:44px;letter-spacing:-.035em;line-height:1.1;white-space:nowrap}.card span{font-size:28px;opacity:.8;white-space:nowrap}.card.big{gap:28px;padding:25px 52px 25px 34px;border-radius:60px}.card.big em{width:126px;height:126px}.card.big em i{font-size:80px!important}.card.big b{font-size:60px}.card.big span{font-size:38px}.card.small{padding:18px 32px 18px 20px;border-radius:38px}.card.small em{width:80px;height:80px}.card.small b{font-size:40px}.card.small span{font-size:26px}
.ball{border-radius:50%;background:radial-gradient(circle at 34% 28%,#FFF6D2,#FFC72C 44%,#D48E00);box-shadow:0 12px 20px rgba(8,30,80,.28)}
.phone{filter:drop-shadow(0 36px 36px rgba(8,24,70,.34)) drop-shadow(0 8px 12px rgba(8,24,70,.2))}.pop{filter:drop-shadow(0 34px 28px rgba(8,24,70,.34))}.coin{filter:drop-shadow(0 20px 18px rgba(8,24,70,.32))}
.note{${w ? 'left:56px;bottom:30px' : 'left:50%;bottom:26px;transform:translateX(-50%)'};padding:9px 20px;border-radius:99px;background:#fff;font-weight:600;font-size:${w ? 20 : 27}px;color:#2B3650;white-space:nowrap;box-shadow:0 6px 16px rgba(8,30,80,.16)}
</style><body><svg width="${W}" height="${H}"><defs><linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FB0FF"/><stop offset=".45" stop-color="#1A66EB"/><stop offset="1" stop-color="#0047D6"/></linearGradient><filter id="s" x="-10%" y="-40%" width="120%" height="190%"><feGaussianBlur stdDeviation="22"/></filter><clipPath id="c"><path d="${r}"/></clipPath></defs>
<path d="${r}" fill="#0A2F8A" opacity=".28" filter="url(#s)" transform="translate(0 26)"/><path d="${r}" fill="url(#r)"/><g clip-path="url(#c)"><path d="${r.split('V')[0]}" transform="translate(0 34)" fill="none" stroke="#fff" stroke-width="54" opacity=".4" filter="url(#s)"/></g></svg>
${idea[size]()}<h1>${small}<b>${big}</b></h1><div class="note">${idea.note}</div></body>`;
};
const only = process.argv.slice(2), b = await open();
await Promise.all(Object.entries(texts).map(async ([set, t]) => {
  const out = `img/ads-${set}`; mkdirSync(out, { recursive: true }); mkdirSync(`final/ads-${set}`, { recursive: true });
  const metal = (n, W, H, items) => money(b, `${out}/${n}.png`, { symbol: t.symbol, W, H, items }), coin = (n, turn) => metal(n, 500, 500, [{ r: 190, x: 250, y: 250, ...turn }]);
  const phone = (n, src, ry, rz) => phones(b, `${out}/${n}.png`, [{ src: `${set}/${src}`, w: 640, x: 540, y: 850, ry, rx: 6, rz }]);
  await metal('calc', 1000, 1000, [{ w: 560, screen: t.screen, x: 500, y: 490, ry: -24, rx: 12, rz: 6 }]);
  await metal('zero', 1100, 1000, [{ text: `${t.symbol}0`, size: 540, x: 555, y: 430, ry: -18, rx: 6, rz: 3 }, { r: 112, x: 235, y: 850, z: 100, ry: 24, rx: -14, rz: -12 }, { r: 82, x: 985, y: 120, z: 40, ry: -30, rx: -10, rz: 16 }, { r: 94, x: 965, y: 735, z: 120, ry: -24, rx: -22, rz: 10 }, { r: 58, x: 125, y: 130, z: 20, ry: 30, rx: -16, rz: 12 }]);
  await coin('coin1', { ry: -34, rx: 12, rz: -14 }); await coin('coin2', { ry: 38, rx: -14, rz: 16 }); await coin('coin3', { ry: 24, rx: -30, rz: 14 });
  await phone('sim', 'simulator', -18, 5); await phone('list', 'calculators', 18, -5);
  for (const [name, idea] of Object.entries(draw(set, t))) if (!only.length || only.includes(name)) for (const [size, [width, height]] of Object.entries(SIZES)) {
    const f = `${name}-${width}x${height}`; writeFileSync(`ad-${set}-${f}.html`, page(idea, size)); const p = await show(b, `ad-${set}-${f}.html`, { width, height, deviceScaleFactor: 2 }); await p.screenshot({ path: `final/ads-${set}/${f}.png` }); await p.close();
  }
}));
await b.close();
