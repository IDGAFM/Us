// Сжатие картинок, чтобы Supabase и Backblaze не грузить: всё лежит в public/ и раздаётся вместе с сайтом.
//
//   npm i -D sharp
//   node scripts/compress-assets.mjs
//
// 1) public/stickers/*.png      → пережимаются НА МЕСТЕ (имена те же, stickerUrl не меняется), максимум 512px по большей стороне.
//                                 Файл заменяется, только если стал меньше.
// 2) raw-surprise/*.(png|jpg|webp|gif) → public/surprise/<имя>.webp (максимум 640px, анимация gif/webp сохраняется)
//                                 и автоматически пишется манифест src/lib/surpriseMedia.json (мемы и стикеры для подкатов/писем).
//
// Положи свои мемы/стикеры/подкаты-картинки в папку raw-surprise/ в корне проекта и запусти скрипт.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const STICKERS = path.join(ROOT, 'public', 'stickers');
const RAW = path.join(ROOT, 'raw-surprise');
const OUT = path.join(ROOT, 'public', 'surprise');
const MANIFEST_CANDIDATES = [path.join(ROOT, 'src', 'lib', 'surpriseMedia.json'), path.join(ROOT, 'lib', 'surpriseMedia.json')];

const kb = (n) => (n / 1024).toFixed(0) + ' КБ';
const exists = (p) => fs.access(p).then(() => true, () => false);

async function optimizeStickers() {
  if (!(await exists(STICKERS))) return console.log('public/stickers не найдена, пропускаю');
  const files = (await fs.readdir(STICKERS)).filter((f) => /\.png$/i.test(f));
  let before = 0;
  let after = 0;
  for (const f of files) {
    const p = path.join(STICKERS, f);
    const src = await fs.readFile(p);
    const out = await sharp(src)
      .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
      .png({ palette: true, quality: 82, compressionLevel: 9, effort: 8 })
      .toBuffer();
    before += src.length;
    if (out.length < src.length) {
      await fs.writeFile(p, out);
      after += out.length;
      console.log(`  ${f}: ${kb(src.length)} → ${kb(out.length)}`);
    } else {
      after += src.length;
      console.log(`  ${f}: уже оптимален (${kb(src.length)})`);
    }
  }
  console.log(`Стикеры: ${kb(before)} → ${kb(after)}`);
}

async function convertRaw() {
  if (!(await exists(RAW))) return console.log('raw-surprise/ нет: положи туда картинки, если хочешь свои мемы');
  await fs.mkdir(OUT, { recursive: true });
  const files = (await fs.readdir(RAW)).filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f)).sort();
  const manifest = [];
  for (const f of files) {
    const name = path.basename(f, path.extname(f)).replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'img';
    const file = `${name}.webp`;
    const src = await fs.readFile(path.join(RAW, f));
    const animated = /\.(gif|webp)$/i.test(f);
    const out = await sharp(src, { animated })
      .rotate()
      .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 76, effort: 5 })
      .toBuffer();
    await fs.writeFile(path.join(OUT, file), out);
    manifest.push({ file, label: name.replace(/[-_]+/g, ' ') });
    console.log(`  ${f}: ${kb(src.length)} → ${file} ${kb(out.length)}`);
  }
  let target = MANIFEST_CANDIDATES.find((p) => existsSync(p));
  if (!target) target = MANIFEST_CANDIDATES[0];
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Манифест: ${path.relative(ROOT, target)} (${manifest.length} шт.)`);
}

import { existsSync } from 'node:fs';
await optimizeStickers();
await convertRaw();