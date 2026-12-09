import type { Appearance } from "./appearance";

/** GET /auth/me의 사용자. settings는 계정에 저장된 화면 설정이다. */
export type User = {
  id: string;
  email: string;
  nickname: string;
  createdAt: string;
  settings: Appearance;
};
