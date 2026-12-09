import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { parseId } from '../common/parse-id';
import { removeStoredFiles } from '../files/file-storage';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { countUnread } from '../chat/unread';

// 혼동하기 쉬운 0/O, 1/I/L을 제외한다.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 10;

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private inviteCode() {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++)
      code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    return code;
  }

  /** 초대 코드가 우연히 겹치면 새 코드로 다시 시도한다. */
  private async withInviteCode<T>(run: (code: string) => Promise<T>) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await run(this.inviteCode());
      } catch (error) {
        if (!isUniqueViolation(error) || attempt >= 4) throw error;
      }
    }
  }

  /** 멤버가 아니면 팀의 존재 여부를 드러내지 않도록 404로 응답한다. */
  private async team(userId: string, id: string, ownerOnly = false) {
    const teamId = parseId(id, '유효하지 않은 팀 ID입니다.');
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, team_members: { some: { userId: BigInt(userId) } } },
    });
    if (!team) throw new NotFoundException('팀을 찾을 수 없습니다.');
    if (ownerOnly && team.ownerId !== BigInt(userId))
      throw new ForbiddenException('팀 소유자만 할 수 있습니다.');
    return team;
  }

  private async detail(userId: string, teamId: bigint) {
    const team = await this.prisma.team.findUniqueOrThrow({
      where: { id: teamId },
      include: {
        team_members: {
          include: { user: { select: { nickname: true } } },
          orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }, { id: 'asc' }],
        },
      },
    });
    const me = BigInt(userId);
    return {
      team: {
        id: team.id.toString(),
        name: team.name,
        inviteCode: team.inviteCode,
        myRole: team.ownerId === me ? 'OWNER' : 'MEMBER',
        members: team.team_members.map((member) => ({
          userId: member.userId.toString(),
          nickname: member.user.nickname,
          role: member.role,
          joinedAt: member.joinedAt.toISOString(),
          isMe: member.userId === me,
        })),
      },
    };
  }

  async list(userId: string) {
    const memberships = await this.prisma.teamMember.findMany({
      where: { userId: BigInt(userId) },
      include: {
        team: {
          select: {
            id: true,
            name: true,
            _count: { select: { team_members: true } },
          },
        },
      },
      orderBy: [{ joinedAt: 'desc' }, { id: 'desc' }],
    });
    const me = BigInt(userId);
    const unread = await Promise.all(
      memberships.map(({ teamId, lastReadMessageId }) =>
        countUnread(this.prisma, teamId, me, lastReadMessageId),
      ),
    );
    return {
      teams: memberships.map(({ role, team }, index) => ({
        id: team.id.toString(),
        name: team.name,
        role,
        memberCount: team._count.team_members,
        unreadCount: unread[index],
      })),
    };
  }

  async get(userId: string, id: string) {
    const team = await this.team(userId, id);
    return this.detail(userId, team.id);
  }

  async create(userId: string, name: string) {
    const ownerId = BigInt(userId);
    const team = await this.withInviteCode((inviteCode) =>
      this.prisma.team.create({
        data: {
          name,
          inviteCode,
          ownerId,
          team_members: { create: { userId: ownerId, role: 'OWNER' } },
        },
      }),
    );
    this.realtime.joinTeam(ownerId, team.id);
    // 만든 사람의 다른 탭·기기 팀 목록에도 바로 보이게 한다.
    this.realtime.teamChanged(team.id, 'team');
    return this.detail(userId, team.id);
  }

  async rename(userId: string, id: string, name: string) {
    const team = await this.team(userId, id, true);
    await this.prisma.team.update({ where: { id: team.id }, data: { name } });
    this.realtime.teamChanged(team.id, 'team');
    return this.detail(userId, team.id);
  }

  async join(userId: string, inviteCode: string) {
    const team = await this.prisma.team.findUnique({ where: { inviteCode } });
    if (!team) throw new NotFoundException('초대 코드가 올바르지 않습니다.');
    // 참여하기 전의 대화는 안 읽은 메시지로 세지 않는다.
    const latest = await this.prisma.message.findFirst({
      where: { teamId: team.id },
      orderBy: { id: 'desc' },
      select: { id: true },
    });
    try {
      await this.prisma.teamMember.create({
        data: {
          teamId: team.id,
          userId: BigInt(userId),
          role: 'MEMBER',
          lastReadMessageId: latest?.id ?? null,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('이미 참여한 팀입니다.');
      throw error;
    }
    this.realtime.joinTeam(userId, team.id);
    this.realtime.teamChanged(team.id, 'team');
    return this.detail(userId, team.id);
  }

  async regenerateInviteCode(userId: string, id: string) {
    const team = await this.team(userId, id, true);
    await this.withInviteCode((inviteCode) =>
      this.prisma.team.update({ where: { id: team.id }, data: { inviteCode } }),
    );
    this.realtime.teamChanged(team.id, 'team');
    return this.detail(userId, team.id);
  }

  async transfer(userId: string, id: string, targetId: string) {
    const team = await this.team(userId, id, true);
    const target = parseId(targetId, '유효하지 않은 사용자 ID입니다.');
    if (target === team.ownerId)
      throw new BadRequestException('이미 팀 소유자입니다.');
    await this.prisma.$transaction(async (tx) => {
      // 동시에 다른 이전 요청이 처리됐다면 소유자 조건에서 걸러진다.
      const moved = await tx.team.updateMany({
        where: { id: team.id, ownerId: team.ownerId },
        data: { ownerId: target },
      });
      const promoted = await tx.teamMember.updateMany({
        where: { teamId: team.id, userId: target, role: 'MEMBER' },
        data: { role: 'OWNER' },
      });
      if (!moved.count || !promoted.count)
        throw new NotFoundException('팀 멤버를 찾을 수 없습니다.');
      await tx.teamMember.updateMany({
        where: { teamId: team.id, userId: team.ownerId },
        data: { role: 'MEMBER' },
      });
    });
    this.realtime.teamChanged(team.id, 'team');
    return this.detail(userId, team.id);
  }

  async leave(userId: string, id: string) {
    const team = await this.team(userId, id);
    if (team.ownerId === BigInt(userId))
      throw new BadRequestException(
        '팀 소유자는 소유권을 다른 멤버에게 넘긴 뒤 탈퇴할 수 있습니다.',
      );
    await this.removeMembership(team.id, BigInt(userId));
    return { message: '팀에서 탈퇴했습니다.' };
  }

  async removeMember(userId: string, id: string, memberId: string) {
    const team = await this.team(userId, id, true);
    const target = parseId(memberId, '유효하지 않은 사용자 ID입니다.');
    if (target === team.ownerId)
      throw new BadRequestException('팀 소유자는 내보낼 수 없습니다.');
    if (!(await this.removeMembership(team.id, target)))
      throw new NotFoundException('팀 멤버를 찾을 수 없습니다.');
    return this.detail(userId, team.id);
  }

  /**
   * 팀을 떠난 사용자가 맡던 할 일은 미배정으로 돌린다. 소유자 멤버십은 지우지 않는다.
   * 커밋 뒤 그 사용자의 실시간 연결을 팀 룸에서 뺀다.
   */
  private async removeMembership(teamId: bigint, userId: bigint) {
    const count = await this.prisma.$transaction(async (tx) => {
      const removed = await tx.teamMember.deleteMany({
        where: { teamId, userId, role: 'MEMBER' },
      });
      if (removed.count)
        await tx.task.updateMany({
          where: { assigneeId: userId, teamAssignment: { teamId } },
          data: { assigneeId: null },
        });
      return removed.count;
    });
    if (count) {
      this.realtime.leaveTeam(userId, teamId);
      // 멤버 목록과 할 일 담당자(미배정 처리)가 바뀐다.
      this.realtime.teamChanged(teamId, 'team', 'assignments');
    }
    return count;
  }

  async remove(userId: string, id: string) {
    const team = await this.team(userId, id, true);
    // 외래 키에 cascade가 없으므로 팀에 딸린 행을 자식부터 지운다. 실제 파일은 커밋 후 지운다.
    const keys = await this.prisma.$transaction(async (tx) => {
      const teamId = team.id;
      const fileWhere = { OR: [{ teamId }, { teamAssignment: { teamId } }] };
      const files = await tx.file.findMany({
        where: fileWhere,
        select: { fileUrl: true },
      });
      await tx.file.deleteMany({ where: fileWhere });
      await tx.task.deleteMany({ where: { teamAssignment: { teamId } } });
      await tx.teamAssignment.deleteMany({ where: { teamId } });
      await tx.schedule.deleteMany({ where: { teamId } });
      await tx.message.deleteMany({ where: { teamId } });
      await tx.teamMember.deleteMany({ where: { teamId } });
      const deleted = await tx.team.deleteMany({
        where: { id: teamId, ownerId: BigInt(userId) },
      });
      if (!deleted.count)
        throw new ForbiddenException('팀 소유자만 할 수 있습니다.');
      return files.map((file) => file.fileUrl);
    });
    this.realtime.closeTeam(team.id);
    await removeStoredFiles(keys);
    return { message: '팀을 삭제했습니다.' };
  }
}
