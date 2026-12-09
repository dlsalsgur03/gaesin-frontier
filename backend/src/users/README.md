# 내 계정 API (설정·닉네임·비밀번호·회원 탈퇴)

모든 요청은 로그인 쿠키 인증이 필요하다. 대상은 항상 JWT의 사용자 본인이며 경로나 본문으로 사용자를 받지 않는다.

- `GET /auth/me`: 사용자 정보에 화면 설정 `settings`를 함께 준다.
- `PUT /users/me/settings`: 화면 설정 전체 수정 (200, `{ settings }`).
- `PUT /users/me`: 닉네임 변경 (200, `{ user }`). 공백 제거 후 2~50자.
- `PUT /users/me/password`: 비밀번호 변경 (200, `{ message }`). 본문 `{ currentPassword, newPassword }`.
- `DELETE /users/me`: 회원 탈퇴 (200, `{ message }`). 본문 `{ password }`. 성공하면 로그인 쿠키를 지운다.

```json
{ "accentColor": "blue", "colorMode": "system", "fontSize": "medium", "weekStart": "sunday" }
```

| 필드          | 값                                                  | 기본값   |
| ------------- | --------------------------------------------------- | -------- |
| `accentColor` | `blue`, `violet`, `green`, `orange`, `pink`, `teal` | `blue`   |
| `colorMode`   | `light`, `dark`, `system`(운영체제 설정을 따름)     | `system` |
| `fontSize`    | `small`, `medium`, `large`                          | `medium` |
| `weekStart`   | `sunday`, `monday`(캘린더 한 주의 첫 요일)          | `sunday` |

네 값을 모두 보내야 하며 다른 값은 400이다. 허용 값은 `user-settings.ts`, 프론트 `lib/appearance.ts`와 같다.
설정·닉네임을 바꾸면 본인의 모든 연결에 `account:changed`를, 닉네임은 소속 팀마다 `team:changed`(`team`·`assignments`·`files`)도 보낸다.

## 비밀번호 변경

- 현재 비밀번호가 틀리면 403(401은 프론트가 로그아웃으로 처리하므로 쓰지 않는다), 새 비밀번호가 8~128자가 아니거나 현재와 같으면 400.
- Argon2id로 다시 해시하고 `users.password_changed_at`에 변경 시각(초 단위로 자름)을 적는다.
  `JwtAuthGuard`와 소켓 인증(`auth/session.ts`의 `isActiveSession`)은 토큰 발급 시각(`iat`)이 이보다 이르면 401로 막는다.
  그래서 다른 탭·기기에 남은 로그인은 바로 끊긴다.
- 요청한 브라우저에는 로그인과 같은 규칙으로 새 토큰 쿠키를 내려 로그인을 유지한다.
  커밋 뒤 그 사용자의 소켓 연결을 모두 끊으며, 이 브라우저는 `/auth/me` 확인 뒤 새 쿠키로 다시 연결한다.
- 현재 비밀번호 대입을 막기 위해 사용자당 10분에 5번까지 시도할 수 있다(입력 오류도 센다, 넘으면 10분 동안 429).

## 회원 탈퇴

팀원이 보던 기록은 남기고 계정을 익명으로 바꾼다(2026-12-09 사용자 결정).

- 비밀번호가 틀리면 403, 소유한 팀이 있으면 400(팀 이름 안내). 소유권을 넘기거나 팀을 삭제한 뒤 탈퇴한다.
- 한 트랜잭션에서 개인 과제와 첨부를 지우고(실제 파일은 커밋 뒤), 모든 팀에서 빠지며, 맡은 할 일은 미배정으로 바꾼다.
- 계정 행은 지우지 않는다. 이메일은 `deleted-{id}@deleted.invalid`, 닉네임은 "탈퇴한 사용자"로 바꾸고 `deletedAt`을 채운다.
  팀에 보낸 메시지와 올린 파일은 그대로 남아 "탈퇴한 사용자"로 보인다. 같은 이메일로 다시 가입할 수 있다.
- 탈퇴한 계정은 로그인할 수 없고, 남은 토큰(다른 탭·기기, 최대 1시간)도 `JwtAuthGuard`와 소켓 인증이 `deletedAt`을 확인해 401로 막는다.
  커밋 뒤 소속 팀에 `team:removed`·`team:changed`를 보내고 그 사용자의 소켓 연결을 모두 끊는다.
- 비밀번호 대입을 막기 위해 사용자당 10분에 5번까지 시도할 수 있다(넘으면 10분 동안 429).

검증: backend에서 `npm run test:users`를 실행한다(설정·닉네임·탈퇴·비밀번호 변경·시도 횟수 제한 7개).
