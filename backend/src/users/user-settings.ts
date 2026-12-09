/** 화면 설정에 허용하는 값. 프론트엔드 `lib/appearance.ts`와 같아야 한다. */
export const ACCENT_COLORS = [
  'blue',
  'violet',
  'green',
  'orange',
  'pink',
  'teal',
] as const;
export const COLOR_MODES = ['light', 'dark', 'system'] as const;
export const FONT_SIZES = ['small', 'medium', 'large'] as const;

export type UserSettings = {
  accentColor: (typeof ACCENT_COLORS)[number];
  colorMode: (typeof COLOR_MODES)[number];
  fontSize: (typeof FONT_SIZES)[number];
};

export const settingsSelect = {
  accentColor: true,
  colorMode: true,
  fontSize: true,
} as const;

/** DB 값이 목록에 없으면(직접 수정 등) 기본값으로 돌려준다. */
export function toSettings(row: {
  accentColor: string;
  colorMode: string;
  fontSize: string;
}): UserSettings {
  const pick = <T extends string>(list: readonly T[], value: string) =>
    (list as readonly string[]).includes(value) ? (value as T) : list[0];
  return {
    accentColor: pick(ACCENT_COLORS, row.accentColor),
    colorMode: (COLOR_MODES as readonly string[]).includes(row.colorMode)
      ? (row.colorMode as UserSettings['colorMode'])
      : 'system',
    fontSize: (FONT_SIZES as readonly string[]).includes(row.fontSize)
      ? (row.fontSize as UserSettings['fontSize'])
      : 'medium',
  };
}
