-- 화면 설정(강조색·화면 모드·글자 크기)과 회원 탈퇴 시각
ALTER TABLE "users"
ADD COLUMN "accent_color" VARCHAR(20) NOT NULL DEFAULT 'blue',
ADD COLUMN "color_mode" VARCHAR(10) NOT NULL DEFAULT 'system',
ADD COLUMN "font_size" VARCHAR(10) NOT NULL DEFAULT 'medium',
ADD COLUMN "deleted_at" TIMESTAMP(3);
