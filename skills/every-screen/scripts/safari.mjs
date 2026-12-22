import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sleep } from './chrome.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => { const at = args.indexOf(`--${name}`); return at < 0 ? fallback : args[at + 1]; };
const [first] = args;
if (process.platform !== 'darwin' || !/^https?:/.test(first ?? '')) {
  console.error('Usage, macOS with Xcode only: safari.mjs <url>[,<url>] [--device "iPhone 17"] [--cert file.pem] [--wait 15] [--out DIR]');
  process.exit(1);
}
const simctl = (...rest) => execFileSync('xcrun', ['simctl', ...rest], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 240000 });
const wanted = option('device', 'iPhone 17');
const { devices } = JSON.parse(simctl('list', 'devices', 'available', '-j'));
const all = Object.values(devices).flat();
const device = all.find(({ name }) => name === wanted);
if (!device) throw new Error(`No simulator named ${wanted}. Known: ${all.map(({ name }) => name).join(', ')}`);
const out = path.resolve(option('out', fs.mkdtempSync(path.join(os.tmpdir(), 'every-screen-safari-'))));
fs.mkdirSync(out, { recursive: true });
const mine = device.state !== 'Booted';
try {
  if (mine) simctl('boot', device.udid);
  simctl('bootstatus', device.udid, '-b');
  const cert = option('cert');
  if (cert) simctl('keychain', device.udid, 'add-root-cert', cert);
  const urls = first.split(',');
  if (mine) {
    simctl('openurl', device.udid, urls[0]);
    await sleep(Number(option('wait', 15)) * 1000);
  }
  for (const [i, url] of urls.entries()) {
    simctl('openurl', device.udid, url);
    await sleep(Number(option('wait', 15)) * 1000);
    const file = path.join(out, `safari-${i + 1}.png`);
    simctl('io', device.udid, 'screenshot', file);
    console.log(`SHOT ${file}`);
  }
} finally {
  if (mine) simctl('shutdown', device.udid);
}
