/** 마감 임박으로 보는 남은 일수(오늘 포함하지 않음). D-3까지 표시한다. */
export const DUE_SOON_DAYS = 3;

export type DueState = {
  tone: "overdue" | "today" | "soon";
  label: string;
};

const dayNumber = (key: string) => {
  const [year, month, day] = key.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
};

/**
 * 마감일(`YYYY-MM-DD`)과 오늘(브라우저 기준 `YYYY-MM-DD`)로 마감 임박 상태를 정한다.
 * 완료했거나 마감일이 없거나 아직 여유가 있으면 null.
 */
export function dueState(
  dueDate: string | null,
  status: string,
  today: string,
): DueState | null {
  if (!dueDate || status === "DONE") return null;
  const left = dayNumber(dueDate) - dayNumber(today);
  if (Number.isNaN(left)) return null;
  if (left < 0) return { tone: "overdue", label: "마감 지남" };
  if (left === 0) return { tone: "today", label: "오늘 마감" };
  if (left <= DUE_SOON_DAYS) return { tone: "soon", label: `D-${left}` };
  return null;
}
