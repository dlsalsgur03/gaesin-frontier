"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiError, apiRequest } from "@/lib/api";
import {
  accentColors,
  applyAppearance,
  colorModes,
  fontSizes,
  resetAppearance,
  weekStarts,
  type Appearance,
} from "@/lib/appearance";
import { disconnectRealtime } from "@/lib/realtime";
import type { User } from "@/lib/user";

const inputClass =
  "mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 disabled:bg-zinc-100";
const buttonClass =
  "min-h-10 rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 disabled:opacity-50";
const sectionClass = "rounded-2xl border border-zinc-200 bg-white shadow-sm";

type SettingsProps = {
  user: User;
  onUserChange: (user: User) => void;
};

/** 화면(모드·강조색·글자 크기·주 시작 요일), 프로필(닉네임), 비밀번호 변경, 회원 탈퇴. */
export default function Settings({ user, onUserChange }: SettingsProps) {
  return (
    <div className="space-y-5">
      <AppearanceSection user={user} onUserChange={onUserChange} />
      {/* 다른 기기에서 닉네임이 바뀌면 입력란도 새 값으로 다시 시작한다. */}
      <ProfileSection
        key={user.nickname}
        user={user}
        onUserChange={onUserChange}
      />
      <PasswordSection />
      <DeleteAccountSection />
    </div>
  );
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

/** 고르는 즉시 화면에 적용하고 계정에 저장한다. 저장에 실패하면 이전 설정으로 돌린다. */
function AppearanceSection({ user, onUserChange }: SettingsProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const settings = user.settings;

  async function change(patch: Partial<Appearance>) {
    const previous = settings;
    const next = { ...settings, ...patch };
    setError("");
    setSaving(true);
    applyAppearance(next);
    onUserChange({ ...user, settings: next });
    try {
      const data = await apiRequest<{ settings: Appearance }>(
        "/users/me/settings",
        { method: "PUT", body: JSON.stringify(next) },
      );
      applyAppearance(data.settings);
      onUserChange({ ...user, settings: data.settings });
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/login");
        return;
      }
      applyAppearance(previous);
      onUserChange({ ...user, settings: previous });
      setError(errorMessage(error, "설정을 저장하지 못했습니다."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="appearance-title" className={sectionClass}>
      <div className="border-b border-zinc-200 p-5 sm:p-7">
        <h2 id="appearance-title" className="text-xl font-bold">
          화면
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          계정에 저장되어 다른 기기에서 로그인해도 같은 화면으로 보입니다.
        </p>
      </div>
      <div className="space-y-6 p-5 sm:p-7">
        <OptionGroup
          label="화면 모드"
          name="colorMode"
          options={colorModes}
          value={settings.colorMode}
          disabled={saving}
          onChange={(colorMode) => change({ colorMode })}
        />

        <fieldset>
          <legend className="text-sm font-semibold text-zinc-700">
            강조색
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {accentColors.map((color) => (
              <label
                key={color.value}
                className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-600 ${settings.accentColor === color.value ? "border-zinc-900 text-zinc-900" : "border-zinc-200 text-zinc-600 hover:border-zinc-400"}`}
              >
                <input
                  type="radio"
                  name="accentColor"
                  value={color.value}
                  checked={settings.accentColor === color.value}
                  disabled={saving}
                  onChange={() => change({ accentColor: color.value })}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`h-4 w-4 rounded-full ${color.swatch}`}
                />
                {color.label}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            버튼·탭·링크 색이 바뀝니다. 캘린더의 종류 색(개인 파랑·팀 보라 등)은
            그대로입니다.
          </p>
        </fieldset>

        <OptionGroup
          label="글자 크기"
          name="fontSize"
          options={fontSizes}
          value={settings.fontSize}
          disabled={saving}
          onChange={(fontSize) => change({ fontSize })}
        />

        <OptionGroup
          label="캘린더 주 시작 요일"
          name="weekStart"
          options={weekStarts}
          value={settings.weekStart}
          disabled={saving}
          onChange={(weekStart) => change({ weekStart })}
        />

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

function OptionGroup<T extends string>({
  label,
  name,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  name: string;
  options: readonly { value: T; label: string }[];
  value: T;
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-zinc-700">{label}</legend>
      <div className="mt-2 inline-flex flex-wrap gap-1 rounded-xl bg-zinc-100 p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={`inline-flex min-h-10 cursor-pointer items-center rounded-lg px-4 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-600 ${value === option.value ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-900"}`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={disabled}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ProfileSection({ user, onUserChange }: SettingsProps) {
  const router = useRouter();
  const [nickname, setNickname] = useState(user.nickname);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const trimmed = nickname.trim();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setNotice("");
    if (trimmed.length < 2 || trimmed.length > 50) {
      setError("닉네임은 앞뒤 공백을 제외하고 2~50자로 입력해주세요.");
      return;
    }
    setSaving(true);
    try {
      const data = await apiRequest<{ user: Omit<User, "settings"> }>(
        "/users/me",
        { method: "PUT", body: JSON.stringify({ nickname: trimmed }) },
      );
      onUserChange({ ...user, nickname: data.user.nickname });
      setNickname(data.user.nickname);
      setNotice("닉네임을 바꿨습니다.");
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/login");
        return;
      }
      setError(errorMessage(error, "닉네임을 바꾸지 못했습니다."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="profile-title" className={sectionClass}>
      <div className="border-b border-zinc-200 p-5 sm:p-7">
        <h2 id="profile-title" className="text-xl font-bold">
          프로필
        </h2>
        <p className="mt-1 break-words text-sm text-zinc-500">
          로그인 이메일: {user.email}
        </p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-3 p-5 sm:p-7">
        <label className="block max-w-md text-sm font-medium">
          닉네임
          <input
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            maxLength={50}
            required
            disabled={saving}
            autoComplete="nickname"
            className={inputClass}
          />
        </label>
        <p className="text-xs text-zinc-500">
          팀원에게 보이는 이름입니다. 바꾸면 팀 화면에도 바로 반영됩니다.
        </p>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-accent-700">
            {notice}
          </p>
        )}
        <button
          type="submit"
          disabled={saving || trimmed === user.nickname}
          className={`${buttonClass} bg-accent-600 text-white`}
        >
          {saving ? "저장 중..." : "닉네임 저장"}
        </button>
      </form>
    </section>
  );
}

/** 비밀번호를 바꾸면 다른 기기는 로그아웃되고, 이 브라우저는 새 쿠키로 로그인을 유지한다. */
function PasswordSection() {
  const router = useRouter();
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const update = (field: keyof typeof form) => (value: string) =>
    setForm((previous) => ({ ...previous, [field]: value }));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setNotice("");
    if (form.next.length < 8 || form.next.length > 128) {
      setError("새 비밀번호는 8~128자로 입력해주세요.");
      return;
    }
    if (form.next !== form.confirm) {
      setError("새 비밀번호 확인이 일치하지 않습니다.");
      return;
    }
    setSaving(true);
    try {
      await apiRequest<{ message: string }>("/users/me/password", {
        method: "PUT",
        body: JSON.stringify({
          currentPassword: form.current,
          newPassword: form.next,
        }),
      });
      setForm({ current: "", next: "", confirm: "" });
      setNotice(
        "비밀번호를 바꿨습니다. 다른 기기에서는 새 비밀번호로 다시 로그인해야 합니다.",
      );
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/login");
        return;
      }
      setError(errorMessage(error, "비밀번호를 바꾸지 못했습니다."));
    } finally {
      setSaving(false);
    }
  }

  const fields = [
    ["current", "현재 비밀번호", "current-password"],
    ["next", "새 비밀번호", "new-password"],
    ["confirm", "새 비밀번호 확인", "new-password"],
  ] as const;

  return (
    <section aria-labelledby="password-title" className={sectionClass}>
      <div className="border-b border-zinc-200 p-5 sm:p-7">
        <h2 id="password-title" className="text-xl font-bold">
          비밀번호 변경
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          바꾸면 이 브라우저를 제외한 다른 기기에서 로그아웃됩니다.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-3 p-5 sm:p-7">
        {fields.map(([field, label, autoComplete]) => (
          <label key={field} className="block max-w-md text-sm font-medium">
            {label}
            <input
              type="password"
              value={form[field]}
              onChange={(event) => update(field)(event.target.value)}
              autoComplete={autoComplete}
              maxLength={128}
              required
              disabled={saving}
              className={inputClass}
            />
          </label>
        ))}
        <p className="text-xs text-zinc-500">새 비밀번호는 8~128자입니다.</p>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-accent-700">
            {notice}
          </p>
        )}
        <button
          type="submit"
          disabled={saving || !form.current || !form.next || !form.confirm}
          className={`${buttonClass} bg-accent-600 text-white`}
        >
          {saving ? "변경 중..." : "비밀번호 변경"}
        </button>
      </form>
    </section>
  );
}

function DeleteAccountSection() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deleting || !password) return;
    setError("");
    setDeleting(true);
    try {
      await apiRequest<{ message: string }>("/users/me", {
        method: "DELETE",
        body: JSON.stringify({ password }),
      });
      disconnectRealtime();
      resetAppearance();
      router.replace("/login");
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/login");
        return;
      }
      setError(errorMessage(error, "회원 탈퇴에 실패했습니다."));
      setDeleting(false);
    }
  }

  return (
    <section
      aria-labelledby="delete-account-title"
      className="rounded-2xl border border-red-200 bg-white shadow-sm"
    >
      <div className="space-y-3 p-5 sm:p-7">
        <h2
          id="delete-account-title"
          className="text-xl font-bold text-red-700"
        >
          회원 탈퇴
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-600">
          <li>개인 과제와 첨부 파일이 모두 삭제되며 되돌릴 수 없습니다.</li>
          <li>
            참여 중인 팀에서 빠지고, 맡은 할 일은 담당자 없음으로 바뀝니다.
          </li>
          <li>
            팀에 보낸 메시지와 올린 파일은 팀원을 위해 남고, 이름은 &quot;탈퇴한
            사용자&quot;로 표시됩니다.
          </li>
          <li>
            소유한 팀이 있으면 먼저 팀 정보에서 소유권을 넘기거나 팀을
            삭제해주세요.
          </li>
        </ul>

        {!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={`${buttonClass} border border-red-200 text-red-700 hover:bg-red-50`}
          >
            회원 탈퇴
          </button>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <label className="block max-w-md text-sm font-medium">
              비밀번호 확인
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
                autoFocus
                disabled={deleting}
                className={inputClass}
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={deleting || !password}
                className={`${buttonClass} bg-red-600 text-white hover:bg-red-700`}
              >
                {deleting ? "탈퇴 처리 중..." : "탈퇴하기"}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setOpen(false);
                  setPassword("");
                  setError("");
                }}
                className={`${buttonClass} border border-zinc-300 text-zinc-700`}
              >
                취소
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
