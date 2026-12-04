const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s);
};
const unb64 = (s: string) => {
  const r = atob(s);
  const u = new Uint8Array(r.length);
  for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i);
  return u;
};

export const newSalt = () => b64(crypto.getRandomValues(new Uint8Array(16)));

export async function deriveKey(pass: string, salt: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: unb64(salt), iterations: 600_000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function seal(key: CryptoKey, data: BufferSource): Promise<Blob> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  return new Blob([iv, ct], { type: 'application/octet-stream' });
}

async function open(key: CryptoKey, buf: ArrayBuffer): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(buf.slice(0, 12)) }, key, buf.slice(12));
}

// файл + mime внутри шифртекста: [1 байт длина mime][mime][данные]
export async function sealFile(key: CryptoKey, file: Blob, mime: string): Promise<Blob> {
  const m = enc.encode(mime);
  const plain = await new Blob([new Uint8Array([m.length]), m, file]).arrayBuffer();
  return seal(key, plain);
}

export async function openFile(key: CryptoKey, buf: ArrayBuffer): Promise<Blob> {
  const plain = new Uint8Array(await open(key, buf));
  const n = plain[0];
  const mime = dec.decode(plain.slice(1, 1 + n));
  return new Blob([plain.slice(1 + n)], { type: mime });
}

export async function makeCheck(key: CryptoKey): Promise<string> {
  const b = await seal(key, enc.encode('vault-ok'));
  return b64(new Uint8Array(await b.arrayBuffer()));
}

export async function verify(key: CryptoKey, check: string): Promise<boolean> {
  try {
    return dec.decode(await open(key, unb64(check).buffer as ArrayBuffer)) === 'vault-ok';
  } catch {
    return false;
  }
}

