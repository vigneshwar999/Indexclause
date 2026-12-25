// Puts several pictures side by side. node sheet.mjs <folder> <out> <height> a.png b.png ...
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'node:url'; import { writeFileSync } from 'node:fs';
const [dir, out, h, ...f] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: 1800, height: Number(h) + 40 } });
writeFileSync(`${dir}/_sheet.html`, `<body style="margin:20px;background:#788286;display:flex;gap:20px;align-items:flex-start;width:max-content">${f.map((x) => `<div style="height:${h}px;overflow:hidden;flex:none"><img src="${x}"></div>`).join('')}</body>`);
await p.goto(pathToFileURL(`${dir}/_sheet.html`).href); const w = await p.evaluate(() => document.body.scrollWidth + 40); await p.setViewportSize({ width: w, height: Number(h) + 40 }); await p.screenshot({ path: `${dir}/${out}` }); await b.close();
