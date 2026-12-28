// Copies the built map (public/map and public/roads) and the models (public/models) from this package into a game's public folder, where the game serves it
// as /map/, /roads/ and /models/. Games run it before dev, build and test: node node_modules/@thebooleanjulian/world/tools/assets.mjs public
// The copies are build output: games keep them out of git. Node 18 or newer, no packages.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('../public/', import.meta.url)), to = process.argv[2] ?? 'public';
for (const d of ['map', 'roads', 'models']) {
  if (!existsSync(join(from, d))) { console.error(`@thebooleanjulian/world has no public/${d}: is the package installed?`); process.exit(1); }
  rmSync(join(to, d), { recursive: true, force: true }); cpSync(join(from, d), join(to, d), { recursive: true });
}
console.log(`Copied the map from @thebooleanjulian/world into ${to}/map and ${to}/roads.`);
