/** A Chrome tab with a fresh profile, driven over the DevTools protocol, plus a simulated gamepad. */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
export const CHROME = [
  process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
].find(path => path && existsSync(path));

/** Runs in the page before the app: replaces the real gamepads by one the checks control. */
function fakeGamepad() {
  const pads = [null, null, null, null];
  let standard = false;
  const STANDARD = { a: 0, b: 1, x: 2, y: 3, l: 4, r: 5, l2: 6, r2: 7, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
  // An 8BitDo pad on desktop: hardware numbers, d-pad as a hat on axis 9 (see controllerLayout.ts).
  const RAW = { a: 0, b: 1, x: 3, y: 4, l: 6, r: 7, l2: 8, r2: 9, select: 10, start: 11 };
  const HAT = { up: -1, right: -3 / 7, down: 1 / 7, left: 5 / 7 };
  const HAT_RELEASED = 9 / 7;
  navigator.getGamepads = () => pads;
  const announce = (type, gamepad) => window.dispatchEvent(Object.assign(new Event(type), { gamepad }));
  window.__pad = {
    connect(id, mapping, standardOrder, unannounced = false) {
      standard = standardOrder;
      pads[0] = {
        id, mapping, index: 0, connected: true, timestamp: 0,
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
        axes: standard ? [0, 0, 0, 0] : [0, 0, 0, 0, 0, 0, 0, 0, 0, HAT_RELEASED],
      };
      if (!unannounced) announce('gamepadconnected', pads[0]);
    },
    disconnect() {
      const pad = pads[0];
      pad.connected = false;
      pads[0] = null;
      announce('gamepaddisconnected', pad);
    },
    hold(name, down) {
      const pad = pads[0];
      if (!standard && name in HAT) pad.axes[9] = down ? HAT[name] : HAT_RELEASED;
      else pad.buttons[(standard ? STANDARD : RAW)[name]] = { pressed: down, touched: down, value: Number(down) };
    },
  };
}

/** Opens the app on its welcome page with a newly registered German user. */
export async function openApp(origin, { width = 390, height = 800, scale = 1, android = true, name = 'Test' } = {}) {
  if (!CHROME) throw new Error('Chrome not found, set CHROME_PATH.');
  const profile = mkdtempSync(join(tmpdir(), 'swipedict-test-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--mute-audio', '--lang=de', 'about:blank'], { stdio: 'ignore' });
  const exited = new Promise(resolve => chrome.once('exit', resolve));

  async function waitFor(probe, what, ms = 45_000) { // the first page loads several hundred files
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const value = await probe();
      if (value) return value;
      await sleep(50);
    }
    throw new Error(`Timed out waiting for ${what}`);
  }
  const portFile = join(profile, 'DevToolsActivePort');
  const port = await waitFor(() => existsSync(portFile) && readFileSync(portFile, 'utf8').split('\n')[0], 'Chrome');
  const target = await waitFor(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'), 'a tab');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(resolve => { socket.onopen = resolve; });

  let lastId = 0;
  const pending = new Map();
  const errors = [];
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params } = JSON.parse(data);
    if (id) {
      const { resolve, reject } = pending.get(id);
      pending.delete(id);
      if (error) reject(new Error(error.message)); else resolve(result);
    } else if (method === 'Runtime.exceptionThrown') {
      errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      errors.push(params.args.map(arg => arg.value ?? arg.description).join(' ').slice(0, 300));
    }
  };
  // Chrome may be gone before it has answered, always possible when closing it: nobody waits for ever.
  socket.onclose = () => { for (const { reject } of pending.values()) reject(new Error('Chrome is gone')); };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    if (socket.readyState !== WebSocket.OPEN) throw new Error('Chrome is gone');
    pending.set(++lastId, { resolve, reject });
    socket.send(JSON.stringify({ id: lastId, method, params }));
  });
  await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Network.enable')]);
  await send('Network.setBlockedURLs', { urls: ['*://*.google.com/*'] }); // the web search page embeds it
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  if (android) {
    await send('Emulation.setUserAgentOverride', { userAgent: ANDROID });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); // also: no mouse, no keyboard
  }
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: android });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${fakeGamepad})()` });

  /** Runs a function (or expression) in the page and returns its result. */
  async function run(code, ...args) {
    const expression = typeof code === 'function' ? `(${code})(...${JSON.stringify(args)})` : code;
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }
  // A page that is just being replaced throws; that only means "not yet".
  const until = (code, what = code, ...args) => waitFor(() => run(code, ...args).catch(() => false), what);
  const path = () => run('location.pathname');
  /** Until the page has drawn twice, so whatever reads the gamepad once per frame has seen it. */
  const frames = () => run(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  /** Waits longer where the computer draws slower than 60 frames a second (busy, saving power). */
  const settled = async ms => {
    const started = Date.now();
    for (let i = 0; i < 5; i++) await frames();
    const pace = Math.min(4, Math.max(1, (Date.now() - started) / 170));
    await sleep(Math.max(0, ms * pace - (Date.now() - started)));
  };

  const page = {
    errors, run, until, path,
    text: () => run(() => document.querySelector('.app-main-content')?.innerText ?? ''),
    async go(to) {
      await send('Page.navigate', { url: origin + to });
      await until(() => document.readyState === 'complete' && !!document.querySelector('.app-main-content')?.innerText.trim(), to);
      await settled(600); // data, transitions
    },
    /** Changes the page like a tap on a link: the app keeps running, unlike with go(). */
    async open(to) {
      await run(async to => { await document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(to); }, to);
      await settled(900);
    },
    clickText: text => until(wanted => {
      const button = [...document.querySelectorAll('button, a')].find(el => el.innerText.includes(wanted));
      button?.click();
      return !!button;
    }, `a button "${text}"`, text),
    async connectPad(id = '8BitDo Micro gamepad (Vendor: 2dc8 Product: 9020)', mapping = '') {
      await run((...pad) => window.__pad.connect(...pad), id, mapping, android || mapping === 'standard');
      await settled(150);
    },
    disconnectPad: async () => { await run('__pad.disconnect()'); await settled(150); },
    /** A key of a real keyboard, unlike the synthetic ones the app makes out of gamepad buttons. */
    async key(key, { settle = 250 } = {}) {
      const text = key.length === 1 ? key : key === 'Enter' ? '\r' : undefined;
      const windowsVirtualKeyCode = { Enter: 13, Escape: 27, Backspace: 8, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39 }[key] ?? key.toUpperCase().charCodeAt(0);
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, text, windowsVirtualKeyCode });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode });
      await settled(settle);
    },
    /** What the device is set to. */
    async device(scheme) {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
      await frames();
    },
    /** A finger on the screen, unlike clickText(), which reaches a button even under something else. */
    async swipe(from, to, { steps = 8, lift = true } = {}) {
      const at = i => [{ x: from[0] + (to[0] - from[0]) * i / steps, y: from[1] + (to[1] - from[1]) * i / steps }];
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
      for (let i = 1; i <= steps; i++) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i) });
      if (lift) await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await settled(150);
    },
    async tap(x, y) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await settled(60);
    },
    hold: async (button, down) => { await run((...args) => window.__pad.hold(...args), button, down); await frames(); },
    /** One press; `settle` is the time the app gets to react. */
    async press(button, { ms = 0, settle = 250 } = {}) {
      await page.hold(button, true);
      if (ms) await sleep(ms);
      await page.hold(button, false);
      await settled(settle);
    },
    async pressUntilPath(button, wanted) {
      await page.press(button, { settle: 0 });
      await waitFor(async () => (await path().catch(() => '')).startsWith(wanted), `${wanted} after ${button}`, 5000).catch(() => {});
      await settled(600);
      return path();
    },
    /** What the gamepad has highlighted: a word card, or a link or button. */
    highlighted: () => run(() => (document.querySelector('li.word-list-item.kbd-focused h2, li.word-list-item.kbd-focused p') ?? document.querySelector('[data-pad-focus]'))?.innerText.trim().split('\n')[0] ?? ''),
    async screenshot(name) {
      const file = join(tmpdir(), `swipedict-${name}.png`);
      writeFileSync(file, Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
      return file;
    },
    async close() {
      await send('Browser.close').catch(() => {});
      await Promise.race([exited, sleep(3000)]);
      chrome.kill();
      // Windows may hold files of a Chrome that has just ended. A leftover folder is no failed check.
      await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
        .catch(error => console.warn(`Temporary profile not deleted: ${error.message}`));
    },
  };

  await page.go('/register');
  await page.clickText('Verstanden');
  await run(name => {
    const input = document.querySelector('#username');
    input.value = name;
    input.dispatchEvent(new Event('input'));
    document.querySelector('#eula-checkbox').click();
  }, name);
  await page.clickText('Loslegen');
  await until(() => location.pathname === '/setup', 'the setup');
  await page.go('/welcome');
  return page;
}
