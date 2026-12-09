import { Transform } from 'class-transformer';
import { IsIn, IsString, Length } from 'class-validator';
import {
  ACCENT_COLORS,
  COLOR_MODES,
  FONT_SIZES,
  WEEK_STARTS,
} from './user-settings';

export class UpdateProfileDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 50, { message: '닉네임은 2~50자로 입력해주세요.' })
  nickname!: string;
}

/** 화면 설정 전체 수정. 세 값을 모두 보낸다. */
export class UpdateSettingsDto {
  @IsIn(ACCENT_COLORS, { message: '지원하지 않는 강조색입니다.' })
  accentColor!: (typeof ACCENT_COLORS)[number];

  @IsIn(COLOR_MODES, {
    message: '화면 모드는 light, dark, system 중 하나입니다.',
  })
  colorMode!: (typeof COLOR_MODES)[number];

  @IsIn(FONT_SIZES, {
    message: '글자 크기는 small, medium, large 중 하나입니다.',
  })
  fontSize!: (typeof FONT_SIZES)[number];

  @IsIn(WEEK_STARTS, {
    message: '주 시작 요일은 sunday, monday 중 하나입니다.',
  })
  weekStart!: (typeof WEEK_STARTS)[number];
}

export class DeleteAccountDto {
  @IsString({ message: '비밀번호를 입력해주세요.' })
  @Length(1, 128, { message: '비밀번호를 입력해주세요.' })
  password!: string;
}

export class ChangePasswordDto {
  @IsString({ message: '현재 비밀번호를 입력해주세요.' })
  @Length(1, 128, { message: '현재 비밀번호를 입력해주세요.' })
  currentPassword!: string;

  @IsString()
  @Length(8, 128, { message: '새 비밀번호는 8~128자로 입력해주세요.' })
  newPassword!: string;
}
