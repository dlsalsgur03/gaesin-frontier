import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { passwordChangedNow } from '../auth/session';
import { removeStoredFiles } from '../files/file-storage';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { settingsSelect, toSettings, type UserSettings } from './user-settings';

/** 탈퇴한 사용자가 남긴 메시지·파일에 보이는 이름. */
export const DELETED_USER_NICKNAME = '탈퇴한 사용자';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly jwtService: JwtService,
  ) {}

  async updateProfile(userId: string, nickname: string) {
    const id = BigInt(userId);
    const user = await this.prisma.user.update({
      where: { id },
      data: { nickname },
      select: { id: true, email: true, nickname: true, createdAt: true },
    });
    // 팀원 목록·할 일 담당자·파일 올린 사람 이름이 바뀐다.
    const memberships = await this.prisma.teamMember.findMany({
      where: { userId: id },
      select: { teamId: true },
    });
    for (const { teamId } of memberships)
      this.realtime.teamChanged(teamId, 'team', 'assignments', 'files');
    this.realtime.accountChanged(id);
    return { user: { ...user, id: user.id.toString() } };
  }

  async updateSettings(userId: string, settings: UserSettings) {
    const id = BigInt(userId);
    const row = await this.prisma.user.update({
      where: { id },
      data: settings,
      select: settingsSelect,
    });
    this.realtime.accountChanged(id);
    return { settings: toSettings(row) };
  }

  /**
   * 비밀번호 변경. 이전에 발급된 로그인 토큰(다른 탭·기기)은 모두 무효가 되고,
   * 지금 요청한 브라우저에는 새 토큰을 돌려준다(컨트롤러가 쿠키로 내려준다).
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const id = BigInt(userId);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id },
      select: { passwordHash: true },
    });
    // 401은 프론트가 로그아웃으로 처리하므로 틀린 비밀번호는 403으로 알린다.
    if (!(await argon2.verify(user.passwordHash, currentPassword)))
      throw new ForbiddenException('현재 비밀번호가 올바르지 않습니다.');
    if (await argon2.verify(user.passwordHash, newPassword))
      throw new BadRequestException('새 비밀번호가 현재 비밀번호와 같습니다.');

    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
    });
    await this.prisma.user.update({
      where: { id },
      data: { passwordHash, passwordChangedAt: passwordChangedNow() },
    });
    const accessToken = await this.jwtService.signAsync({ sub: userId });
    // 이전 토큰으로 연결된 소켓을 모두 끊는다. 지금 브라우저는 새 쿠키로 다시 연결한다.
    this.realtime.disconnectUser(id);
    return { accessToken };
  }

  /**
   * 회원 탈퇴. 팀원이 보던 기록(채팅 메시지·팀에 올린 파일)은 남기고 계정을 익명으로 바꾼다.
   * 개인 과제와 첨부는 지우고, 모든 팀에서 빠지며(맡은 할 일은 미배정), 소유한 팀이 있으면 거부한다.
   */
  async remove(userId: string, password: string) {
    const id = BigInt(userId);
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { passwordHash: true, deletedAt: true },
    });
    if (!user || user.deletedAt)
      throw new UnauthorizedException('로그인이 필요합니다.');
    if (!(await argon2.verify(user.passwordHash, password)))
      throw new ForbiddenException('비밀번호가 올바르지 않습니다.');

    const { keys, teamIds } = await this.prisma.$transaction(async (tx) => {
      const owned = await tx.team.findMany({
        where: { ownerId: id },
        select: { name: true },
        orderBy: { id: 'asc' },
      });
      if (owned.length)
        throw new BadRequestException(
          `소유한 팀이 있어 탈퇴할 수 없습니다. 먼저 소유권을 넘기거나 팀을 삭제해주세요: ${owned
            .map((team) => team.name)
            .join(', ')}`,
        );

      const files = await tx.file.findMany({
        where: { assignment: { userId: id } },
        select: { fileUrl: true },
      });
      await tx.file.deleteMany({ where: { assignment: { userId: id } } });
      await tx.assignment.deleteMany({ where: { userId: id } });

      const memberships = await tx.teamMember.findMany({
        where: { userId: id },
        select: { teamId: true },
      });
      await tx.teamMember.deleteMany({ where: { userId: id } });
      await tx.task.updateMany({
        where: { assigneeId: id },
        data: { assigneeId: null },
      });

      await tx.user.update({
        where: { id },
        data: {
          // 같은 이메일로 다시 가입할 수 있게 비운다(고유 제약 때문에 ID로 채운다).
          email: `deleted-${id}@deleted.invalid`,
          nickname: DELETED_USER_NICKNAME,
          passwordHash: '!',
          accentColor: 'blue',
          colorMode: 'system',
          fontSize: 'medium',
          weekStart: 'sunday',
          deletedAt: new Date(),
        },
      });
      return {
        keys: files.map((file) => file.fileUrl),
        teamIds: memberships.map((member) => member.teamId),
      };
    });

    for (const teamId of teamIds) {
      this.realtime.leaveTeam(id, teamId);
      // 멤버 목록, 할 일 담당자(미배정), 파일·메시지의 올린 사람 이름이 바뀐다.
      this.realtime.teamChanged(teamId, 'team', 'assignments', 'files');
    }
    // 다른 탭·기기의 연결을 끊는다. 다시 연결하려 하면 인증이 거부되어 로그인 화면으로 간다.
    this.realtime.disconnectUser(id);
    await removeStoredFiles(keys);
    return { message: '회원 탈퇴가 완료되었습니다.' };
  }
}
