// Запуск из корня проекта:  node optimize-assets.mjs
//
// Что делает:
//  - делает бэкап public/assets -> assets_backup и public/stickers -> stickers_backup (один раз)
//  - mp3/m4a/...  -> mp3 128 kbps, БЕЗ встроенной обложки
//  - обложки      -> jpg, максимум 512 px по длинной стороне
//  - *.mp4        -> 480p, без звука, faststart
//  - стикеры      -> webp (через sharp) или лёгкий 8-бит RGBA png (через ffmpeg), до 360 px
//  - обновляет lib/playlist.json и app/album/booth/types.ts
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ASSETS = path.join(ROOT, 'public', 'assets');
const STICKERS = path.join(ROOT, 'public', 'stickers');
const LIST = path.join(ROOT, 'lib', 'playlist.json');
const BOOTH_TYPES = path.join(ROOT, 'app', 'album', 'booth', 'types.ts');
const BACKUP = path.join(ROOT, 'assets_backup');
const STICKERS_BACKUP = path.join(ROOT, 'stickers_backup');

const mb = (n) => (n / 1024 / 1024).toFixed(2) + ' МБ';
const isUrl = (s) => /^(https?:|blob:|data:)/i.test(s);

function ff(args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'pipe' });
}

try {
  execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
} catch {
  console.error('ffmpeg не найден. Установи его и запусти снова.');
  process.exit(1);
}
if (!fs.existsSync(ASSETS)) {
  console.error('Не нашёл ' + ASSETS + ' — запускай из корня проекта.');
  process.exit(1);
}

if (!fs.existsSync(BACKUP)) {
  fs.cpSync(ASSETS, BACKUP, { recursive: true });
  console.log('Бэкап: ' + BACKUP);
}

const stats = { before: 0, after: 0 };
const done = new Map();

