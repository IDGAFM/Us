

export type Photo = { id: string; path: string; kind: string; caption: string | null; author: string; created_at: string; url?: string };
export type Mood = { id: string; emoji: string | null; body: string; author: string; created_at: string };
export type Song = { id: string; url: string; title: string | null; note: string | null; author: string; resolvedUrl?: string };
export type Playlist = { id: string; name: string; tracks: string[]; cover?: string };
export type Tab = 'home' | 'album' | 'mood' | 'music';
