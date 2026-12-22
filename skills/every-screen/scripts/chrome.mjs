import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PLACES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

export const sleep = ms => new Promise(done => setTimeout(done, ms));

export async function launch() {
  const binary = PLACES.find(place => place && fs.existsSync(place));
  if (!binary) throw new Error('No Chrome found. Set CHROME_PATH.');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'every-screen-'));
  const flags = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check', '--ignore-certificate-errors', '--hide-scrollbars', '--mute-audio', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', 'about:blank'];
  const chrome = spawn(binary, flags, { stdio: ['ignore', 'ignore', 'pipe'] });
  process.once('exit', () => chrome.kill());
  const address = await new Promise((found, failed) => {
    let text = '';
    const timer = setTimeout(() => failed(new Error('Chrome did not start in 30 s')), 30000);
    chrome.stderr.on('data', part => {
      text += part;
      const match = text.match(/DevTools listening on (ws:\S+)/);
      if (match) { clearTimeout(timer); found(match[1]); }
    });
    chrome.on('exit', code => { clearTimeout(timer); failed(new Error(`Chrome stopped with code ${code}`)); });
  });
  const socket = new WebSocket(address);
  await new Promise((open, failed) => { socket.onopen = open; socket.onerror = failed; });

  let last = 0;
  const waiting = new Map();
  const listeners = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { done, failed, method } = waiting.get(message.id) ?? {};
      waiting.delete(message.id);
      if (message.error) failed?.(new Error(`${method}: ${message.error.message}`));
      else done?.(message.result);
    } else listeners.get(message.sessionId)?.forEach(listen => listen(message.method, message.params));
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((done, failed) => {
      const id = ++last;
      waiting.set(id, { done, failed, method });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });

  async function tab() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const heard = [];
    listeners.set(sessionId, heard);
    const call = (method, params) => send(method, params, sessionId);
    await Promise.all(['Page', 'Runtime', 'Log', 'Network'].map(area => call(`${area}.enable`)));
    await call('Emulation.setFocusEmulationEnabled', { enabled: true });
    const run = async (source, ...args) => {
      const expression = `(${source})(${args.map(arg => JSON.stringify(arg)).join(',')})`;
      const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description?.split('\n').slice(0, 2).join(' ') ?? exceptionDetails.text);
      return result.value;
    };
    return { call, run, on: listen => heard.push(listen), close: () => send('Target.closeTarget', { targetId }) };
  }

  async function quit() {
    const gone = new Promise(done => chrome.once('exit', done));
    await send('Browser.close').catch(() => chrome.kill());
    await Promise.race([gone, sleep(5000)]);
    if (chrome.exitCode === null) chrome.kill('SIGKILL');
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return { tab, quit };
}
