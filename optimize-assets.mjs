// Запуск из корня проекта:  node optimize-assets.mjs
// Нужен ffmpeg (brew install ffmpeg / apt install ffmpeg).
//
// Что делает:
//  - делает бэкап public/assets -> assets_backup (один раз)
//  - mp3/m4a/...  -> mp3 128 kbps, БЕЗ встроенной обложки (она часто весит мегабайты)
//  - обложки      -> jpg, максимум 512 px по длинной стороне
//  - *.mp4        -> 480p, без звука, faststart (начинает играть сразу)
//  - обновляет lib/playlist.json, если имена файлов изменились
// Файл заменяется, только если стал меньше.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ASSETS = path.join(ROOT, 'public', 'assets');
const LIST = path.join(ROOT, 'lib', 'playlist.json');
const BACKUP = path.join(ROOT, 'assets_backup');

const mb = (n) => (n / 1024 / 1024).toFixed(2) + ' МБ';
const isUrl = (s) => /^(https?:|blob:|data:)/i.test(s);

function ff(args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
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
const done = new Map(); // исходное имя -> новое имя

// Перекодирует src (относительно ASSETS) и возвращает новое относительное имя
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

console.log(`\nИтого: ${mb(stats.before)} -> ${mb(stats.after)}`);
console.log('Старые файлы с прежними именами (если расширение сменилось) можно удалить после проверки.');
