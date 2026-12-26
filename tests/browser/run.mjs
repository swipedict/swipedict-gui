/**
 * Drives the real app in the installed Chrome:  npm run test:browser [name of a check]
 *
 * Starts its own dev server and dictionary server on free ports, so a running `npm run dev` and
 * the learning data in your own browser are never touched. Every check gets a fresh Chrome
 * profile with a new user, deleted afterwards. Needs ../swipedict-dictionaries/dist (built).
 * Set CHROME_PATH if Chrome is not found. A failed check leaves a screenshot in the temp folder.
 */
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import httpServer from 'http-server';
import { createServer } from 'vite';
import { openApp } from './driver.mjs';

const here = file => fileURLToPath(new URL(file, import.meta.url));
const dictionaries = here('../../../swipedict-dictionaries');
if (!existsSync(`${dictionaries}/dist/dictionaries.json`)) {
  console.error(`No built dictionaries in ${dictionaries}/dist. Build them first: node swipedict.js build repos`);
  process.exit(1);
}

const backend = httpServer.createServer({ root: dictionaries, cache: -1 });
await new Promise(resolve => backend.listen(0, '127.0.0.1', resolve));
const target = `http://127.0.0.1:${backend.server.address().port}`;
const app = await createServer({
  root: here('../..'), logLevel: 'silent', clearScreen: false,
  server: { port: 5300, open: false, hmr: false, proxy: { '/api-proxy': { target } } },
});
await app.listen();
const origin = app.resolvedUrls.local[0].replace(/\/$/, '');

const only = process.argv[2];
const files = readdirSync(here('checks')).filter(file => !only || file.includes(only));
async function runCheck(file) {
  const lines = [];
  let failed = 0;
  const check = (name, got, want = true) => {
    const ok = isDeepStrictEqual(got, want);
    if (!ok) failed++;
    lines.push(ok ? `  ok    ${name}` : `  FAIL  ${name}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  };
  const { default: run, options } = await import(`./checks/${file}`);
  let page;
  try {
    page = await openApp(origin, options);
    await run(page, check);
    check('no errors in the console', page.errors, []);
  } catch (error) {
    failed++;
    lines.push(`  FAIL  stopped: ${error.stack}`);
  }
  if (failed && page) lines.push(`  screenshot: ${await page.screenshot(file).catch(error => error.message)}`);
  await page?.close();
  console.log(`${file}\n${lines.join('\n')}`);
  return failed;
}

// Side by side, but not so many that they slow each other and the computer down.
let failed = 0;
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let file; (file = files.shift());) {
    const count = await runCheck(file);
    failed += count;
  }
}));

await app.close();
backend.close();
console.log(failed ? `\n${failed} FAILED` : '\nAll browser checks passed.');
process.exit(failed ? 1 : 0);
