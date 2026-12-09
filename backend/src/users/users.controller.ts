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
import { allAccessTokenCookies } from '../auth/access-token';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { AccountDeleteRateLimitGuard } from '../rate-limit/rate-limit';
import {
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
