import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, sleep } from './chrome.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROFILES = path.join(process.env.EVERY_SCREEN_HOME ?? path.join(os.homedir(), '.every-screen'), 'profiles');
const DEVICES = [
  ['phone', 'Small phone', 320, 568, 2],
  ['phone', 'Galaxy', 360, 740, 3],
  ['phone', 'iPhone', 390, 844, 3],
  ['phone', 'Large phone', 430, 932, 3],
  ['phone', 'Phone sideways', 844, 390, 3],
  ['tablet', 'iPad mini', 768, 1024, 2],
  ['tablet', 'iPad sideways', 1024, 768, 2],
  ['desktop', 'Laptop', 1366, 768, 1],
  ['desktop', 'Full HD', 1920, 1080, 1],
  ['desktop', 'Ultrawide', 2560, 1080, 1],
].map(([kind, name, width, height, scale]) => ({ kind, name, width, height, scale, touch: kind !== 'desktop' }));

const args = process.argv.slice(2);
const flag = name => args.includes(`--${name}`);
const option = name => { const at = args.indexOf(`--${name}`); return at < 0 ? undefined : args[at + 1]; };
const list = name => option(name)?.split(',').filter(Boolean);
const target = args[0]?.startsWith('--') ? undefined : args[0];
/** The media a tab emulates: reduced motion unless asked otherwise, and the colour scheme of --scheme light|dark. */
const media = motion => ({ features: [{ name: 'prefers-reduced-motion', value: motion }, ...(option('scheme') ? [{ name: 'prefers-color-scheme', value: option('scheme') }] : [])] });

const DEFAULTS = {
  ready: () => document.readyState === 'complete',
  settle: 1200,
  wait: 60000,
  pages: [{ path: '' }],
  firstScreen: {},
  languages: {},
  storage: {},
};

async function profile() {
  if (flag('selftest')) return { ...DEFAULTS, url: pathToFileURL(path.join(HERE, 'selftest.html')).href, settle: 100 };
  if (!target) throw new Error('Usage: check.mjs <profile name | profile.mjs | url> [--pages a,b] [--devices phone,tablet,desktop,390] [--sizes 360x657,915x356] [--lang es] [--loader] [--film /path] [--fps] [--motion] [--scheme light|dark] [--out DIR] [--selftest]');
  if (/^(https?|file):/.test(target)) return { ...DEFAULTS, url: target, pages: (list('pages') ?? ['']).map(p => ({ path: p })) };
  const file = target.endsWith('.mjs') ? path.resolve(target) : path.join(PROFILES, `${target}.mjs`);
  if (!fs.existsSync(file)) {
    const known = fs.existsSync(PROFILES) ? fs.readdirSync(PROFILES).filter(name => name.endsWith('.mjs')).map(name => name.slice(0, -4)) : [];
    throw new Error(`No profile at ${file}. Known: ${known.join(', ') || 'none'}`);
  }
  const { default: saved } = await import(pathToFileURL(file).href);
  const wanted = list('pages');
  const pages = wanted ? saved.pages.filter(page => wanted.includes(page.path) || wanted.includes(page.name)) : saved.pages;
  if (!pages.length) throw new Error(`No page matches ${wanted}. Known: ${saved.pages.map(page => page.path).join(' ')}`);
  return { ...DEFAULTS, ...saved, pages };
}

async function pool(items, size, work) {
  const queue = [...items.entries()];
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (queue.length) { const [i, item] = queue.shift(); await work(item, i); } }));
}

async function until(tab, check, limit) {
  const end = Date.now() + limit;
  while (Date.now() < end) {
    if (await tab.run(check).catch(() => false)) return true;
    await sleep(150);
  }
  return false;
}

