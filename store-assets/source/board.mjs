// Lays out one set of store pictures as one wide board, so the ribbon flows from picture to picture.
import { readFileSync, writeFileSync } from 'node:fs'; import { sets } from './text.mjs';
const glyphs = JSON.parse(readFileSync('fonts/MaterialDesignIcons.json', 'utf8')); const W = 1080, H = 1920, BLUE = '#0047D6', GREEN = '#10B981', INK = '#0B1220';
const icon = (n, s, c = 'currentColor') => { if (!glyphs[n]) throw new Error(`No icon ${n}`); return `<i style="font-size:${s}px;color:${c}">&#${glyphs[n]};</i>`; };
const at = (x, y, r = 0) => `left:${x}px;top:${y}px;transform:rotate(${r}deg);`;
const pill = (ic, text, x, y, r, cls = '') => `<div class="pill ${cls}" style="${at(x, y, r)}">${icon(ic, 56, BLUE)}${text}</div>`;
/** Same, but placed from the right edge, so longer words stay inside the picture. */
const pillRight = (ic, text, right, y, r) => pill(ic, text, 0, y, r).replace('left:0px', `right:${right}px`);
const star = (x, y, s, r = 0) => `<div style="${at(x, y, r)}line-height:1">${icon('star-four-points', s, INK)}</div>`;
const ball = (x, y, s) => `<div class="ball" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px"></div>`;
const widget = (ic, [big, small], x, y, r, cls = '') => `<div class="widget ${cls}" style="${at(x, y, r)}"><em>${icon(ic, 88, '#fff')}</em><p><b>${big}</b><span>${small}</span></p></div>`;
export const board = set => {
  const t = sets[set];
  const title = (n, y) => { const [small, big, size] = t.titles[n - 1]; return `<h1 style="top:${y}px"><span>${small}</span><b style="font-size:${size}px">${big}</b></h1>`; };
  const pic = (n, x, y, w, cls) => `<img class="${cls}" src="img/${set}/${n}.png" style="left:${x}px;top:${y}px;width:${w}px">`;
  const phone = n => pic(`p${n}`, 0, 0, W, 'phone'), coin = (n, x, y, w) => pic(`coin${n}`, x, y, w, 'coin');
  const slides = [
    `${title(1, 120)}${coin(2, 0, 1060, 240)}${phone(1)}${coin(1, 850, 370, 230)}
    ${pill('bank-off', 'Not a lender', 30, 372, -5)}${widget('calendar-check', t.save, 60, 1580, -4)}
    ${star(56, 760, 58)}${ball(985, 1500, 62)}<div class="note">Example. Figures are estimates.</div>`,
    `${title(2, 120)}${coin(1, 850, 640, 230)}${phone(2)}${coin(3, 24, 390, 200)}
    ${pillRight('plus-circle', t.extraPill, 26, 1216, 4)}${widget('trending-down', t.extra, 200, 1664, 3, 'green')}
    ${star(960, 470, 66)}${star(40, 1480, 50)}${ball(60, 1760, 72)}`,
    `${coin(1, 20, 1060, 220)}${phone(3)}${pillRight('home', t.loans[0], 40, 96, 5)}${pillRight('car', t.loans[1], 28, 548, -5)}${pillRight('school', t.loans[2], 30, 936, 4)}
    ${title(3, 1500)}${star(970, 1400, 62)}${star(70, 1780, 50)}${ball(900, 1770, 76)}`,
    `${title(4, 120)}${phone(4)}
    <div class="switch" style="${at(120, 1660, -3)}"><span>${t.choice[0]}</span><b>${t.choice[1]}</b></div>
    ${star(950, 460, 66)}${star(50, 470, 48)}${ball(40, 1780, 66)}`,
    `${title(5, 120)}${phone(5)}
    ${widget('bell-ring', t.due, 190, 650, -4)}${pill('clock-outline', 'You pick the time', 390, 1778, 4)}
    ${star(80, 480, 60)}${star(980, 1120, 48)}${ball(30, 1740, 70)}`,
    `${title(6, 120)}${phone(6)}${coin(2, 14, 1500, 215)}
    ${widget('calendar-check', t.payoff, 215, 1078, 4)}
    ${star(940, 440, 68)}${star(40, 860, 50)}${ball(980, 1650, 66)}`,
    `${phone(7)}${title(7, 1325)}
    <div class="rows">${t.tools.map(([ic, x], i) => pill(ic, x, 0, 0, [-4, 3, 3, -4][i])).join('')}</div>${star(70, 1290, 56)}${star(970, 1600, 50)}${ball(50, 1790, 66)}`,
    `${title(8, 120)}${phone(8)}
    ${widget('cellphone-lock', ['On your phone', 'Your loan details stay here'], 70, 1648, -2, 'tall')}
    ${star(60, 420, 60)}${ball(970, 420, 68)}`,
  ];
  const N = slides.length, X = Array.from({ length: N * W / 40 + 1 }, (_, i) => i * 40);
  // Where the ribbon crosses each slide: behind the pictures, clear of the titles.
  const points = [1500, 1560, 1330, 860, 1180, 1500, 1230, 830, 1290, 1500, 1500];
  const mid = x => { const t = (x + W / 2) / W, i = Math.min(points.length - 3, Math.floor(t)), f = t - i; const [a, p, q, z] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[i + 2]]; return .5 * (2 * p + (q - a) * f + (2 * a - 5 * p + 4 * q - z) * f * f + (3 * p - a - 3 * q + z) * f * f * f); }; const half = x => 205 + 30 * Math.sin(x / 900 + 2);
  const band = (a, b) => 'M' + X.map(x => `${x} ${(mid(x) + a * half(x)).toFixed(1)}`).join('L') + 'L' + [...X].reverse().map(x => `${x} ${(mid(x) + b * half(x)).toFixed(1)}`).join('L') + 'Z';
  return `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Archivo;src:url(fonts/Archivo.ttf);font-weight:100 900;font-stretch:62% 125%}@font-face{font-family:icons;src:url(fonts/MaterialDesignIcons.ttf)}
*{box-sizing:border-box;margin:0}body{width:${N * W}px;height:${H}px;position:relative;overflow:hidden;font-family:Archivo;color:${INK};background:linear-gradient(#fff,#EDF2FA)}
section{position:absolute;top:0;width:${W}px;height:${H}px;overflow:hidden}section>*{position:absolute}.ribbon{position:absolute;left:0;top:0}
i{font:normal 1em/1 icons}h1{left:0;width:100%;text-align:center;font-weight:560;font-size:80px;letter-spacing:-.035em;line-height:1}h1 span,h1 b{display:block}h1 b{font-weight:860;font-stretch:125%;letter-spacing:-.05em;line-height:1.04;white-space:nowrap}
.pill{display:flex;align-items:center;gap:18px;padding:25px 42px 25px 32px;border-radius:99px;background:#fff;font-weight:720;font-size:50px;letter-spacing:-.02em;white-space:nowrap;box-shadow:0 22px 50px rgba(8,30,80,.2),0 3px 8px rgba(8,30,80,.1),inset 0 -5px 0 rgba(11,18,32,.05)}
.rows{left:110px;top:1610px;width:860px;display:grid;grid-template-columns:auto auto;justify-content:center;justify-items:center;gap:28px 40px}.rows .pill{position:relative}
.widget{display:flex;align-items:center;gap:36px;padding:42px 62px 42px 46px;border-radius:72px;background:#111A2C;color:#fff;box-shadow:0 40px 80px rgba(6,20,60,.42)}.widget em{flex:none;width:150px;height:150px;border-radius:50%;background:#1A66EB;display:flex;align-items:center;justify-content:center}.widget.tall{padding-top:57px;padding-bottom:57px}.widget.green em{background:${GREEN}}
.widget b{display:block;font-weight:800;font-size:70px;letter-spacing:-.035em;line-height:1.1;white-space:nowrap}.widget span{font-size:42px;opacity:.75;white-space:nowrap}
.switch{display:flex;align-items:center;padding:16px;border-radius:99px;background:#111A2C;color:#fff;font-size:54px;letter-spacing:-.02em;white-space:nowrap;box-shadow:0 40px 80px rgba(6,20,60,.42)}.switch b{background:#1A66EB;border-radius:99px;padding:28px 52px;font-weight:760}.switch span{padding:28px 48px;opacity:.85}
.note{left:246px;top:1836px;width:720px;text-align:center;padding:12px 26px;border-radius:99px;background:#fff;font-weight:560;font-size:32px;letter-spacing:-.01em;white-space:nowrap;color:#3A4660}
.ball{border-radius:50%;background:radial-gradient(circle at 34% 28%,#FFF6D2,#FFC72C 44%,#D48E00);box-shadow:0 16px 26px rgba(8,30,80,.28)}
.phone{filter:drop-shadow(0 50px 50px rgba(8,24,70,.34)) drop-shadow(0 10px 14px rgba(8,24,70,.2))}.coin{filter:drop-shadow(0 26px 22px rgba(8,24,70,.34))}
</style><body><svg class="ribbon" width="${N * W}" height="${H}"><defs><linearGradient id="r" gradientUnits="userSpaceOnUse" x1="0" y1="820" x2="0" y2="1780"><stop offset="0" stop-color="#5E97FF"/><stop offset=".42" stop-color="#1A66EB"/><stop offset="1" stop-color="#0047D6"/></linearGradient><filter id="b" x="-5%" y="-40%" width="110%" height="180%"><feGaussianBlur stdDeviation="36"/></filter><clipPath id="c"><path d="${band(-1, 1)}"/></clipPath></defs>
<path d="${band(-1, 1)}" fill="#0A2F8A" opacity=".28" filter="url(#b)" transform="translate(0 50)"/><path d="${band(-1, 1)}" fill="url(#r)"/><g clip-path="url(#c)"><path d="${band(-.85, -.2)}" fill="#fff" opacity=".42" filter="url(#b)"/><path d="${band(.6, 1.15)}" fill="#012A8C" opacity=".5" filter="url(#b)"/></g></svg>
${slides.map((s, i) => `<section style="left:${i * W}px">${s}</section>`).join('\n')}</body>`;
};
for (const set of Object.keys(sets)) writeFileSync(`board-${set}.html`, board(set));
