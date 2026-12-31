import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpackStreets, unpackTile } from '../src/game/mapfile.ts';

const bytes = (name: string) => { const b = gunzipSync(readFileSync(new URL(`../public/map/${name}`, import.meta.url))); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); };

test('unpackStreets reads the streets of a square exactly as unpackTile does', () => {
  const names = (JSON.parse(readFileSync(new URL('../public/map/index.json', import.meta.url), 'utf8')) as { tiles: string[] }).tiles;
  for (const key of names.slice(0, 3)) { const b = bytes(`${key}.bin`); assert.deepEqual(unpackStreets(b), unpackTile(b).streets, key); }
});
