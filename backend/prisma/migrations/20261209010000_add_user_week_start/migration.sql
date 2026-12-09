-- 캘린더 주 시작 요일 설정
ALTER TABLE "users" ADD COLUMN "week_start" VARCHAR(10) NOT NULL DEFAULT 'sunday';
