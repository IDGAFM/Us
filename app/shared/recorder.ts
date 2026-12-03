export type RecordedMedia = {
  blob: Blob;
  ext: string;
  mimeType: string;
  duration: number;
};

export function formatSec(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function pickAudioMime(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === 'undefined') return { mimeType: '', ext: 'webm' };
  const candidates = [
    { mimeType: 'audio/mp4', ext: 'mp4' },
    { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
    { mimeType: 'audio/webm', ext: 'webm' },
    { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: '', ext: 'webm' };
}

function pickVideoMime(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === 'undefined') return { mimeType: '', ext: 'webm' };
  const candidates = [
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: '', ext: 'webm' };
}

function resolveExtFromMime(mime: string, fallback: string) {
  if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) return 'mp4';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('webm')) return 'webm';
  return fallback;
}

export async function startVoiceRecorder(
  maxSec: number,
  onTick: (elapsedSec: number) => void,
  onAutoStop?: (res: RecordedMedia | null) => void
) {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('Браузер не поддерживает запись голоса');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
    video: false,
  });

  const picked = pickAudioMime();
  const options: MediaRecorderOptions = { audioBitsPerSecond: 32_000 };
  if (picked.mimeType) options.mimeType = picked.mimeType;

  const rec = new MediaRecorder(stream, options);
  const chunks: BlobPart[] = [];
  const startedAt = Date.now();
  let finished = false;
  let resolveStop!: (val: RecordedMedia | null) => void;
  const donePromise = new Promise<RecordedMedia | null>((res) => {
    resolveStop = res;
  });

  const cleanup = () => {
    clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
  };

  rec.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  rec.onstop = () => {
    cleanup();
    const duration = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    const actualMime = rec.mimeType || picked.mimeType || 'audio/webm';
    const ext = resolveExtFromMime(actualMime, picked.ext);
    const blob = new Blob(chunks, { type: actualMime });
    const result = blob.size > 200 ? { blob, ext, mimeType: actualMime, duration } : null;
    resolveStop(result);
    if (onAutoStop) onAutoStop(result);
  };

  rec.onerror = () => {
    cleanup();
    resolveStop(null);
  };

  const timer = setInterval(() => {
    const elapsed = (Date.now() - startedAt) / 1000;
    onTick(elapsed);
    if (elapsed >= maxSec && !finished) {
      finished = true;
      if (rec.state === 'recording') rec.stop();
    }
  }, 150);

  rec.start(250);

  return {
    stop: () => {
      if (!finished) {
        finished = true;
        if (rec.state === 'recording') rec.stop();
        else cleanup();
      }
      return donePromise;
    },
    cancel: () => {
      finished = true;
      chunks.length = 0;
      onAutoStop = undefined;
      if (rec.state === 'recording') rec.stop();
      else cleanup();
    },
  };
}

export async function startCircleRecorder(
  canvas: HTMLCanvasElement,
  maxSec: number,
  onTick: (elapsedSec: number) => void,
  onAutoStop?: (res: RecordedMedia | null) => void
) {
  if (!canvas.captureStream || typeof MediaRecorder === 'undefined') {
    throw new Error('Браузер не поддерживает запись видео-кружочков');
  }

  let audioStream: MediaStream | null = null;
  try {
    audioStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: false,
    });
  } catch {
    audioStream = null;
  }

  const videoStream = canvas.captureStream(24);
  const combined = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...(audioStream ? audioStream.getAudioTracks() : []),
  ]);

  const picked = pickVideoMime();
  const options: MediaRecorderOptions = {
    videoBitsPerSecond: 420_000,
    audioBitsPerSecond: 32_000,
  };
  if (picked.mimeType) options.mimeType = picked.mimeType;

  const rec = new MediaRecorder(combined, options);
  const chunks: BlobPart[] = [];
  const startedAt = Date.now();
  let finished = false;
  let resolveStop!: (val: RecordedMedia | null) => void;
  const donePromise = new Promise<RecordedMedia | null>((res) => {
    resolveStop = res;
  });

  const cleanup = () => {
    clearInterval(timer);
    videoStream.getTracks().forEach((t) => t.stop());
    audioStream?.getTracks().forEach((t) => t.stop());
  };

  rec.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  rec.onstop = () => {
    cleanup();
    const duration = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    const actualMime = rec.mimeType || picked.mimeType || 'video/webm';
    const ext = resolveExtFromMime(actualMime, picked.ext);
    const blob = new Blob(chunks, { type: actualMime });
    const result = blob.size > 500 ? { blob, ext, mimeType: actualMime, duration } : null;
    resolveStop(result);
    if (onAutoStop) onAutoStop(result);
  };

  rec.onerror = () => {
    cleanup();
    resolveStop(null);
  };

  const timer = setInterval(() => {
    const elapsed = (Date.now() - startedAt) / 1000;
    onTick(elapsed);
    if (elapsed >= maxSec && !finished) {
      finished = true;
      if (rec.state === 'recording') rec.stop();
    }
  }, 150);

  rec.start(250);

  return {
    stop: () => {
      if (!finished) {
        finished = true;
        if (rec.state === 'recording') rec.stop();
        else cleanup();
      }
      return donePromise;
    },
    cancel: () => {
      finished = true;
      chunks.length = 0;
      onAutoStop = undefined;
      if (rec.state === 'recording') rec.stop();
      else cleanup();
    },
  };
}