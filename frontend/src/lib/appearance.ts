/**
 * 화면 설정(강조색·화면 모드·글자 크기). 계정에 저장하고(PUT /users/me/settings),
 * 이 브라우저에도 복사해 두어 로그인 화면과 첫 화면이 깜빡이지 않게 한다(app/layout.tsx의 인라인 스크립트).
 * 실제 색은 app/appearance.css가 <html>의 data-* 속성으로 고른다. 허용 값은 백엔드 users/user-settings.ts와 같다.
 */
export const accentColors = [
  { value: "blue", label: "파랑", swatch: "bg-blue-600" },
  { value: "violet", label: "보라", swatch: "bg-violet-600" },
  { value: "green", label: "초록", swatch: "bg-emerald-700" },
  { value: "orange", label: "주황", swatch: "bg-orange-700" },
  { value: "pink", label: "분홍", swatch: "bg-pink-700" },
  { value: "teal", label: "청록", swatch: "bg-teal-700" },
] as const;
export const colorModes = [
  { value: "light", label: "라이트" },
  { value: "dark", label: "다크" },
  { value: "system", label: "시스템 설정" },
] as const;
export const fontSizes = [
  { value: "small", label: "작게" },
  { value: "medium", label: "보통" },
  { value: "large", label: "크게" },
] as const;
export const weekStarts = [
  { value: "sunday", label: "일요일" },
  { value: "monday", label: "월요일" },
] as const;

export type Appearance = {
  accentColor: (typeof accentColors)[number]["value"];
  colorMode: (typeof colorModes)[number]["value"];
  fontSize: (typeof fontSizes)[number]["value"];
  /** 캘린더 한 주의 첫 요일. 화면 속성이 아니라 캘린더가 직접 읽는다. */
  weekStart: (typeof weekStarts)[number]["value"];
};

export const defaultAppearance: Appearance = {
  accentColor: "blue",
  colorMode: "system",
  fontSize: "medium",
  weekStart: "sunday",
};

export const APPEARANCE_STORAGE_KEY = "moa-appearance";
const DARK_QUERY = "(prefers-color-scheme: dark)";

/** 첫 화면을 그리기 전에 실행하는 스크립트. applyAppearance와 같은 일을 한다. */
export const appearanceBootScript = `(function(){try{var a=JSON.parse(localStorage.getItem(${JSON.stringify(APPEARANCE_STORAGE_KEY)})||"{}");var d=document.documentElement;var m=a.colorMode||"system";d.dataset.accent=a.accentColor||"blue";d.dataset.fontSize=a.fontSize||"medium";d.dataset.colorMode=m;d.dataset.theme=m==="dark"||(m==="system"&&matchMedia(${JSON.stringify(DARK_QUERY)}).matches)?"dark":"light"}catch(e){}})()`;

function resolvedTheme(mode: Appearance["colorMode"]) {
  if (mode !== "system") return mode;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/** 설정을 화면에 바로 적용하고 이 브라우저에 기억한다. */
export function applyAppearance(appearance: Appearance) {
  const root = document.documentElement;
  root.dataset.accent = appearance.accentColor;
  root.dataset.fontSize = appearance.fontSize;
  root.dataset.colorMode = appearance.colorMode;
  root.dataset.theme = resolvedTheme(appearance.colorMode);
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    // 저장소를 쓸 수 없어도 화면 적용은 유지한다.
  }
}

/** 탈퇴 뒤에는 기본 화면으로 돌린다. */
export function resetAppearance() {
  applyAppearance(defaultAppearance);
  try {
    localStorage.removeItem(APPEARANCE_STORAGE_KEY);
  } catch {
    // 무시한다.
  }
}

/** "시스템 설정"을 고른 동안 운영체제의 라이트·다크 전환을 따라간다. 해제 함수를 돌려준다. */
export function followSystemTheme() {
  const query = window.matchMedia(DARK_QUERY);
  const update = () => {
    const root = document.documentElement;
    if ((root.dataset.colorMode ?? "system") === "system")
      root.dataset.theme = query.matches ? "dark" : "light";
  };
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}
