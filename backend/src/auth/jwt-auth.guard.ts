import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { readAccessToken, verifyAccessToken } from './access-token';

export interface AuthenticatedRequest extends Request {
  userId: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    const token = readAccessToken(
      request.headers.cookie,
      request.headers.origin,
    );

    if (typeof token !== 'string' || !token) {
      throw new UnauthorizedException('로그인이 필요합니다.');
    }

    const verified = await verifyAccessToken(this.jwtService, token);
    if (!verified) {
      throw new UnauthorizedException(
        '인증 정보가 유효하지 않거나 만료되었습니다.',
      );
    }

    // 탈퇴한 계정은 토큰이 남아 있어도(다른 탭·기기, 최대 1시간) 받지 않는다.
    const active = await this.prisma.user.count({
      where: { id: BigInt(verified.userId), deletedAt: null },
    });
    if (!active) throw new UnauthorizedException('로그인이 필요합니다.');

    request.userId = verified.userId;
    return true;
  }
}
