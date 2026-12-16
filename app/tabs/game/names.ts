/** Имена героев. Меняй здесь. */
export const NAMES: Record<string, string> = {
  me: 'Лаура',
  him: 'Он',
  her: 'Лаура',
  cam: 'Камилла',
  sis: 'Сестра',
  clerk: 'Продавщица',
  g1: 'Друг',
  g2: 'Друг',
  g3: 'Друг',
  hsis: 'Его сестра',
};
export const nameColor = (who?: string) =>
  who === 'me' ? '#ff8aa6' : who === 'him' ? '#9fb0ff' : who === 'cam' ? '#8ad0c0' : who === 'sis' ? '#f3d36b' : '#ffd27a';
