// Запуск: npm run import-old -- ../idkmblove-main   (путь к папке старого проекта)
import fs from 'node:fs';
import path from 'node:path';

const old = process.argv[2];
if (!old) { console.log('Укажи путь к старому проекту: npm run import-old -- ../idkmblove-main'); process.exit(1); }
const list = JSON.parse(fs.readFileSync('lib/playlist.json', 'utf8'));
const cp = (from, to) => {
  const dst = path.join('public/assets', to);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(old, from), dst);
};
let ok = 0;
for (const t of list) {
  try { cp(t.src, t.file); cp(t.coverSrc, t.cover); ok++; } catch { console.log('нет файла:', t.src); }
}
try { cp('assets/vid/vid.mp4', 'vid.mp4'); } catch { console.log('нет видео assets/vid/vid.mp4'); }
console.log(`готово: ${ok} из ${list.length} треков`);
