import puppeteer from 'puppeteer-core'; import { readFileSync, writeFileSync } from 'node:fs';
export const open = () => puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--allow-file-access-from-files', '--hide-scrollbars'], protocolTimeout: 600000 });
const base64 = file => readFileSync(file).toString('base64');
const draw = async (b, page, out, call, arg) => { const p = await b.newPage(); const errors = []; p.on('pageerror', e => errors.push(String(e))); await p.goto(`file://${process.cwd()}/${page}`); const url = await p.evaluate((call, arg) => window[call](arg), call, arg); if (errors.length) throw new Error(errors.join('\n')); writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); await p.close(); };
/** Phones showing captures from cap/. */
export const phones = (b, out, list) => draw(b, 'phone.html', out, 'renderPhones', list.map(x => ({ ...x, src: 'data:image/png;base64,' + base64(`cap/${x.src}.png`) })));
/** 3D letters and coins. */
export const money = (b, out, o) => draw(b, 'money.html', out, 'renderMoney', o);
/** Opens a page of the board or the feature graphic, with its fonts and pictures ready. */
export const show = async (b, file, viewport) => { const p = await b.newPage(); await p.setViewport(viewport); await p.goto(`file://${process.cwd()}/${file}`); await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode())); }); return p; };
