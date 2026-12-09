"use client";

import { useState } from "react";
import Calendar from "./calendar/calendar";
import { weekStartDay } from "@/lib/calendar/dates";
import PersonalAssignments from "./assignments/personal-assignments";
import Settings from "./settings/settings";
import Teams from "./teams/teams";
import UnreadBadge from "./unread-badge";
import UnreadTracker from "./unread-tracker";
import type { User } from "@/lib/user";

const tabs = [
  { id: "calendar", label: "캘린더" },
  { id: "personal", label: "개인 과제" },
  { id: "teams", label: "팀" },
  { id: "settings", label: "설정" },
] as const;

type WorkspaceTabsProps = {
  user: User;
  onUserChange: (user: User) => void;
};

export default function WorkspaceTabs({
  user,
  onUserChange,
}: WorkspaceTabsProps) {
  const [active, setActive] = useState<(typeof tabs)[number]["id"]>("calendar");
  return (
    <div className="space-y-5">
      <UnreadTracker myUserId={user.id} />
      <div
        role="tablist"
        aria-label="작업 공간"
        className="flex gap-2 overflow-x-auto border-b border-zinc-200"
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-controls={`panel-${tab.id}`}
            aria-selected={active === tab.id}
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => setActive(tab.id)}
            onKeyDown={(event) => {
              if (
                !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
              )
                return;
              event.preventDefault();
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? tabs.length - 1
                    : (index +
                        (event.key === "ArrowRight" ? 1 : -1) +
                        tabs.length) %
                      tabs.length;
              setActive(tabs[next].id);
              document.getElementById(`tab-${tabs[next].id}`)?.focus();
            }}
            className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 font-semibold sm:px-5 focus-visible:outline-2 focus-visible:outline-accent-600 ${active === tab.id ? "border-accent-600 text-accent-700" : "border-transparent text-zinc-500 hover:text-zinc-900"}`}
          >
            {tab.label}
            {tab.id === "teams" && <UnreadBadge />}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`tab-${tab.id}`}
          hidden={active !== tab.id}
        >
          {active === tab.id &&
            (tab.id === "calendar" ? (
              <Calendar weekStart={weekStartDay(user.settings.weekStart)} />
            ) : tab.id === "personal" ? (
              <PersonalAssignments />
            ) : tab.id === "teams" ? (
              <Teams />
            ) : (
              <Settings user={user} onUserChange={onUserChange} />
            ))}
        </div>
      ))}
    </div>
  );
}
