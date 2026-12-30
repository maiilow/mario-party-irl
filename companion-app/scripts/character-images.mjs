// Makes the character icons in public/characters/ from the originals in
// assets/characters-src/: transparent edges trimmed, centred in a 256 px
// transparent square. Run: node scripts/character-images.mjs
import sharp from 'sharp';
import { readdirSync } from 'node:fs';
import path from 'node:path';

const SRC = 'assets/characters-src';
const OUT = 'public/characters';
// Original file name (without extension) → character id in game.config.ts.
const RENAME = { 'bob-omb': 'bobomb', 'shy-guy': 'shyguy' };

for (const file of readdirSync(SRC)) {
  const base = path.parse(file).name;
  const id = RENAME[base] ?? base;
  const trimmed = await sharp(path.join(SRC, file)).ensureAlpha().trim().toBuffer();
  await sharp(trimmed)
    .resize(232, 232, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: 12, bottom: 12, left: 12, right: 12, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT, `${id}.png`));
  console.log(`${file} → ${OUT}/${id}.png`);
}
