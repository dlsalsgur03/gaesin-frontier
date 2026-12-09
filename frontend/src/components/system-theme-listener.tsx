"use client";

import { useEffect } from "react";
import { followSystemTheme } from "@/lib/appearance";

/** 화면 모드가 "시스템 설정"이면 운영체제의 라이트·다크 전환을 바로 따라간다. */
export default function SystemThemeListener() {
  useEffect(() => followSystemTheme(), []);
  return null;
}
