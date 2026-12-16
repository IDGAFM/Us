export type Photo = { id: string; path: string; kind: string; caption: string | null; author: string; created_at: string; url?: string };
export type Mood = { id: string; emoji: string | null; body: string; author: string; created_at: string };
export type Song = { id: string; url: string; title: string | null; note: string | null; author: string; cover?: string | null; resolvedUrl?: string; resolvedCover?: string };export type Playlist = { id: string; name: string; tracks: string[]; cover?: string };
export type Tab = 'home' | 'album' | 'music' | 'mood' | 'cycle' | 'draw' | 'pet' | 'game';
export type PhotoReaction = {
  emoji: string;
  note?: string;
  voicePath?: string;
  voiceDur?: number;
};
export type PhotoReactions = Record<string, PhotoReaction>;

export type VibeEntry = {
  battery: number;
  mode: string;
  updatedAt: string;
  photoPath?: string;
  videoPath?: string;
  caption?: string;
  voicePath?: string;
  voiceDur?: number;
};
export type VibeMap = Record<string, VibeEntry>;

export type SongRating = { hearts: number; tag?: string };
export type SongRatingsMap = Record<string, Record<string, SongRating>>;