import type { Acts, ActorId, Beat, CM, Fx, SceneId } from '../types';

export const say = (text: string, o: { who?: string; acts?: Acts; fx?: Fx; focus?: ActorId } = {}): Beat => ({ t: 'say', text, ...o });
export const talk = (who: string, text: string, o: { acts?: Acts; fx?: Fx; focus?: ActorId } = {}): Beat => ({ t: 'say', text, who, ...o });
export const scene = (id: SceneId, acts?: Acts, caption?: string, focus?: ActorId): Beat => ({ t: 'scene', id, acts, caption, focus });
export const act = (acts: Acts, o: { wait?: number; fx?: Fx; focus?: ActorId } = {}): Beat => ({ t: 'act', acts, ...o });
export const opt = (text: string, ...then: Beat[]) => ({ text, then });
export const ask = (text: string, options: Array<{ text: string; then: Beat[] }>, who?: string): Beat => ({ t: 'choice', text, who, options });
export const explore = (as: ActorId, goal: string, need: string[], o: { intro?: string; done?: string; torch?: boolean } = {}): Beat => ({ t: 'explore', as, goal, need, ...o });
export const game = (kind: 'timing' | 'tap' | 'rps' | 'football', title: string, hint: string, win: Beat[], lose: Beat[], o: { zone?: number; time?: number } = {}): Beat => ({ t: 'game', kind, title, hint, win, lose, ...o });
export const chat = (title: string, sub: string, avatar: string, msgs: CM[]): Beat => ({ t: 'chat', title, sub, avatar, msgs });
export const m = (from: 'me' | 'him' | 'cam' | 'her' | 'sys' | 'sis', text: string): CM => ({ from, text });
export const q = (...options: Array<{ text: string; then?: CM[] }>): CM => ({ ask: options });
export const end = (): Beat => ({ t: 'end' });
