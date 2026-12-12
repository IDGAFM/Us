import { parsePet } from './logic';
import { type PetState } from './types';

/** Питомцы общие на пару: до трёх, каждый лежит в своём слоте settings. Первый слот — прежний `pet_state`. */
export const PET_KEYS = ['pet_state', 'pet_state_2', 'pet_state_3'] as const;
export const MAX_PETS = PET_KEYS.length;

export type Slots = (PetState | null)[];

export const parseSlots = (cfg: Record<string, string | undefined>): Slots => PET_KEYS.map((k) => parsePet(cfg[k]));

/** Только живые питомцы, в порядке слотов (с индексом слота) */
export const livePets = (slots: Slots) =>
  slots.flatMap((p, i) => (p ? [{ pet: p, slot: i }] : []));
