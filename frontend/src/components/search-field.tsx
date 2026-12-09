/** 목록 위의 검색 입력란. 입력하는 즉시 화면에서 걸러 보인다. */
export default function SearchField({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
}) {
  return (
    <input
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Escape") onChange("");
      }}
      aria-label={label}
      placeholder={placeholder}
      maxLength={100}
      className="min-h-10 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-accent-600 sm:w-64"
    />
  );
}