function process_(rel, kind) {
  if (done.has(rel + kind)) return done.get(rel + kind);
  const src = path.join(ASSETS, rel);
  if (!fs.existsSync(src)) {
    console.warn('  нет файла: ' + rel);
    done.set(rel + kind, rel);
    return rel;
  }
  const dir = path.dirname(rel);
  const base = path.basename(rel, path.extname(rel));
  const outExt = kind === 'audio' ? '.mp3' : kind === 'cover' ? '.jpg' : '.mp4';
  const outRel = path.join(dir, base + outExt);
  const out = path.join(ASSETS, outRel);
  const tmp = path.join(ASSETS, dir, '.tmp-' + base + outExt);
  const oldSize = fs.statSync(src).size;

  try {
    if (kind === 'audio') {
      ff(['-i', src, '-vn', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', tmp]);
    } else if (kind === 'cover') {
      ff(['-i', src, '-vf', "scale='min(512,iw)':'min(512,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2", '-q:v', '5', '-frames:v', '1', tmp]);
    } else {
      ff([
        '-i', src,
        '-vf', "scale=-2:'min(480,ih)',fps=24",
        '-an', '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p',
        '-crf', '28', '-preset', 'slow', '-movflags', '+faststart', tmp,
      ]);
    }
  } catch {
    console.warn('  не удалось перекодировать: ' + rel);
    fs.rmSync(tmp, { force: true });
    done.set(rel + kind, rel);
    return rel;
  }

  const newSize = fs.statSync(tmp).size;
  stats.before += oldSize;
  if (newSize < oldSize || outRel !== rel) {
    fs.renameSync(tmp, out);
    stats.after += newSize;
    console.log(`  ${rel}  ${mb(oldSize)} -> ${mb(newSize)}${outRel !== rel ? '  (теперь ' + outRel + ')' : ''}`);
    done.set(rel + kind, outRel);
    return outRel;
  }
  fs.rmSync(tmp, { force: true });
  stats.after += oldSize;
  console.log(`  ${rel}  уже лёгкий (${mb(oldSize)}), пропускаю`);
  done.set(rel + kind, rel);
  return rel;
}

// ---- плейлист ----
if (fs.existsSync(LIST)) {
  const list = JSON.parse(fs.readFileSync(LIST, 'utf8'));
  console.log('Треки и обложки:');
  for (const t of list) {
    if (t.file && !isUrl(t.file)) t.file = process_(t.file, 'audio');
    if (t.cover && !isUrl(t.cover)) t.cover = process_(t.cover, 'cover');
  }
  fs.writeFileSync(LIST, JSON.stringify(list, null, 2) + '\n');
  console.log('Обновил lib/playlist.json');
}

// ---- видео ----
const videos = fs.readdirSync(ASSETS).filter((f) => /\.mp4$/i.test(f));
if (videos.length) console.log('Видео:');
for (const v of videos) process_(v, 'video');

// ---- стикеры ----
if (fs.existsSync(STICKERS)) {
  let sharp = null;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    /* sharp не установлен — используем квантование PNG через ffmpeg */
  }

  const pngs = fs.readdirSync(STICKERS).filter((f) => /\.png$/i.test(f));
  if (pngs.length) {
    if (!fs.existsSync(STICKERS_BACKUP)) {
      fs.cpSync(STICKERS, STICKERS_BACKUP, { recursive: true });
      console.log('Бэкап стикеров: ' + STICKERS_BACKUP);
    }
    console.log(`Стикеры (${sharp ? 'sharp → WebP' : 'ffmpeg → PNG8'}):`);
    let sBefore = 0;
    let sAfter = 0;

    for (const file of pngs) {
      const src = path.join(STICKERS, file);
      const base = path.basename(file, path.extname(file));
      const oldSize = fs.statSync(src).size;
      sBefore += oldSize;

      if (sharp) {
        try {
          const out = path.join(STICKERS, base + '.webp');
          const outBuf = await sharp(fs.readFileSync(src))
            .resize({ width: 360, height: 360, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 82, alphaQuality: 90, effort: 6 })
            .toBuffer();
          if (outBuf.length < oldSize) {
            fs.writeFileSync(out, outBuf);
            fs.rmSync(src, { force: true });
            sAfter += outBuf.length;
          } else {
            sAfter += oldSize;
          }
        } catch {
          console.warn('  не удалось сжать стикер: ' + file);
          sAfter += oldSize;
        }
      } else {
        const tmp = path.join(STICKERS, '.tmp-' + base + '.png');
        try {
          ff([
            '-i', src,
            '-vf', "scale='min(360,iw)':'min(360,ih)':force_original_aspect_ratio=decrease,split[s0][s1];[s0]palettegen=max_colors=128:reserve_transparent=1[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3",
            '-frames:v', '1', '-compression_level', '9',
            tmp,
          ]);
          const newSize = fs.statSync(tmp).size;
          if (newSize < oldSize) {
            fs.renameSync(tmp, src);
            sAfter += newSize;
          } else {
            fs.rmSync(tmp, { force: true });
            sAfter += oldSize;
          }
        } catch {
          console.warn('  не удалось сжать стикер: ' + file);
          fs.rmSync(tmp, { force: true });
          sAfter += oldSize;
        }
      }
    }
    stats.before += sBefore;
    stats.after += sAfter;
    console.log(`  всего стикеров (${pngs.length} шт.): ${mb(sBefore)} -> ${mb(sAfter)}`);
  }

  // Автообновление STICKER_PACK и расширения в app/album/booth/types.ts
  if (fs.existsSync(BOOTH_TYPES)) {
    let ts = fs.readFileSync(BOOTH_TYPES, 'utf8');
    const labels = new Map();
    for (const m of ts.matchAll(/\{\s*id:\s*'([^']+)',\s*label:\s*'([^']+)'\s*\}/g)) {
      labels.set(m[1], m[2]);
    }
    const files = fs.readdirSync(STICKERS).filter((f) => /\.(webp|png)$/i.test(f));
    const hasWebp = files.some((f) => /\.webp$/i.test(f));
    const ext = hasWebp ? 'webp' : 'png';
    const ids = Array.from(new Set(files.map((f) => path.basename(f, path.extname(f))))).sort((a, b) => {
      const aKnown = labels.has(a) ? 0 : 1;
      const bKnown = labels.has(b) ? 0 : 1;
      return aKnown - bKnown || a.localeCompare(b, undefined, { numeric: true });
    });

    if (ids.length) {
      let idx = 1;
      const lines = ids.map((id) => {
        const label = labels.get(id) || `Стикер ${idx++}`;
        return `  { id: '${id}', label: '${label}' },`;
      });
      ts = ts.replace(
        /export const STICKER_PACK:\s*\{[^}]+\}\[\]\s*=\s*\[[\s\S]*?\];/,
        `export const STICKER_PACK: { id: string; label: string }[] = [\n${lines.join('\n')}\n];`
      );
      ts = ts.replace(/\/stickers\/\$\{id\}\.(png|webp)/g, `/stickers/\${id}.${ext}`);
      fs.writeFileSync(BOOTH_TYPES, ts);
      console.log(`Обновил app/album/booth/types.ts (${ids.length} стикеров, формат .${ext})`);
    }
  }
}

console.log(`\nИтого: ${mb(stats.before)} -> ${mb(stats.after)}`);