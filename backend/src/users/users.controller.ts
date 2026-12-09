import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { accessTokenCookie, allAccessTokenCookies } from '../auth/access-token';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import {
  AccountDeleteRateLimitGuard,
  PasswordChangeRateLimitGuard,
} from '../rate-limit/rate-limit';
import {
  ChangePasswordDto,
  DeleteAccountDto,
  UpdateProfileDto,
  UpdateSettingsDto,
} from './user.dto';
import { UsersService } from './users.service';

@Controller('users/me')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly service: UsersService) {}

  @Put()
  updateProfile(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.service.updateProfile(req.userId, dto.nickname);
  }

  @Put('settings')
  updateSettings(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateSettingsDto,
  ) {
    return this.service.updateSettings(req.userId, {
      accentColor: dto.accentColor,
      colorMode: dto.colorMode,
      fontSize: dto.fontSize,
      weekStart: dto.weekStart,
    });
  }

  @Put('password')
  @UseGuards(PasswordChangeRateLimitGuard)
  async changePassword(
    @Req() req: AuthenticatedRequest,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { accessToken } = await this.service.changePassword(
      req.userId,
      dto.currentPassword,
      dto.newPassword,
    );
    // 로그인과 같은 규칙으로 새 토큰을 내려 이 브라우저는 로그인을 유지한다.
    const cookie = accessTokenCookie(req.headers.origin);
    response.cookie(cookie.name, accessToken, {
      ...cookie.options,
      maxAge: 60 * 60 * 1000,
    });
    return { message: '비밀번호를 변경했습니다.' };
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountDeleteRateLimitGuard)
  async remove(
    @Req() req: AuthenticatedRequest,
    @Body() dto: DeleteAccountDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.service.remove(req.userId, dto.password);
    for (const cookie of allAccessTokenCookies())
      response.clearCookie(cookie.name, cookie.options);
    return result;
  }
}
