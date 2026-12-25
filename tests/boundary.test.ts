// The engine stays game-neutral: nothing in src/ imports from outside it, so any game can depend on it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const walk = (p: string): string[] => statSync(p).isDirectory() ? readdirSync(p).flatMap(n => walk(join(p, n))) : [p];

test('every import in src/ stays inside src/, to a file that is there, or names a package', () => {
  const out: string[] = [];
  for (const f of walk(src).filter(f => f.endsWith('.ts'))) for (const m of readFileSync(f, 'utf8').matchAll(/from\s+'(\.[^']+)'/g)) { const to = normalize(join(dirname(f), m[1])); if (relative(src, to).startsWith('..') || !existsSync(to)) out.push(`${relative(src, f)} -> ${m[1]}`); }
  assert.deepEqual(out, []);
});
