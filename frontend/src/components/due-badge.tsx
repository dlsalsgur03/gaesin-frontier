import { dateKey } from "@/lib/calendar/dates";
import { dueState, type DueState } from "@/lib/due";

const toneClass: Record<DueState["tone"], string> = {
  overdue: "bg-red-50 text-red-700",
  today: "bg-orange-50 text-orange-700",
  soon: "bg-amber-50 text-amber-700",
};

/** 완료하지 않은 과제·할 일의 마감이 지났거나 3일 안이면 배지를 보인다. */
export default function DueBadge({
  dueDate,
  status,
}: {
  dueDate: string | null;
  status: string;
}) {
  const state = dueState(dueDate, status, dateKey(new Date()));
  if (!state) return null;
  return (
    <span
      className={`shrink-0 rounded-md px-2 py-1 text-xs font-semibold ${toneClass[state.tone]}`}
    >
      {state.label}
    </span>
  );
}
