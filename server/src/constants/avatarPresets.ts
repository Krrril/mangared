/*
  Готовые аватары: свои SVG-картинки лежат на фронтенде в public/avatars/presets/<id>.svg.
  В профиле автора сохраняется путь вида /avatars/presets/cat.svg (не полный адрес),
  поэтому проверка пропускает только пути из этого списка. Список тот же, что в
  src/constants/avatarPresets.ts на фронтенде.
*/
export const AVATAR_PRESET_IDS = ['cat', 'fox', 'panda', 'bear', 'rabbit', 'owl', 'robot', 'ghost', 'frog', 'dragon', 'slime', 'astro'] as const

export function isAvatarPresetPath(v: unknown): boolean {
  if (typeof v !== 'string') return false
  const m = /^\/avatars\/presets\/([a-z]+)\.svg$/.exec(v)
  return !!m && (AVATAR_PRESET_IDS as readonly string[]).includes(m[1])
}
