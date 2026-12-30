// Draws the Google Play feature graphic (1024 x 500) of each set.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { open, show } from './shoot.mjs'; import { sets } from './text.mjs';
const glyphs = JSON.parse(readFileSync('fonts/MaterialDesignIcons.json', 'utf8'));
const icon = (n, s, c) => { if (!glyphs[n]) throw new Error(`No icon ${n}`); return `<i style="font-size:${s}px;color:${c}">&#${glyphs[n]};</i>`; };
const star = (x, y, s) => `<div style="left:${x}px;top:${y}px;line-height:1">${icon('star-four-points', s, '#0B1220')}</div>`;
const RIBBON = 'M-20 420C130 500 300 470 470 380S820 170 1050 215V395C860 350 730 420 560 495S160 590 -20 530Z';
const b = await open();
for (const [set, { feature: f }] of Object.entries(sets)) {
  writeFileSync(`feature-${set}.html`, `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Archivo;src:url(fonts/Archivo.ttf);font-weight:100 900;font-stretch:62% 125%}@font-face{font-family:icons;src:url(fonts/MaterialDesignIcons.ttf)}
*{box-sizing:border-box;margin:0}body{width:1024px;height:500px;position:relative;overflow:hidden;font-family:Archivo;color:#0B1220;background:linear-gradient(#fff,#EDF2FA)}
body>*{position:absolute}i{font:normal 1em/1 icons}svg{left:0;top:0}
h1{left:56px;top:112px;font-weight:560;font-size:42px;letter-spacing:-.03em;line-height:1}h1 b{display:block;margin-top:6px;font-weight:860;font-stretch:125%;font-size:72px;letter-spacing:-.05em;white-space:nowrap}
.pills{left:56px;top:272px;display:flex;gap:9px}.pills span{display:flex;align-items:center;gap:7px;padding:11px 16px 11px 12px;border-radius:99px;background:#fff;font-weight:720;font-size:18px;letter-spacing:-.02em;white-space:nowrap;box-shadow:0 10px 22px rgba(8,30,80,.18),0 1px 4px rgba(8,30,80,.12)}
.card{left:672px;top:352px;transform:rotate(-4deg);display:flex;align-items:center;gap:15px;padding:16px 28px 16px 17px;border-radius:32px;background:#111A2C;color:#fff;box-shadow:0 18px 36px rgba(6,20,60,.42)}.card em{width:58px;height:58px;border-radius:50%;background:#10B981;display:flex;align-items:center;justify-content:center}.card b{display:block;font-weight:800;font-size:31px;letter-spacing:-.035em;line-height:1.1;white-space:nowrap}.card span{font-size:18px;opacity:.78}
.ball{border-radius:50%;background:radial-gradient(circle at 34% 28%,#FFF6D2,#FFC72C 44%,#D48E00);box-shadow:0 8px 14px rgba(8,30,80,.28)}.main{filter:drop-shadow(0 22px 18px rgba(3,18,70,.36))}
</style><body>
<svg width="1024" height="500"><defs><linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FB0FF"/><stop offset=".45" stop-color="#1A66EB"/><stop offset="1" stop-color="#0047D6"/></linearGradient><filter id="s" x="-10%" y="-40%" width="120%" height="190%"><feGaussianBlur stdDeviation="14"/></filter><clipPath id="c"><path d="${RIBBON}"/></clipPath></defs>
<path d="${RIBBON}" fill="#0A2F8A" opacity=".28" filter="url(#s)" transform="translate(0 16)"/><path d="${RIBBON}" fill="url(#r)"/><g clip-path="url(#c)"><path d="M-20 440C130 520 300 490 470 400S820 190 1050 235" fill="none" stroke="#fff" stroke-width="34" opacity=".4" filter="url(#s)"/></g></svg>
<img class="main" src="img/${set}/zero.png" style="left:528px;top:6px;width:478px">
<div class="card"><em>${icon('trending-down', 36, '#fff')}</em><p><b>${f.card[0]}</b><span>${f.card[1]}</span></p></div>
<h1>${f.title[0]}<b>${f.title[1]}</b></h1><div class="pills">${f.pills.map(([n, x]) => `<span>${icon(n, 21, '#0047D6')}${x}</span>`).join('')}</div>
${star(500, 64, 28)}${star(64, 372, 20)}<div class="ball" style="left:420px;top:392px;width:28px;height:28px"></div></body>`);
  mkdirSync(`final/${set}`, { recursive: true }); const p = await show(b, `feature-${set}.html`, { width: 1024, height: 500, deviceScaleFactor: 4 }); await p.screenshot({ path: `final/${set}/feature-graphic.png` }); await p.close();
}
await b.close();