async function emulate(tab, device) {
  await tab.call('Emulation.setDeviceMetricsOverride', { width: device.width, height: device.height, deviceScaleFactor: 1, mobile: device.touch, screenOrientation: device.width > device.height ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
  await tab.call('Emulation.setTouchEmulationEnabled', { enabled: device.touch });
}

const shot = async tab => (await tab.call('Page.captureScreenshot', { format: 'jpeg', quality: 72 })).data;

async function sheet(browser, title, shots, file) {
  const tab = await browser.tab();
  const cells = shots.map(({ device, data }) => { const scale = Math.min(470 / device.height, 510 / device.width); return `<figure><img style="width:${device.width * scale}px;height:${device.height * scale}px" src="data:image/jpeg;base64,${data}"><figcaption>${device.name} ${device.width}×${device.height}</figcaption></figure>`; }).join('');
  await tab.call('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await tab.run((title, cells) => { document.body.innerHTML = `<style>body{margin:0;padding:14px;background:#dfe4ec;color:#0b1430;font:600 13px system-ui}h1{margin:0 0 12px;font-size:16px}main{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end}figure{margin:0}img{display:block;border-radius:6px}figcaption{margin-top:4px}</style><h1></h1><main>${cells}</main>`; document.querySelector('h1').textContent = title; return Promise.all([...document.images].map(i => i.decode())); }, title, cells);
  const height = await tab.run(() => document.documentElement.scrollHeight);
  const { data } = await tab.call('Page.captureScreenshot', { format: 'jpeg', quality: 72, captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1600, height, scale: 1 } });
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  await tab.close();
}

function report(rows) {
  for (const level of ['errors', 'hints']) {
    const seen = new Map();
    for (const { page, device, result } of rows) for (const text of result[level]) {
      const key = `${page}: ${text}`;
      seen.set(key, [...(seen.get(key) ?? []), device]);
    }
    console.log(`\n${level.toUpperCase()} ${seen.size}`);
    for (const [text, at] of seen) console.log(`- ${text} [${[...new Set(at)].join(', ')}]`);
  }
}

async function open(browser, site, device, { block = [], prepare } = {}) {
  const tab = await browser.tab();
  const problems = [];
  tab.on((method, params) => {
    if (method === 'Runtime.exceptionThrown') problems.push(`script error: ${(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text).split('\n')[0].slice(0, 140)}`);
    if (method === 'Log.entryAdded' && params.entry.level === 'error' && !block.length) problems.push(`browser error: ${params.entry.text.slice(0, 110)} ${params.entry.url?.split('?')[0].slice(-60) ?? ''}`);
  });
  await emulate(tab, device);
  await tab.call('Emulation.setEmulatedMedia', media(flag('motion') ? 'no-preference' : 'reduce'));
  if (block.length) await tab.call('Network.setBlockedURLs', { urls: block });
  const storage = Object.entries(site.storage);
  if (storage.length) await tab.call('Page.addScriptToEvaluateOnNewDocument', { source: storage.map(([key, value]) => `try{localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(value)})}catch{}`).join(';') });
  await prepare?.(tab);
  await tab.call('Page.navigate', { url: site.url });
  return { tab, problems };
}

async function loader(browser, site, devices, out) {
  if (!site.loader) throw new Error('This profile has no loader block.');
  const shots = [];
  const rows = [];
  await pool(devices, 4, async (device, i) => {
    const { tab } = await open(browser, site, device, { block: site.loader.block });
    const there = await until(tab, `() => !!document.querySelector(${JSON.stringify(site.loader.selector)})`, 20000);
    await sleep(site.loader.settle ?? 2000);
    shots[i] = { device, data: await shot(tab) };
    const result = await tab.run(fs.readFileSync(path.join(HERE, 'audit.js'), 'utf8').trim().replace(/;$/, ''), { touch: device.touch });
    if (!there) result.errors.push('the loading screen did not appear');
    rows.push({ page: 'loading screen', device: device.width, result });
    await tab.close();
  });
  const file = path.join(out, 'loading-screen.jpg');
  await sheet(browser, 'Loading screen', shots, file);
  console.log(`SHEET ${file}`);
  report(rows);
}

async function film(browser, site, devices, out) {
  const device = devices.find(d => d.width === 1366) ?? devices[0];
  const { tab } = await open(browser, site, device, { prepare: t => t.call('Emulation.setEmulatedMedia', media('no-preference')) });
  await until(tab, site.ready, site.wait);
  await sleep(2500);
  const frames = [];
  tab.on((method, params) => {
    if (method !== 'Page.screencastFrame') return;
    frames.push({ at: params.metadata.timestamp, data: params.data });
    tab.call('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
  });
  await tab.call('Page.startScreencast', { format: 'jpeg', quality: 60, everyNthFrame: 1 });
  const to = option('film');
  if (site.soft) await tab.run(path => { history.pushState({}, '', path); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, to);
  else await tab.call('Page.navigate', { url: new URL(to, site.url).href });
  await sleep(4000);
  await tab.call('Page.stopScreencast');
  await tab.close();
  if (!frames.length) throw new Error('No frame was filmed.');
  const from = frames[0].at;
  const times = [0.05, 0.15, 0.3, 0.45, 0.6, 0.8, 1, 1.25, 1.5, 2, 2.75, 3.5];
  const shots = times.map(time => frames.reduce((best, frame) => (Math.abs(frame.at - from - time) < Math.abs(best.at - from - time) ? frame : best))).map((frame, i) => ({ device: { ...device, name: `${times[i]} s ·` }, data: frame.data }));
  const file = path.join(out, `film-${to.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}.jpg`);
  await sheet(browser, `Opening of ${to}, ${frames.length} frames`, shots, file);
  console.log(`SHEET ${file}`);
}

async function smooth(browser, site, devices) {
  const device = devices.find(d => d.width === 390) ?? devices[0];
  const { tab } = await open(browser, site, device, { prepare: async t => { await t.call('Emulation.setCPUThrottlingRate', { rate: 4 }); await t.call('Emulation.setEmulatedMedia', media('no-preference')); } });
  await until(tab, site.ready, site.wait);
  await sleep(3000);
  const pass = () => tab.run(async () => {
    scrollTo(0, 0);
    await new Promise(done => setTimeout(done, 800));
    const height = document.documentElement.scrollHeight - innerHeight;
    const start = performance.now();
    const frames = [];
    let before = start;
    await new Promise(done => requestAnimationFrame(function step(now) { frames.push(now - before); before = now; const at = Math.min(1, (now - start) / 10000); scrollTo(0, height * at); at < 1 ? requestAnimationFrame(step) : done(); }));
    frames.sort((a, b) => a - b);
    return { frames: frames.length, middle: +frames[frames.length >> 1].toFixed(1), p95: +frames[Math.floor(frames.length * 0.95)].toFixed(1), longest: Math.round(frames.at(-1)) };
  });
  console.log(`SMOOTH ${device.width}px, processor 4x slower, milliseconds per frame, load average ${os.loadavg()[0].toFixed(0)}`);
  console.log('first scroll ', JSON.stringify(await pass()));
  console.log('second scroll', JSON.stringify(await pass()));
  await tab.close();
}

async function pages(browser, site, devices, out) {
  const audit = fs.readFileSync(path.join(HERE, 'audit.js'), 'utf8').trim().replace(/;$/, '');
  const language = option('lang');
  if (language && !site.languages[language]) throw new Error(`Unknown language ${language}. Known: ${Object.keys(site.languages)}`);
  if (site.setup) {
    const { tab } = await open(browser, site, devices[0]);
    await until(tab, site.ready, site.wait);
    await tab.run(site.setup);
    await sleep(site.setupWait ?? 5000);
    await until(tab, site.ready, site.wait);
    await tab.close();
  }
  const views = site.pages.flatMap(page => [undefined, ...(page.at ?? [])].map(anchor => ({ page, anchor, shots: [] })));
  const rows = [];
  await pool(devices, Number(option('parallel') ?? 4), async (device, i) => {
    const { tab, problems } = await open(browser, site, device);
    const ok = await until(tab, site.ready, site.wait);
    if (!ok) problems.push('the page was not ready in time');
    if (language) await tab.run(site.languages[language]).catch(error => problems.push(`language: ${error.message}`));
    if (site.start) await tab.run(site.start).catch(error => problems.push(`start: ${error.message.slice(0, 160)}`));
    for (const page of site.pages) {
      const label = page.name ?? (page.path || '/');
      try {
        if (page.before) await tab.run(page.before);
        if (page.path && site.soft) {
          await tab.run(to => { if (location.pathname + location.search !== to) { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate', { state: {} })); } }, page.path);
          await sleep(300);
        } else if (page.path) {
          await tab.call('Page.navigate', { url: new URL(page.path, site.url).href });
          await sleep(300);
          await until(tab, site.ready, site.wait);
        }
        if (page.ready) await until(tab, page.ready, 15000);
        await sleep(page.settle ?? site.settle);
        if (page.after) { await tab.run(page.after); await sleep(700); }
        const at = await tab.run(() => location.pathname);
        const wanted = page.path && new URL(page.path, site.url).pathname;
        if (wanted && at !== wanted) problems.push(`opened ${at} instead of ${wanted}`);
        const result = await tab.run(audit, { touch: device.touch, firstScreen: site.firstScreen[page.path || '/'] ?? [] });
        result.errors.push(...new Set(problems.splice(0)));
        rows.push({ page: label, device: device.width, result });
        for (const view of views.filter(v => v.page === page)) {
          const found = await tab.run(selector => { const e = selector && document.querySelector(selector); if (selector && !e) return false; scrollTo({ top: e ? e.getBoundingClientRect().top + scrollY : 0, behavior: 'instant' }); return true; }, view.anchor ?? null);
          if (!found) { rows.push({ page: label, device: device.width, result: { errors: [`missing section ${view.anchor}`], hints: [] } }); continue; }
          await sleep(view.anchor ? 700 : 150);
          view.shots[i] = { device, data: await shot(tab) };
        }
      } catch (error) {
        rows.push({ page: label, device: device.width, result: { errors: [`check stopped: ${error.message.slice(0, 160)}`], hints: [] } });
      }
    }
    await tab.close();
  });
  for (const [i, { page, anchor, shots }] of views.entries()) {
    const label = `${page.name ?? (page.path || '/')}${anchor ? ` ${anchor}` : ''}${language ? ` ${language}` : ''}`;
    const file = path.join(out, `${String(i + 1).padStart(2, '0')}-${label.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home'}.jpg`);
    if (shots.some(Boolean)) { await sheet(browser, label, shots.filter(Boolean), file); console.log(`SHEET ${file}`); }
  }
  report(rows);
  return rows;
}

function selftest(rows) {
  const expected = JSON.parse(fs.readFileSync(path.join(HERE, 'selftest.html'), 'utf8').match(/<script type="application\/json" id="expected">([\s\S]*?)<\/script>/)[1]);
  const found = rows.flatMap(({ result }) => [...result.errors, ...result.hints]);
  const missed = expected.find.filter(text => !found.some(line => line.includes(text)));
  const wrong = found.filter(line => /fine/i.test(line));
  console.log(missed.length || wrong.length ? `\nSELFTEST FAILED\nmissed: ${missed.join(' | ') || 'none'}\nfalse alarm: ${wrong.join(' | ') || 'none'}` : `\nSELFTEST OK, ${expected.find.length} problems found, no false alarm`);
  process.exitCode = missed.length || wrong.length ? 1 : 0;
}

const started = Date.now();
const site = await profile();
const wanted = flag('selftest') ? ['390'] : list('devices');
/** --sizes 360x657,915x356: exact visible areas, such as a phone with its browser bar shown and hidden. */
const sizes = list('sizes')?.map(size => { const [width, height] = size.split('x').map(Number); return { kind: 'custom', name: size, width, height, scale: Math.min(width, height) < 600 ? 3 : 1, touch: true }; });
const devices = sizes ?? (wanted ? DEVICES.filter(d => wanted.includes(d.kind) || wanted.includes(String(d.width))) : DEVICES);
if (!devices.length) throw new Error(`No device matches ${wanted}. Known: ${DEVICES.map(d => d.width).join(' ')}`);
const out = path.resolve(option('out') ?? fs.mkdtempSync(path.join(os.tmpdir(), 'every-screen-sheets-')));
fs.mkdirSync(out, { recursive: true });
const browser = await launch();
try {
  if (flag('loader')) await loader(browser, site, devices, out);
  else if (flag('film')) await film(browser, site, devices, out);
  else if (flag('fps')) await smooth(browser, site, devices);
  else {
    const rows = await pages(browser, site, devices, out);
    if (flag('selftest')) selftest(rows);
  }
} finally {
  await browser.quit();
}
console.log(`\nDONE in ${Math.round((Date.now() - started) / 1000)} s, ${devices.length} devices`);
