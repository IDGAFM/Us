// Загрузка картинок с Backblaze (presigned URL) для canvas и обычных <img>.
//
// Почему была ошибка «No 'Access-Control-Allow-Origin'»: тот же URL уже лежит в кэше браузера
// после обычного <img> (без CORS-заголовков), а холст просит его с crossOrigin='anonymous'.
// Браузер отдаёт кэшированный ответ без заголовка ACAO и блокирует его.
// Решение: брать файл через fetch с cache:'no-store' и отдавать холсту blob: URL того же происхождения.

const blobCache = new Map<string, string>();
const MAX_CACHE = 24;

const isLocal = (u: string) => u.startsWith('data:') || u.startsWith('blob:') || u.startsWith('/');

export async function corsBlobUrl(url: string): Promise<string> {
  if (isLocal(url)) return url;
  const hit = blobCache.get(url);
  if (hit) return hit;

  let res: Response;
  try {
    res = await fetch(url, { mode: 'cors', cache: 'no-store', credentials: 'omit' });
  } catch (e) {
    throw new Error(
      'Не удалось загрузить картинку: хранилище не отдало CORS-заголовок. ' +
        'Проверь origin в правилах бакета (см. cors.json) или ссылку на файл.'
    );
  }
  if (!res.ok) throw new Error(`Хранилище вернуло ${res.status}`);

  const objectUrl = URL.createObjectURL(await res.blob());
  blobCache.set(url, objectUrl);
  if (blobCache.size > MAX_CACHE) {
    const oldest = blobCache.keys().next().value as string;
    URL.revokeObjectURL(blobCache.get(oldest)!);
    blobCache.delete(oldest);
  }
  return objectUrl;
}

/** Картинка, которую можно рисовать на canvas и сохранять (toBlob/toDataURL), без «tainted canvas». */
export async function loadCanvasImage(url: string): Promise<HTMLImageElement> {
  const src = await corsBlobUrl(url);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Картинка не открылась'));
    img.src = src;
  });
}
