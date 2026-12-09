import type { PrismaService } from '../prisma/prisma.service';

/** 비밀번호를 바꾼 시각을 초 단위로 자른다. 같은 초에 새로 발급한 토큰(iat)은 유효하게 둔다. */
export const passwordChangedNow = () =>
  new Date(Math.floor(Date.now() / 1000) * 1000);

/**
 * 서명이 유효한 토큰이라도, 탈퇴한 계정이거나 비밀번호를 바꾸기 전에 발급된 토큰이면 받지 않는다.
 * REST(`JwtAuthGuard`)와 소켓 인증이 함께 쓴다.
 */
export async function isActiveSession(
  prisma: PrismaService,
  userId: string,
  issuedAt: number,
) {
  const user = await prisma.user.findUnique({
    where: { id: BigInt(userId) },
    select: { deletedAt: true, passwordChangedAt: true },
  });
  if (!user || user.deletedAt) return false;
  return (
    !user.passwordChangedAt ||
    issuedAt * 1000 >= user.passwordChangedAt.getTime()
  );
}
