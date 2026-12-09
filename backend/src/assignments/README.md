# 개인 과제 API

모든 요청은 로그인 쿠키(`access_token`, 배포 주소에서는 `__Host-access_token`) 인증이 필요하다. 소유자는 JWT에서 결정하며
다른 사용자의 과제와 존재하지 않는 과제는 동일하게 404로 응답한다.

- `GET /assignments`: 본인 과제 전체 목록 (200, private/no-store). 날짜 없는 과제도 포함하며 최근 등록순(createdAt/id 내림차순).
- `POST /assignments`: 등록 (201)
- `GET /assignments/:id`: 상세 조회 (200, private/no-store)
- `PUT /assignments/:id`: 전체 수정 및 완료 상태 변경 (200)
- `DELETE /assignments/:id`: 삭제 (200). 첨부파일 기록과 실제 파일도 함께 지운다(`../files/README.md`).

등록·수정·삭제가 성공하면 본인의 모든 소켓 연결(`user:{id}`)에 `assignments:changed`(`{}`)를 보낸다(`../realtime/README.md`).

등록·수정 본문:

```json
{
  "title": "개인 과제",
  "description": "선택 설명",
  "startDate": "2026-09-30",
  "dueDate": "2026-10-02",
  "status": "TODO"
}
```

제목은 공백 제거 후 1~100자, 설명은 최대 10,000자이다. 설명 생략/빈 문자열은
설명 삭제로 처리한다. 날짜는 실재하는 YYYY-MM-DD 필수이며 시작일 ≤ 마감일이다.
UTC 자정으로 저장한다. 상태는 TODO(등록)/IN_PROGRESS(진행 중)/DONE(완료)만 허용한다. 추가 필드는 거부한다.
응답은 `{ "assignment": { "id": "문자열", ... } }` 형태이고 삭제 응답은 message이다.
AssignmentStatus enum에 IN_PROGRESS를 추가하는 마이그레이션이 필요하다. 기존 TODO/DONE 값은 유지한다.

캘린더의 개인 과제 등록 버튼과 개인 과제 클릭으로 편집 창을 연다.
저장 후 시작일이 있는 달로 이동하고 재조회한다. 팀 필터에서는 개인 필터로 전환한다.
삭제 전 확인 단계를 거치며, 요청 실패 시 입력값을 유지한다.

검증: backend에서 `npm run test:calendar`를 실행한다. 기존 캘린더 테스트와 함께
개인 과제 CRUD, 타인 접근 차단, 입력 검증, 캘린더 반영을 임시 PostgreSQL 스키마에서 검사한다.

개인 과제 탭은 전체 목록을 조회하고 전체/등록/진행 중/완료 필터를 화면에서 적용한다.
목록에서 기존 편집 창으로 등록·수정·삭제할 수 있으며 저장 후 목록을 재조회한다.
탭 전환 시 해당 화면을 새로 조회하고, 다른 탭·기기의 변경은 `assignments:changed`를 받아 지금 목록을 보인 채 다시 불러온다.
이 알림은 `npm run test:chat`에서 검사한다.
