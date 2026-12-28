// Builds src/data/words.txt from SCOWL (spec §6), and copies its copyright notice to public/.
//   node scripts/build-dictionary.mjs <unpacked SCOWL folder>
// Source: http://wordlist.aspell.net (Debian's scowl_2020.12.07.orig.tar.gz was used).
// One word per line, sorted. "+" at the end marks an everyday word.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const scowl = process.argv[2];
if (!scowl) throw new Error('Usage: node scripts/build-dictionary.mjs <SCOWL folder>');
const root = join(import.meta.dirname, '..');

const LISTS = ['english', 'british', 'british_z', 'american', 'variant_1', 'british_variant_1'];
const SIZES = [10, 20, 35, 40, 50, 55, 60, 70];
const EVERYDAY_MAX = 35;
// American-only and variant spellings are accepted, but never suggested as missed words.
const EVERYDAY_LISTS = ['english', 'british', 'british_z'];

const list = (name) => readFileSync(join(root, 'data', name), 'utf8')
  .split('\n').filter((l) => !l.startsWith('#')).join(' ').split(/\s+/).filter(Boolean);
const matcher = (name) => {
  const all = list(name);
  const exact = new Set(all.filter((w) => !w.endsWith('*')));
  const starts = all.filter((w) => w.endsWith('*')).map((w) => w.slice(0, -1));
  return (w) => exact.has(w) || starts.some((s) => w.startsWith(s));
};
const blocked = matcher('block.txt'), quiet = matcher('quiet.txt'), notWord = matcher('not-words.txt');
const two = new Set(list('two-letter.txt'));

const everyday = new Map(); // word -> is it everyday?
for (const size of SIZES) {
  for (const l of LISTS) {
    const f = join(scowl, 'final', `${l}-words.${size}`);
    if (!existsSync(f)) continue;
    for (const raw of readFileSync(f, 'latin1').split('\n')) {
      const w = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // café -> cafe
      // Lower case only: drops proper nouns, apostrophes and hyphens.
      if (/^[a-z]{2,}$/.test(w)) everyday.set(w, everyday.get(w) || (size <= EVERYDAY_MAX && EVERYDAY_LISTS.includes(l)));
    }
  }
}
for (const w of list('add.txt')) everyday.set(w, true);
for (const w of [...everyday.keys()]) if (w.length === 2 && !two.has(w)) everyday.delete(w);
for (const w of two) if (!everyday.has(w)) everyday.set(w, false);

const out = [...everyday.keys()].filter((w) => !blocked(w) && !notWord(w)).sort();
writeFileSync(join(root, 'src/data/words.txt'), out.map((w) => w + (everyday.get(w) && !quiet(w) ? '+' : '')).join('\n') + '\n');
writeFileSync(join(root, 'public/dictionary-licence.txt'), readFileSync(join(scowl, 'Copyright'), 'latin1'));
console.log(`${out.length} words, ${out.filter((w) => everyday.get(w) && !quiet(w)).length} everyday`);
