/*
  Готовые аватары для профиля автора: свои SVG-картинки в public/avatars/presets.
  Сервер хранит путь /avatars/presets/<id>.svg (список id тот же, что в
  server/src/constants/avatarPresets.ts). Доступны всем, это не Premium.
*/
export const AVATAR_PRESET_IDS = ['cat', 'fox', 'panda', 'bear', 'rabbit', 'owl', 'robot', 'ghost', 'frog', 'dragon', 'slime', 'astro'] as const
export type AvatarPresetId = (typeof AVATAR_PRESET_IDS)[number]

export function avatarPresetUrl(id: AvatarPresetId): string {
  return `/avatars/presets/${id}.svg`
}
