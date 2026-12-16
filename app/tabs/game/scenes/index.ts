import type { SceneDef, SceneId } from '../types';
import { home, homeNight } from './home';
import { field } from './field';
import { entrance } from './entrance';
import { street } from './street';
import { shop } from './shop';
import { yard } from './yard';
import { path } from './path';
import { room } from './room';
import { kirovsk } from './kirovsk';
import { grey } from './grey';
import { bedroom } from './bedroom';
import { cafe } from './cafe';

export const SCENES: Record<SceneId, SceneDef> = { home, homeNight, field, entrance, street, shop, yard, path, room, kirovsk, grey, bedroom, cafe };
