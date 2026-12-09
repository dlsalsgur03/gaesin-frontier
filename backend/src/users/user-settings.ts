/** 화면 설정에 허용하는 값. 프론트엔드 `lib/appearance.ts`와 같아야 한다. */
export const ACCENT_COLORS = [
  'blue',
  'violet',
  'green',
  'orange',
  'pink',
  'teal',
] as const;
/** 각 목록의 첫 값이 기본값이다(DB 값이 목록에 없을 때도 이 값으로 돌려준다). */
export const COLOR_MODES = ['system', 'light', 'dark'] as const;
export const FONT_SIZES = ['medium', 'small', 'large'] as const;
export const WEEK_STARTS = ['sunday', 'monday'] as const;

export type UserSettings = {
  accentColor: (typeof ACCENT_COLORS)[number];
  colorMode: (typeof COLOR_MODES)[number];
  fontSize: (typeof FONT_SIZES)[number];
  weekStart: (typeof WEEK_STARTS)[number];
};

export const settingsSelect = {
  accentColor: true,
  colorMode: true,
  fontSize: true,
  weekStart: true,
} as const;

export function toSettings(row: {
  accentColor: string;
  colorMode: string;
  fontSize: string;
  weekStart: string;
}): UserSettings {
  const pick = <T extends string>(list: readonly T[], value: string) =>
    (list as readonly string[]).includes(value) ? (value as T) : list[0];
  return {
    accentColor: pick(ACCENT_COLORS, row.accentColor),
    colorMode: pick(COLOR_MODES, row.colorMode),
    fontSize: pick(FONT_SIZES, row.fontSize),
    weekStart: pick(WEEK_STARTS, row.weekStart),
  };
}
