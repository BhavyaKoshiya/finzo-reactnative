import { open } from './shoot.mjs'; import { writeFileSync, mkdirSync } from 'node:fs';
mkdirSync('fg', { recursive: true }); const b = await open(), only = process.argv.slice(2), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', String(e))); p.on('console', m => m.type() === 'error' && console.log(m.text())); await p.goto(`file://${process.cwd()}/icon.html`);
for (const n of await p.evaluate(() => names())) if (!only.length || only.some(o => n.startsWith(o))) { const u = await p.evaluate(name => renderIcon({ name }), n); writeFileSync(`fg/${n}.png`, Buffer.from(u.split(',')[1], 'base64')); }
await b.close();
