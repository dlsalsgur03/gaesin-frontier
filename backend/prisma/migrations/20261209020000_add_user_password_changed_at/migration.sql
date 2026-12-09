-- 비밀번호 변경 시 다른 기기의 로그인 토큰을 무효화하기 위한 시각
ALTER TABLE "users" ADD COLUMN "password_changed_at" TIMESTAMP(3);
