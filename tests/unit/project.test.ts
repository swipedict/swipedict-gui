/** Mistakes no type-check sees: missing texts and files that are linked but do not exist. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import de from '@/locales/de.json';
import en from '@/locales/en.json';

const root = join(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');

function flatten(texts: object, prefix = ''): Map<string, string> {
  return new Map(Object.entries(texts).flatMap(([key, value]) =>
    typeof value === 'object' ? [...flatten(value, `${prefix}${key}.`)] : [[prefix + key, String(value)] as [string, string]]));
}
const german = flatten(de);
const english = flatten(en);
const placeholders = (text = '') => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();

it('has every text in both languages, with the same placeholders', () => {
  expect([...english.keys()].sort()).toEqual([...german.keys()].sort());
  const different = [...german.keys()].filter(key => String(placeholders(german.get(key))) !== String(placeholders(english.get(key))));
  expect(different).toEqual([]);
});

it('uses only texts that exist', () => {
  const files = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' }).filter(file => /\.(vue|ts)$/.test(file));
  const missing = files.flatMap(file => [...read(join('src', file)).matchAll(/(?:\$t|\bt)\(\s*['"]([\w.]+)['"]/g)]
    .filter(([, key]) => !german.has(key)).map(([, key]) => `${file}: ${key}`));
  expect(missing).toEqual([]);
});

it('links only files that exist', () => {
  const linked = [...read('index.html').matchAll(/<link[^>]+href="\/([^"]+)"/g)].map(([, file]) => file);
  const icons = JSON.parse(read('public/site.webmanifest')).icons.map((icon: { src: string }) => icon.src.replace(/^\//, ''));
  expect(linked).toContain('site.webmanifest');
  expect([...linked, ...icons].filter(file => !existsSync(join(root, 'public', file)))).toEqual([]);
});
